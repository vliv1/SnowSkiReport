import type {Resort} from './resorts'
import type {Area} from './directory'
import type {Origin} from './drives'
import type {Preferences} from './scoring'

export type Watch={resort:Resort;date:string;buffer:number;origin?:Origin;maxMinutes:number}
export type HubProps={
  mode:'watch'|'group';point?:GeolocationCoordinates;nearby:()=>void;open:(r:Resort)=>void
  prefs:Preferences;initial?:Watch;watch:(trip:Watch)=>void
}
export type Vote={name:string;mountains:string[];days:string[];rsvp?:'yes'|'maybe'|'no'}
export type Lodging={totalCents:number;people?:number;mountainId:string|null;url?:string}
export type Poll={accessVersion:number;hasRecovery:boolean;hasPassword:boolean;lodging:Lodging|null;organizer:string|null;cancelled:boolean;start:string;end:string;comments:{name:string;text:string;at:string}[];code:string;title:string;mountains:Area[];days:string[];votes:Vote[]}

export function confirmedCount(votes:Vote[]){
  return votes.filter(v=>v.rsvp==='yes').length
}

// Use the same validation for submitted listings and links rendered from saved trips.
export function rentalUrl(value:unknown){
  if(typeof value!=='string'||value.length>2048||!/^https:\/\//i.test(value)||/[\s\\]/.test(value))return null
  try{
    const url=new URL(value)
    if(url.username||url.password||url.href.length>2048)return null
    return url.href
  }catch{return null}
}

export function combinations(poll:Poll){
  return poll.mountains.flatMap(area=>poll.days.map(date=>({
    area,date,count:poll.votes.filter(v=>v.mountains.includes(area.id)&&v.days.includes(date)).length
  }))).sort((a,b)=>b.count-a.count||a.date.localeCompare(b.date))
}
export function dateText(date:string){
  return new Date(date+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
}
export function today(offset=0){
  const d=new Date()
  d.setDate(d.getDate()+offset)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function readLocal<T>(key:string,fallback:T):T{
  try{return JSON.parse(localStorage.getItem(key)??'null')??fallback}catch{return fallback}
}
export function storeLocal(key:string,value:unknown){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}

// Resort-local daytime hours remain useful even if there is no ski recommendation.
export function daytime(hourly:import('./forecastTools').Hourly,date:string){
  const hours=hourly.time.flatMap((time,i)=>{
    const temp=hourly.temperature_2m[i],wind=hourly.wind_speed_10m[i],snow=hourly.snowfall[i]
    if(!time.startsWith(date+'T')||hourly.is_day[i]!==1||![temp,wind,snow].every(Number.isFinite)||snow<0)return []
    return [{temp,wind,snow}]
  })
  if(!hours.length)return null
  return {
    hours:hours.length,
    low:Math.round(Math.min(...hours.map(h=>h.temp))),
    high:Math.round(Math.max(...hours.map(h=>h.temp))),
    wind:Math.round(Math.max(...hours.map(h=>h.wind))),
    snow:(hours.reduce((total,h)=>total+h.snow,0)/2.54).toFixed(1)
  }
}

export function validOrganizerPassword(value:unknown):value is string{
  return typeof value==='string'&&value.length<=128&&Array.from(value.trim()).length>=4&&/\p{L}/u.test(value)&&/\p{Nd}/u.test(value)
}

export function normalizeEmail(value:unknown){
  if(typeof value!=='string')return ''
  const email=value.trim().toLowerCase()
  return email.length<=254&&/^[a-z0-9_+.'%-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email)?email:''
}
