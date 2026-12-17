import {batches} from './directory.ts'
import {miles, type Resort} from './resorts.ts'

export type Origin = {name:string; latitude:number; longitude:number; zone:string; device?:boolean}
export type Drive = {minutes:number; miles:number}
export type Drives = Record<string, Drive | undefined>
type Coordinate = [number, number]
const valid = (lat:number, lon:number) =>
  Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180

export function deviceOrigin(point:Pick<GeolocationCoordinates,'latitude'|'longitude'>):Origin {
  return {name:'My location', latitude:+point.latitude.toFixed(2), longitude:+point.longitude.toFixed(2),
    zone:Intl.DateTimeFormat().resolvedOptions().timeZone, device:true}
}

type Place = {name:string; latitude:number; longitude:number; admin1?:string; country_code?:string; timezone:string}
export function places(results:Place[]):Origin[] {
  return results.flatMap(p=>{
    if (!p?.name || !valid(p.latitude,p.longitude) || !p.timezone) return []
    try { new Intl.DateTimeFormat('en-US',{timeZone:p.timezone}) } catch { return [] }
    const name = [p.name,p.admin1,p.country_code].filter(Boolean).join(', ')
    return [{name,latitude:p.latitude,longitude:p.longitude,zone:p.timezone}]
  })
}

export async function searchCities(query:string, signal:AbortSignal) {
  const params = new URLSearchParams({name:query.trim(),count:'6',language:'en'})
  const response = await fetch('https://geocoding-api.open-meteo.com/v1/search?'+params,{
    signal:AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok) throw Error('City search failed')
  return places((await response.json()).results ?? [])
}

// All routing is initiated by the visitor. Serialize requests and keep at
// least a second between starts, including after failures or cancellation.
const provider = 'https://routing.openstreetmap.de/routed-car/'
let queue: Promise<void> = Promise.resolve()
let nextRequest = 0
function request(path:string, signal:AbortSignal) {
  const response = queue.then(async()=>{
    signal.throwIfAborted()
    const delay = nextRequest - Date.now()
    if (delay>0) await new Promise(resolve=>setTimeout(resolve,delay))
    signal.throwIfAborted()
    nextRequest = Date.now()+1100
    const result = await fetch(provider+path, {
      signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]), cache:'no-store',
    })
    if (!result.ok) throw Error('Routing unavailable')
    return result.json()
  })
  queue = response.then(()=>{},()=>{})
  return response
}

type Waypoint = {distance:number}
interface Matrix {
  code:string
  sources:Waypoint[]
  destinations:Waypoint[]
  durations:(number|null)[][]
  distances:(number|null)[][]
}
function onRoad(point?:Waypoint) {
  return !!point && Number.isFinite(point.distance) && point.distance>=0 && point.distance<=2500
}
export function parseDrives(data:Matrix, list:Resort[]):Drives {
  const times=data?.durations?.[0], lengths=data?.distances?.[0]
  if (data?.code!=='Ok' || times?.length!==list.length || lengths?.length!==list.length ||
      data.destinations?.length!==list.length || !onRoad(data.sources?.[0])) throw Error('Invalid route table')
  const drives:Drives={}
  list.forEach((r,i)=>{
    const duration=times[i], distance=lengths[i]
    if (duration==null || distance==null || !Number.isFinite(duration) || !Number.isFinite(distance) ||
        duration<0 || distance<0 || !onRoad(data.destinations[i])) return
    drives[r.name]={minutes:Math.ceil(duration/60), miles:Math.round(distance/1609.344)}
  })
  return drives
}

const start = (o:Origin) => o.longitude+','+o.latitude
const end = (r:Resort) => r.lon+','+r.lat
export async function driveTimes(origin:Origin, resorts:Resort[], signal:AbortSignal):Promise<Drives> {
  // One origin, multiple destinations. Skip distant continents for day trips.
  const nearby = resorts.filter(r=>miles(r,origin)<=1000)
  const times:Drives={}
  for (const group of batches(nearby,40)) {
    Object.assign(times,await driveBatch(origin,group,signal))
  }
  return times
}

async function driveBatch(origin:Origin,nearby:Resort[],signal:AbortSignal) {
  const coordinates = [start(origin),...nearby.map(end)].join(';')
  const ids = nearby.map((_,i)=>i+1).join(';')
  const table = await request('table/v1/driving/'+coordinates+'?sources=0&destinations='+ids+
    '&annotations=duration,distance&generate_hints=false',signal)
  return parseDrives(table, nearby)
}

export async function roadLine(origin:Origin, r:Resort, signal:AbortSignal):Promise<Coordinate[]> {
  const result = await request('route/v1/driving/'+start(origin)+';'+end(r)+
    '?geometries=geojson&overview=simplified&steps=false',signal)
  const line = result?.routes?.[0]?.geometry
  if (result?.code!=='Ok' || line?.type!=='LineString' || !Array.isArray(line.coordinates) ||
      line.coordinates.length<2 || !line.coordinates.every((c:Coordinate)=>Array.isArray(c) && valid(c[1],c[0])))
    throw Error('Route geometry unavailable')
  return line.coordinates
}

export function directions(origin:Origin, r:Resort) {
  const params=new URLSearchParams({api:'1',origin:origin.latitude+','+origin.longitude,
    destination:r.lat+','+r.lon,travelmode:'driving'})
  return 'https://www.google.com/maps/dir/?'+params
}

export function duration(minutes:number) {
  const remainder=minutes%60
  return minutes<60 ? minutes+' min' : Math.floor(minutes/60)+'h'+(remainder?' '+remainder+'m':'')
}
