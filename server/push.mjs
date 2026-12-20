import {createHash, ECDH} from 'node:crypto'
import {neon} from '@neondatabase/serverless'
import {sendNotification} from 'web-push'
import {resorts} from '../src/resorts.ts'
import {evaluatePowder, thresholds, HOUR} from '../src/storms.ts'
import {storms} from './storms.mjs'

const site = 'https://www.carvebound.com'
const origins = new Set([site,'https://carvebound.com','https://slopesync.onrender.com'])
const names = new Set(resorts.map(r => r.name))
const services = new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'])
function database() {
  return neon(process.env.DATABASE_URL, {fetchOptions:{signal:AbortSignal.timeout(15000)}})
}

// A browser supplies its own capability URL. Only contact known push services.
export function validateDevice(input) {
  const {endpoint, keys} = input ?? {}
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw Error('Invalid endpoint')
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      !services.has(url.hostname) || url.pathname === '/' ||
      typeof keys?.auth !== 'string' || !/^[a-zA-Z0-9_-]{22}$/.test(keys.auth) ||
      typeof keys.p256dh !== 'string' || !/^[a-zA-Z0-9_-]{87}$/.test(keys.p256dh)) throw Error('Invalid device')
  ECDH.convertKey(Buffer.from(keys.p256dh,'base64url'),'prime256v1')
  return {endpoint:url.href, keys:{p256dh:keys.p256dh,auth:keys.auth}}
}

export function validateSettings({rules,zone}) {
  if (!rules || typeof rules !== 'object' || Array.isArray(rules) || typeof zone !== 'string' ||
      !zone.length || zone.length > 80) throw Error('Invalid settings')
  new Intl.DateTimeFormat('en-US',{timeZone:zone})
  const clean = {}
  for (const [name, {past, upcoming, quiet}] of Object.entries(rules)) {
    if (!names.has(name) || !thresholds.includes(past) || !thresholds.includes(upcoming) ||
        typeof quiet !== 'boolean') throw Error('Invalid rule')
    if (past || upcoming) clean[name] = {past,upcoming,quiet}
  }
  return {rules:clean,zone}
}

const attempts = new Map()
function rateLimited(req) {
  const now = Date.now()
  const ip = req.socket.remoteAddress
  for (const [key,entry] of attempts) if (entry.expires < now) attempts.delete(key)
  const entry = attempts.get(ip) ?? {expires:now+60000,count:0}
  attempts.set(ip,entry)
  return ++entry.count > 60
}

export async function handlePush(req,res) {
  res.setHeader('Cache-Control','no-store')
  if (!process.env.DATABASE_URL) return res.writeHead(503).end()
  try {
    const sql = database()
    if (req.method === 'GET') {
      const [row] = await sql`SELECT public_key FROM powder_identity WHERE singleton`
      if (!row) return res.writeHead(503).end()
      return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({key:row.public_key}))
    }
    if (!['POST','DELETE'].includes(req.method)) return res.writeHead(405).end()
    const origin = req.headers.origin ?? ''
    if (!origins.has(origin) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) return res.writeHead(403).end()
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end()
    if (rateLimited(req)) return res.writeHead(429).end()
    let subscription, settings
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 8192) return res.writeHead(413).end()
      }
      const input = JSON.parse(body)
      subscription = validateDevice(input.subscription)
      if (req.method === 'POST') settings = validateSettings(input)
    } catch {return res.writeHead(400).end()}
    const device = createHash('sha256').update(subscription.endpoint).digest('hex')
    const sub = JSON.stringify(subscription)
    if (req.method === 'DELETE') {
      await sql`DELETE FROM powder_devices WHERE device=${device} AND subscription=${sub}::jsonb`
    } else {
      // Require the same private browser capability for subsequent changes.
      const updated = await sql`
        INSERT INTO powder_devices (device,subscription,rules,zone)
        VALUES (${device},${sub}::jsonb,${JSON.stringify(settings.rules)}::jsonb,${settings.zone})
        ON CONFLICT (device) DO UPDATE SET rules=excluded.rules, zone=excluded.zone, updated_at=now(),
          notified=CASE WHEN powder_devices.rules=excluded.rules THEN powder_devices.notified
            ELSE coalesce((SELECT jsonb_object_agg(key,value) FROM jsonb_each(powder_devices.notified)
              WHERE excluded.rules->key = powder_devices.rules->key),'{}'::jsonb) END
        WHERE powder_devices.subscription=excluded.subscription RETURNING device`
      if (!updated.length) return res.writeHead(409).end()
    }
    res.writeHead(204).end()
  } catch {res.writeHead(503).end()}
}

export async function notifyDevice(row, feed, identity, send = sendNotification, now = Date.now()) {
  const hour = Number(new Intl.DateTimeFormat('en-US',{timeZone:row.zone,hour:'2-digit',hourCycle:'h23'}).format(now))
  if (feed.hour !== Math.floor(now/HOUR)*HOUR || now-feed.checked > 1800000) throw Error('Old forecast')
  const {sent,hits} = evaluatePowder(row.rules,row.notified,feed,hour)
  if (hits.length) {
    const title = hits.length === 1 ? 'Powder alert · '+hits[0].name : 'Powder alert · '+hits.length+' mountains'
    const body = hits.length === 1 ? hits[0].text : hits.map(h=>h.name+' · '+h.text).join('\n')
    await send(validateDevice(row.subscription),JSON.stringify({title,body,resort:hits[0].name}),{
      vapidDetails:{subject:site,publicKey:identity.public_key,privateKey:identity.private_key},
      TTL: 900, timeout:10000, urgency:'normal',
    })
  }
  return sent
}

export async function deliverPowder() {
  const sql = database()
  // Do not contact weather or push providers when nobody has opted in.
  const [active] = await sql`SELECT 1 FROM powder_devices WHERE rules <> '{}'::jsonb LIMIT 1`
  if (!active) return
  const feed = await storms()
  const [identity] = await database()`SELECT * FROM powder_identity WHERE singleton`
  if (!identity) throw Error('Missing push configuration')
  // A short lease prevents overlapping collectors from sending the same alert.
  const rows = await database()`
    UPDATE powder_devices SET lease_until=now()+interval '5 minutes'
    WHERE device IN (SELECT device FROM powder_devices WHERE rules <> '{}'::jsonb
      AND (lease_until IS NULL OR lease_until < now()) ORDER BY lease_until NULLS FIRST
      LIMIT 50 FOR UPDATE SKIP LOCKED)
    RETURNING device,subscription,rules,zone,notified,xmin::text AS version`
  const results = await Promise.allSettled(rows.map(async row => {
    try {
      const sent = await notifyDevice(row,feed,identity)
      await database()`UPDATE powder_devices SET notified=${JSON.stringify(sent)}::jsonb, lease_until=now()
        WHERE device=${row.device} AND xmin::text=${row.version}`
    } catch (err) {
      if (![404,410].includes(err?.statusCode)) throw err
      await database()`DELETE FROM powder_devices WHERE device=${row.device} AND xmin::text=${row.version}`
    }
  }))
  if (results.some(r=>r.status==='rejected')) throw Error('Push delivery incomplete')
}
