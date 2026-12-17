// Offline conversion only. Download ski_areas.geojson at most once per day.
import {readFile, writeFile} from 'node:fs/promises'
import {resorts, miles} from '../src/resorts.ts'
import sources from '../src/sources.json' with {type:'json'}

const [, , path, asOf] = process.argv
if (!path || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
  throw Error('Usage: npm run directory:import -- /path/to/ski_areas.geojson YYYY-MM-DD')
}
const {features} = JSON.parse(await readFile(path,'utf8'))
// Preserve the reporting keys, names and weather points already used in
// favorites, trail maps, the weather archive and push subscriptions.
const featured = {
  wb:'way/474288286', va:'way/531009607', ni:'relation/14756845',
  wisp:'way/980981935', wt:'relation/13532756', lm:'relation/13532755',
  snow:'relation/5883752', ss:'way/256580493', tm:'relation/5883857', wg:'way/1023791593',
  // Chamonix covers the valley, which contains several separate ski areas.
}
const clean = s => s?.trim().replace(/\s+/g,' ')
const candidates = []
for (const {properties:p} of features) {
  if (!clean(p.name) || p.status !== 'operating' || !p.activities.includes('downhill')) continue
  const [lon,lat] = p.viewportHint?.center ?? []
  const osm = p.sources.find(s=>s.type==='openstreetmap')?.id
  const ski = p.sources.find(s=>s.type==='skimap.org')?.id
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat)>90 || Math.abs(lon)>180 || !(osm || ski)) continue
  const place = p.places[0]
  const {locality,region,country} = place?.localized.en ?? {}
  const id = osm ? 'osm'+osm.replace('/','') : 'sm'+ski
  const name = clean(p.name)
  const summit = p.statistics?.maxElevation
  const label = [...new Set([locality,region,country].filter(Boolean))].join(', ')
  candidates.push({
    osm, ski, id, name, region:label||'Unknown region', country:place?.iso3166_1Alpha2 ?? null,
    lat:+lat.toFixed(5), lon:+lon.toFixed(5),
    elevation:Number.isFinite(summit) ? Math.round(summit) : null,
    aliases:[place?.iso3166_2,...p.places.slice(1).flatMap(q=>Object.values(q.localized.en))].filter(Boolean).join(' '),
  })
}
const areas = resorts.map(({name,region,lat,lon}, priority)=>{
  const [id] = sources[name]
  const match = candidates.find(r=>r.osm && r.osm===featured[id])
  if (featured[id] && !match) throw Error('Check source mapping for '+name)
  return {id, name, region, lat, lon, priority, country:match?.country ?? 'FR',
    elevation:match?.elevation ?? null, aliases:match ? [match.name,match.region,match.aliases].join(' ') : 'Chamonix Mont Blanc FR-74'}
})
// Some ski areas have multiple overlapping OSM features. Keep separate
// locations with the same name and retain alternate spellings for search.
const used = new Map()
const nearby = (a,b) => miles(a,{latitude:b.lat,longitude:b.lon}) <= 2
const featuredIds = new Set(Object.values(featured))
for (const candidate of candidates.sort((a,b)=>Number(b.elevation!=null)-Number(a.elevation!=null) || a.id.localeCompare(b.id))) {
  const {osm,ski,...area} = candidate
  if (featuredIds.has(osm)) continue
  const keys = ['name:'+area.name.toLowerCase()]
  if (ski) keys.push('ski:'+ski)
  const duplicate = keys.flatMap(k=>used.get(k) ?? []).find(r=>nearby(r,area))
  if (duplicate) {
    if (duplicate.name!==area.name) duplicate.aliases+=' '+area.name
    continue
  }
  areas.push(area)
  for (const key of keys) used.set(key,[...used.get(key) ?? [],area])
}
// The legacy activity feed uses names as keys. Disambiguate homonyms.
const names = Object.groupBy(areas,r=>r.name)
const taken = new Set(resorts.map(r=>r.name))
for (const area of areas.slice(resorts.length)) {
  if (names[area.name].length>1) area.name+=' · '+area.region.split(', ')[0]
  if (taken.has(area.name) || area.name in Object.prototype) area.name+=' · '+area.id
  taken.add(area.name)
}
const directory = {
  asOf, license:'https://opendatacommons.org/licenses/odbl/1-0/',
  attribution:"Data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL), Skimap.org, Who's On First, © Mapterhorn",
  areas,
}
if (areas.length<4000 || new Set(areas.map(r=>r.id)).size!==areas.length ||
  areas.some(r=>!(/^[a-z0-9]{1,40}$/.test(r.id)))) throw Error('Unexpected source data. Check the input before replacing the snapshot.')
await writeFile(new URL('../public/ski-areas.json',import.meta.url),JSON.stringify(directory)+'\n')
console.log(areas.length,'ski areas across',new Set(areas.map(r=>r.country).filter(Boolean)).size,'country codes')
