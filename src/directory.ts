import {resorts, type Resort} from './resorts.ts'

export interface Area {
  id:string
  name:string
  region:string
  lat:number
  lon:number
  featured:boolean
  elevation:number|null
}
export type Page = {
  total:number; matched:number; items:Area[]; source:'neon'|'snapshot'; asOf:string
}
export type DirectoryState = {
  active:Resort[]; total?:number; source?:Page['source']; unavailable?:boolean
}
export type SearchProps = {
  query:string; saved:string[]; open:(r:Resort)=>void; toggle:(r:Resort)=>void
  point?:GeolocationCoordinates; clear:()=>void
}

function valid(r:Area) {
  return typeof r?.id==='string' && /^[a-z0-9]{1,40}$/.test(r.id) &&
    typeof r.name==='string' && !!r.name.trim() && !(r.name in Object.prototype) &&
    typeof r.region==='string' && !!r.region.trim() &&
    Number.isFinite(r.lat) && Math.abs(r.lat)<=90 && Number.isFinite(r.lon) && Math.abs(r.lon)<=180
}

// Stable directory IDs identify additions. Existing names still identify the
// original resorts in the local journal, trail shortcuts and alert settings.
export function toResort(r:Area):Resort {
  if (!valid(r)) throw Error('Invalid resort')
  const seed = resorts.find(s=>s.name===r.name)
  if (seed) return {...seed,lat:r.lat,lon:r.lon,region:r.region}
  return {id:r.id,name:r.name,region:r.region,lat:r.lat,lon:r.lon,
    hue:Math.round((r.lon+r.lat)*100)%90}
}

export function restoreAdditions(raw:string|null):Resort[] {
  const unique = new Map<string,Resort>()
  try {
    const rows = JSON.parse(raw??'[]')
    if (Array.isArray(rows)) for (const row of rows) {
      if (!valid(row)) continue
      const resort=toResort(row)
      if (resort.id) unique.set(resort.id,resort)
    }
  } catch { /* Ignore invalid or inaccessible storage. */ }
  return [...unique.values()]
}

export function activeResorts(items:Area[], additions:Resort[]) {
  const featured = items.filter(r=>r.featured).map(toResort)
  const saved = additions.map(r=>{
    const fresh = items.find(item=>item.id===r.id)
    return fresh ? toResort(fresh) : r
  })
  return [...(featured.length?featured:resorts),...saved]
}

export function batches<T>(list:T[], size:number):T[][] {
  return Array.from({length:Math.ceil(list.length/size)},(_,i)=>list.slice(i*size,(i+1)*size))
}
