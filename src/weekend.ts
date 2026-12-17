import {batches} from './directory.ts'
import {skiCandidates, skiThresholds, type Hourly, type SkiWindow} from './forecastTools.ts'
import type {Resort} from './resorts'
import type {Drive} from './drives'
import type {Preferences} from './scoring'

const hour = 3600000
export type WeekendDay = 'Both days' | 'Saturday' | 'Sunday'
export type WeekendForecast = {zone:string; times:number[]; hourly:Hourly}
export type WeekendForecasts = Record<string,WeekendForecast | undefined>
export type Reports = {
  base?:[number,number] | null
  trails?:{open:number; total:number}
  baseTime?:number
  trailTime?:number
}
export type TripSettings = {
  date?:string; day:WeekendDay; buffer:number; maxMinutes:number; prefs:Preferences
}
export type TripOption = {
  slot:SkiWindow; start:number; zone:string; snow:number|null; score:number
  leave?:number; arrive?:number
}
export type MountainPlan = Reports & {
  resort:Resort; pick?:TripOption; reason?:string; drive?:Drive
}

// Keep the UTC instant for travel arithmetic. Only the calendar and the
// daylight window scorer need local clock labels.
function localClock(zone:string) {
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,dateStyle:'short',timeStyle:'short',hourCycle:'h23'})
  return (ms:number)=>fmt.format(ms).replace(' ','T')
}

export function weekendDates(now:number, zone:string) {
  const local=localClock(zone)(now)
  const today=Date.parse(local.slice(0,10))
  const weekday=new Date(today).getUTCDay()
  const thisSunday = weekday===0 && (local.slice(11)<'13:00' || (local.slice(11)==='13:00' && now%60000===0))
  const saturday=today+(thisSunday ? -1 : 6-weekday)*24*hour
  return [saturday,saturday+24*hour].map(t=>new Date(t).toISOString().slice(0,10))
}

interface Model {
  latitude:number; longitude:number; location_id?:number; timezone:string
  hourly_units:Record<string,string>
  hourly:Omit<Hourly,'time'> & {time:number[]}
}

export function parseWeekend(payload:Model[], list:Resort[]):WeekendForecasts {
  if (!Array.isArray(payload)) throw Error('Missing weekend data')
  const forecasts:WeekendForecasts={}
  payload.forEach((item,i)=>{
    const r=list[item?.location_id ?? i], h=item?.hourly, u=item?.hourly_units
    if (!r || !item?.timezone || !(Math.abs(item.latitude-r.lat)<.25 && Math.abs(item.longitude-r.lon)<.25) ||
        u?.time!=='unixtime' || u.snowfall!=='cm' || u.temperature_2m!=='°F' || u.wind_speed_10m!=='mp/h' ||
        u.rain!=='mm' || u.showers!=='mm' || !Array.isArray(h?.time) || !h.time.length ||
        ![h.is_day,h.temperature_2m,h.wind_speed_10m,h.rain,h.showers,h.snowfall,h.weather_code].every(Array.isArray) ||
        h.time.some((t,j)=>!Number.isFinite(t) || (j>0 && t-h.time[j-1]!==3600))) return
    try {
      const times=h.time.map(t=>t*1000)
      forecasts[r.name]={zone:item.timezone,times,hourly:{...h,time:times.map(localClock(item.timezone))}}
    } catch { /* A bad time zone or timestamp only affects this mountain. */ }
  })
  if (!Object.keys(forecasts).length) throw Error('Weekend data unavailable')
  return forecasts
}

export async function weekendForecasts(list:Resort[], signal:AbortSignal):Promise<WeekendForecasts> {
  const results=await Promise.allSettled(batches(list,25).map(group=>weekendBatch(group,signal)))
  const good=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[])
  if (!good.length) throw Error('Weekend forecast unavailable')
  return Object.assign({},...good)
}

async function weekendBatch(list:Resort[],signal:AbortSignal) {
  // Include the day before a same-day ski window and next Sunday if this
  // Sunday's ski hours have passed. The resort profile stays at seven days.
  const params = new URLSearchParams({
    latitude:list.map(r=>r.lat).join(','), longitude:list.map(r=>r.lon).join(','),
    hourly:'temperature_2m,wind_speed_10m,rain,showers,snowfall,weather_code,is_day',
    temperature_unit:'fahrenheit',wind_speed_unit:'mph',timezone:'auto',
    timeformat:'unixtime',forecast_hours:'204',past_hours:'24',
  })
  const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{
    signal:AbortSignal.any([signal,AbortSignal.timeout(18000)]),
  })
  if (!response.ok) throw Error('Weekend forecast unavailable')
  const payload=await response.json()
  return parseWeekend(Array.isArray(payload)?payload:[payload],list)
}

// Each reading ends at its timestamp. Snow after the window starts
// doesn't count towards the fresh snow available when the skier starts.
function precedingSnow(hourly:Hourly,index:number) {
  if (index<23) return null
  const snow=hourly.snowfall.slice(index-23,index+1)
  if (snow.length!==24 || snow.some(v=>!Number.isFinite(v) || v<0)) return null
  return snow.reduce((sum,v)=>sum+v,0)/2.54
}

export function weekendScore(weather:number, snow:number|null, reports:Reports, drive:Drive|undefined, settings:TripSettings) {
  const factors:[number,number][]=[[40,weather/100]]
  if (snow!==null) factors.push([20,Math.min(1,snow/settings.prefs.target)])
  if (reports.trails?.total) factors.push([15,reports.trails.open/reports.trails.total])
  if (reports.base) factors.push([10,Math.min(1,reports.base[0]/24)])
  if (drive) factors.push([15,Math.max(0,1-drive.minutes/settings.maxMinutes)])
  const points=factors.reduce((sum,[weight,ratio])=>sum+weight*ratio,0)
  return Math.round(100*points/factors.reduce((sum,[weight])=>sum+weight,0))
}

export function planMountain(resort:Resort, forecast:WeekendForecast|undefined, reports:Reports,
  settings:TripSettings, now:number, drive?:Drive|null):MountainPlan {
  // undefined means no origin selected. null means no route from the selected origin.
  const row={resort,...reports,drive:drive ?? undefined}
  if (reports.trails?.open===0) return {...row,reason:'No trails reported open'}
  if (drive===null) return {...row,reason:'No nearby route'}
  if (drive && drive.minutes>settings.maxMinutes) return {...row,reason:'Over drive limit'}
  if (!forecast) return {...row,reason:'Forecast unavailable'}
  const {zone,hourly,times}=forecast
  const {prefs,day,buffer}=settings
  const dates=settings.date?[settings.date]:weekendDates(now,zone)
  const candidates=skiCandidates(hourly,dates[0]+'T00:00',prefs.ideal,prefs.windLimit)
  let pick:TripOption|undefined
  let reason='No qualifying window'
  for (const slot of candidates) {
    const which=dates.indexOf(slot.date)
    if (which<0 || (day!=='Both days' && day!==['Saturday','Sunday'][which])) continue
    if (slot.score<skiThresholds.moderate) continue
    const start=times[slot.index]
    const arrive=drive ? start-buffer*60000 : undefined
    const leave=drive ? start-(drive.minutes+buffer)*60000 : undefined
    if ((leave ?? start)<now) {
      reason='Too late to start'
      continue
    }
    const snow=precedingSnow(hourly,slot.index)
    const score=weekendScore(slot.score,snow,reports,drive,settings)
    if (!pick || score>pick.score || (score===pick.score && slot.score>pick.slot.score))
      pick={slot,start,zone,snow,score,leave,arrive}
  }
  return pick ? {...row,pick} : {...row,reason}
}

export function byWeekendScore(a:MountainPlan,b:MountainPlan) {
  return (b.pick?.score ?? -1)-(a.pick?.score ?? -1) ||
    (a.drive?.minutes ?? Infinity)-(b.drive?.minutes ?? Infinity) ||
    (a.pick?.start ?? Infinity)-(b.pick?.start ?? Infinity) || a.resort.name.localeCompare(b.resort.name)
}
