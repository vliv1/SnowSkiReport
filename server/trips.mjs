import {emailHash,recover} from './recovery.mjs'
import {randomBytes,createHash} from 'node:crypto'
import {neon} from '@neondatabase/serverless'
import {directorySnapshot} from './directory.mjs'
import {allowLogin,authorized,grant,hashPassword,verifyPassword,revoke} from './access.mjs'
import {rentalUrl,validOrganizerPassword} from '../src/tripTools.ts'

const limits=new Map()
function allowed(req,write) {
  const key=(req.socket.remoteAddress||'local')+write
  const now=Date.now()
  for(const [k,v] of limits) if(v.until<=now) limits.delete(k)
  if(!limits.has(key)) limits.set(key,{until:now+60000,count:0})
  return ++limits.get(key).count <= (write?60:600)
}
function check(ok) {
  if(!ok) throw new TypeError('Invalid poll input')
}
function label(value,max) {
  check(typeof value==='string' && value.trim() && value.length<=max && !/[\x00-\x1f]/.test(value))
  return value.trim()
}
function choices(values,limit,valid) {
  check(Array.isArray(values) && values.length && values.length<=limit && values.every(valid))
  return [...new Set(values)]
}
// Prices are stored as whole cents for the entire stay, including fees.
export function parseLodging(value,mountains){
  if(value===null)return null
  check(value && typeof value==='object' && !Array.isArray(value))
  const {totalCents,people,mountainId}=value
  check(Number.isSafeInteger(totalCents)&&totalCents>0&&totalCents<=100000000)
  // Older trips have a manual headcount, now used only for previews.
  if(people!==undefined)check(Number.isInteger(people)&&people>=1&&people<=100)
  check(mountainId===null||mountains.some(m=>m.id===mountainId))
  const stay={totalCents,mountainId}
  if(people!==undefined)stay.people=people
  if(value.url!==undefined){
    stay.url=rentalUrl(value.url)
    check(stay.url)
  }
  return stay
}

export async function parseTrip(body,now=Date.now()) {
  const title=label(body?.title,72)
  // Older clients created trips without a display name.
  const organizer=body.organizer===undefined?null:label(body.organizer,32)
  const validDate=d=>{
    if(typeof d!=='string'||!/^\d{4}-\d\d-\d\d$/.test(d)) return false
    const at=Date.parse(d)
    return at>now-2*86400000 && at<=now+366*86400000 && new Date(at).toISOString().startsWith(d)
  }
  const days=choices(body.days,14,validDate).sort()
  const start=body.start??days[0],end=body.end??days.at(-1)
  check(validDate(start)&&validDate(end)&&start<=days[0]&&end>=days.at(-1))
  const {rows}=await directorySnapshot()
  const mountains=choices(body.mountains,10,id=>typeof id==='string').map(id=>{
    const area=rows.find(r=>r.id===id)
    check(area)
    const {name,region,lat,lon,priority}=area
    return {id,name,region,lat,lon,featured:priority!==null,elevation:area.elevation}
  })
  const lodging=parseLodging(body.lodging??null,mountains)
  return {title,organizer,mountains,days,start,end,lodging,expires:new Date(Date.parse(end)+2*86400000).toISOString()}
}
export function parseVote(body,poll) {
  check(typeof body?.token==='string' && /^[a-f0-9]{64}$/.test(body.token))
  const key=createHash('sha256').update(body.token).digest('hex')
  const vote={name:label(body.name,32),mountains:[],days:[]}
  if(body.rsvp!==undefined){
    check(['yes','maybe','no'].includes(body.rsvp))
    vote.rsvp=body.rsvp
    // A decline replaces any previous preferences. An RSVP alone is also valid.
    if(vote.rsvp==='no'||(Array.isArray(body.mountains)&&!body.mountains.length&&
      Array.isArray(body.days)&&!body.days.length))return {key,vote}
  }
  vote.mountains=choices(body.mountains,10,id=>poll.mountains.some(m=>m.id===id))
  vote.days=choices(body.days,14,d=>poll.days.includes(d))
  return {key,vote}
}
export function parseComment(body){
  const name=label(body?.name,32)
  const text=body.text
  check(typeof text==='string'&&text.trim()&&text.length<=500&&!/[\x00-\x09\x0b-\x1f]/.test(text))
  return {name,text:text.trim(),at:new Date().toISOString()}
}
export function publicTrip({code,title,organizer_password_hash,recovery_email_hash,access_version=0,organizer_name=null,lodging=null,mountains,days,ballots,start_date,end_date,cancelled=false,comments=[]}) {
  return {code,title,accessVersion:access_version,hasRecovery:!!recovery_email_hash,hasPassword:!!organizer_password_hash,organizer:organizer_name,lodging,mountains,days,cancelled,start:start_date??days[0],end:end_date??days.at(-1),comments,votes:Object.values(ballots)}
}
export async function handleTrips(req,res) {
  const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data))
  const match=req.url.match(/^\/api\/trips(?:\/([A-F0-9]{12})(\/organizer|\/recovery)?)?$/)
  if(!match) return reply(404,null)
  const code=match[1], method=req.method
  if(match[2]&&method!=='POST')return reply(405,null)
  if(!(code?['GET','PUT','POST','PATCH','DELETE']:['POST']).includes(method)) return reply(405,null)
  if(!allowed(req,method!=='GET')) return reply(429,null)
  let body
  if(method!=='GET'){
    if(req.headers['sec-fetch-site']==='cross-site'||req.headers['content-type']?.split(';')[0]!=='application/json') return reply(403,null)
    try{
      const parts=[]
      let bytes=0
      for await(const part of req){
        bytes+=part.length
        if(bytes>8192) return reply(413,null)
        parts.push(part)
      }
      body=JSON.parse(Buffer.concat(parts).toString())
    }catch{return reply(400,null)}
  }
  if(!process.env.DATABASE_URL) return reply(503,null)
  try{
    const sql=neon(process.env.DATABASE_URL,{fetchOptions:{signal:AbortSignal.timeout(12000)}})
    if(!code){
      const trip=await parseTrip(body)
      const id=randomBytes(6).toString('hex').toUpperCase()
      // The creator keeps the secret; we store only its hash so they alone can delete.
      const owner=typeof body.owner==='string'&&/^[a-f0-9]{64}$/.test(body.owner)
        ? createHash('sha256').update(body.owner).digest('hex') : null
      check(owner&&validOrganizerPassword(body.password))
      const recoveryEmail=body.email?emailHash(id,body.email):null
      const passwordHash=await hashPassword(body.password)
      const [,rows]=await sql.transaction([
        sql`DELETE FROM trip_polls WHERE expires_at<=now()`,
        sql`INSERT INTO trip_polls(code,title,mountains,days,start_date,end_date,expires_at,owner,organizer_name,lodging,organizer_password_hash,recovery_email_hash)
           VALUES(${id},${trip.title},${JSON.stringify(trip.mountains)}::jsonb,${JSON.stringify(trip.days)}::jsonb,${trip.start},${trip.end},${trip.expires},${owner},${trip.organizer},
             ${trip.lodging?JSON.stringify(trip.lodging):null}::jsonb,${passwordHash},${recoveryEmail}) RETURNING *`
      ])
      return reply(201,publicTrip(rows[0]))
    }
    const [poll]=await sql`SELECT * FROM trip_polls WHERE code=${code} AND expires_at>now()`
    if(!poll) return reply(404,null)
    const scope=code+':'+poll.access_version
    if(match[2]==='/recovery')return await recover(sql,poll,body,reply)
    if(match[2]){
      if(body?.logout===true){
        revoke(body.token,scope)
        return reply(200,{})
      }
      if(!allowLogin(code))return reply(429,null)
      if(!await verifyPassword(body?.password,poll.organizer_password_hash))return reply(403,null)
      return reply(200,{...grant(scope,60),version:poll.access_version})
    }
    if(method==='GET') return reply(200,publicTrip(poll))
    if(method==='DELETE'||method==='PATCH'){
      check(typeof body?.token==='string' && /^[a-f0-9]{64}$/.test(body.token))
      if(!poll.owner || (!authorized(body.token,scope)&&createHash('sha256').update(body.token).digest('hex')!==poll.owner)) return reply(403,null)
      if(method==='PATCH'){
        if(body.email!==undefined){
          const digest=emailHash(code,body.email)
          const [updated]=await sql`UPDATE trip_polls SET recovery_email_hash=${digest}
            WHERE code=${code} AND owner=${poll.owner} AND expires_at>now()
            AND (recovery_email_hash IS NULL OR recovery_email_hash=${digest}) RETURNING *`
          return updated?reply(200,publicTrip(updated)):reply(409,null)
        }
        if(body.password!==undefined){
          check(validOrganizerPassword(body.password)&&!poll.organizer_password_hash)
          const hash=await hashPassword(body.password)
          const [updated]=await sql`UPDATE trip_polls SET organizer_password_hash=${hash}
            WHERE code=${code} AND owner=${poll.owner} AND organizer_password_hash IS NULL AND expires_at>now() RETURNING *`
          return updated?reply(200,publicTrip(updated)):reply(409,null)
        }
        if(body.lodging!==undefined){
          check(body.organizer===undefined&&body.cancelled===undefined)
          if(poll.cancelled)return reply(423,null)
          const lodging=parseLodging(body.lodging,poll.mountains)
          const [updated]=await sql`UPDATE trip_polls SET lodging=${lodging?JSON.stringify(lodging):null}::jsonb
            WHERE code=${code} AND owner=${poll.owner} AND expires_at>now() AND NOT cancelled RETURNING *`
          return updated?reply(200,publicTrip(updated)):reply(409,null)
        }
        const renaming=body.organizer!==undefined
        check(renaming?body.cancelled===undefined:typeof body.cancelled==='boolean')
        const organizer=renaming?label(body.organizer,32):null
        const [updated]=await sql`UPDATE trip_polls SET
          organizer_name=COALESCE(${organizer},organizer_name),
          cancelled=COALESCE(${body.cancelled??null},cancelled)
          WHERE code=${code} AND owner=${poll.owner} AND expires_at>now() RETURNING *`
        return updated?reply(200,publicTrip(updated)):reply(404,null)
      }
      await sql`DELETE FROM trip_polls WHERE code=${code} AND owner=${poll.owner}`
      return reply(200,{code,deleted:true})
    }
    if(poll.cancelled)return reply(423,null)
    if(method==='POST'){
      const comment=parseComment(body)
      const [updated]=await sql`UPDATE trip_polls SET comments=comments || ${JSON.stringify([comment])}::jsonb
        WHERE code=${code} AND expires_at>now() AND NOT cancelled AND jsonb_array_length(comments)<200 RETURNING *`
      return updated?reply(201,publicTrip(updated)):reply(409,null)
    }
    const {key,vote}=parseVote(body,poll)
    // Merge on the database row so simultaneous submissions cannot lose one another.
    const [next]=await sql`UPDATE trip_polls SET ballots=ballots || ${JSON.stringify({[key]:vote})}::jsonb
      WHERE code=${code} AND expires_at>now()
      AND NOT cancelled AND (ballots ? ${key} OR (SELECT count(*) FROM jsonb_object_keys(ballots))<100) RETURNING *`
    return next ? reply(200,publicTrip(next)) : reply(409,null)
  }catch(e){
    if(e.message==='Invalid poll input') return reply(400,null)
    return reply(503,null)
  }
}
