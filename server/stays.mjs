// Lodging near a ski area from OpenStreetMap (ODbL) via the public Overpass API.
// OpenStreetMap lists places, not availability or prices.
export const radii = [5, 10, 15, 20, 30, 50]
export const kinds = {
  hotel: 'Hotel', motel: 'Motel', chalet: 'Chalet / cabin', guest_house: 'Guest house / B&B',
  apartment: 'Apartment', hostel: 'Hostel', alpine_hut: 'Alpine hut',
}
const overpass = 'https://overpass-api.de/api/interpreter'
const limit = 400
const metersPerMile = 1609.344
const cache = new Map()
const attempts = new Map()

export function parseStayRequest(params) {
  const lat = Number(params.get('lat')), lon = Number(params.get('lon')), miles = Number(params.get('miles'))
  if (!/^-?\d{1,3}(\.\d{1,6})?$/.test(params.get('lat') ?? '') || !/^-?\d{1,3}(\.\d{1,6})?$/.test(params.get('lon') ?? '') ||
      Math.abs(lat) > 90 || Math.abs(lon) > 180 || !radii.includes(miles)) return null
  // Round to about 100 m so nearby requests share a cache entry.
  return {lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000, miles}
}

export function distance(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2
  return 7917.6 * Math.asin(Math.sqrt(Math.min(1, a)))
}

function link(value) {
  if (typeof value !== 'string' || value.length > 500) return null
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch { return null }
}

function text(value, max = 120) {
  return typeof value === 'string' && value.trim() && !/[\x00-\x1f]/.test(value) ? value.trim().slice(0, max) : null
}

export function parseStays(payload, {lat, lon, miles}) {
  if (!Array.isArray(payload?.elements)) throw Error('Unexpected lodging response')
  const seen = new Set()
  const stays = []
  for (const el of payload.elements) {
    const tags = el?.tags ?? {}
    const point = el.type === 'node' ? el : el.center
    const name = text(tags.name)
    const kind = kinds[tags.tourism]
    if (!name || !kind || !Number.isFinite(point?.lat) || !Number.isFinite(point?.lon)) continue
    const away = distance(lat, lon, point.lat, point.lon)
    if (away > miles) continue
    // A building and its entrance node are often mapped separately with the same name.
    const key = name.toLowerCase() + '|' + tags.tourism
    if (seen.has(key)) continue
    seen.add(key)
    const street = [text(tags['addr:housenumber'], 20), text(tags['addr:street'])].filter(Boolean).join(' ')
    stays.push({
      away, id: el.type + '/' + el.id, name, kind, miles: Math.round(away * 10) / 10,
      lat: point.lat, lon: point.lon,
      address: [street, text(tags['addr:city'])].filter(Boolean).join(', ') || null,
      website: link(tags.website ?? tags['contact:website'] ?? tags.url),
      stars: /^[1-7](\.5)?S?$/.test(tags.stars ?? '') ? parseFloat(tags.stars) : null,
    })
  }
  stays.sort((a, b) => a.away - b.away || a.name.localeCompare(b.name))
  return {stays: stays.slice(0, 150).map(({away, ...stay}) => stay), truncated: payload.elements.length >= limit, checked: Date.now()}
}

async function lookup(input) {
  const tourism = Object.keys(kinds).join('|')
  const query = `[out:json][timeout:25];nwr(around:${Math.round(input.miles * metersPerMile)},${input.lat},${input.lon})` +
    `[tourism~"^(${tourism})$"];out center tags ${limit};`
  const response = await fetch(overpass, {
    method: 'POST', signal: AbortSignal.timeout(60000),
    headers: {'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Carvebound/0.1 (ski area lodging lookup)'},
    body: new URLSearchParams({data: query}),
  })
  if (!response.ok) throw Error('Lodging HTTP ' + response.status)
  return parseStays(await response.json(), input)
}

// Reuse a complete larger-radius result instead of asking Overpass again.
export function narrow(result, miles) {
  if (!result || result.truncated) return null
  return {...result, stays: result.stays.filter(s => s.miles <= miles)}
}

function cached(input) {
  const key = [input.lat, input.lon, input.miles].join(',')
  const now = Date.now()
  const hit = cache.get(key)
  if (hit && hit.expires > now) return hit.data
  for (const larger of radii.filter(r => r > input.miles)) {
    const entry = cache.get([input.lat, input.lon, larger].join(','))
    const reuse = entry?.expires > now && entry.settled && narrow(entry.settled, input.miles)
    if (reuse && entry.settled.stays.length < 150) return Promise.resolve(reuse)
  }
  for (const [k, v] of cache) if (v.expires <= now || cache.size > 300) cache.delete(k)
  const entry = {expires: now + 6 * 3600000, data: lookup(input)}
  entry.data.then(result => { entry.settled = result }, () => { entry.expires = Date.now() + 60000 })
  cache.set(key, entry)
  return entry.data
}

function limited(req) {
  const now = Date.now()
  const ip = req.socket.remoteAddress ?? 'local'
  for (const [k, v] of attempts) if (v.expires < now) attempts.delete(k)
  const entry = attempts.get(ip) ?? {expires: now + 60000, count: 0}
  attempts.set(ip, entry)
  return ++entry.count > 30
}

export async function handleStays(req, res, find = cached) {
  if (req.method !== 'GET') return res.writeHead(405, {Allow: 'GET'}).end()
  const input = parseStayRequest(new URL(req.url, 'http://localhost').searchParams)
  if (!input) return res.writeHead(400).end()
  if (limited(req)) return res.writeHead(429).end()
  try {
    const data = await find(input)
    res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'private, max-age=3600'}).end(JSON.stringify(data))
  } catch (err) {
    console.warn('Lodging lookup failed.', /^Lodging HTTP \d{3}$/.test(err?.message) ? err.message : err?.name)
    res.writeHead(503).end()
  }
}
