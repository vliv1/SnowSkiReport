import type { Resort } from './resorts'
const avg=(a:number[])=>a.reduce((n,v)=>n+v,0)/a.length

export const skiThresholds = {best: 75, moderate: 45} as const

export function skiRating(score: number) {
  if (score >= skiThresholds.best) return 'Best'
  if (score >= skiThresholds.moderate) return 'Moderate'
  return 'Poor'
}

export type SkiWindow = ReturnType<typeof windows>[number]
export function windowTime(start: number) {
  return String(start).padStart(2, '0') + ':00–' + (start + 3) + ':00'
}

export interface Hourly {
  time:string[];temperature_2m:number[];wind_speed_10m:number[];snowfall:number[];
  rain:number[];showers:number[];weather_code:number[];is_day:number[]
}
export function skiCandidates(h:Hourly,now:string,ideal:number,windLimit:number){
  if(!Array.isArray(h?.time))throw Error('Missing hours')
  return h.time.flatMap((time,i)=>{
    const start=Number(time.slice(11,13))
    if(time<now||start<9||start>13||!time.endsWith(':00'))return []
    const date=time.slice(0,10)
    const span=[i,i+1,i+2]
    if(span.some((j,k)=>h.time[j]!==date+'T'+String(start+k).padStart(2,'0')+':00'||
      h.is_day[j]!==1||[h.temperature_2m,h.wind_speed_10m,h.weather_code]
        .some(a=>!Number.isFinite(a?.[j]))||h.wind_speed_10m[j]<0||h.weather_code[j]<0||
      h.weather_code[j]>=95||[56,57,66,67].includes(h.weather_code[j])))return []
    // Hourly precipitation is reported at the end of its accumulation period.
    const ends=span.map(j=>j+1)
    if(ends.some((j,k)=>h.time[j]!==date+'T'+(start+k+1)+':00'||
      [h.rain,h.showers,h.snowfall].some(a=>!Number.isFinite(a?.[j])||a[j]<0)))return []
    const temp=Math.round(avg(span.map(j=>h.temperature_2m[j])))
    const wind=Math.round(Math.max(...span.map(j=>h.wind_speed_10m[j])))
    const rain=ends.reduce((s,j)=>s+h.rain[j]+h.showers[j],0)
    const snow=ends.reduce((s,j)=>s+h.snowfall[j],0)/2.54
    const fog=span.some(j=>[45,48].includes(h.weather_code[j]))
    const score=Math.max(0, Math.round(85+Math.min(15,snow*8)-Math.min(35,Math.abs(temp-ideal)*2)
      -Math.min(40,Math.max(0,wind-windLimit)*3)-Math.min(50,rain*18)-(fog?25:0)))
    return [{date,start,temp,wind,rain,snow,score,rating:skiRating(score),index:i}]
  })
}
export function windows(h:Hourly,now:string,ideal:number,windLimit:number){
  const candidates=skiCandidates(h,now,ideal,windLimit)
  const best=new Map<string,typeof candidates[number]>()
  for(const c of candidates)if(c.score>(best.get(c.date)?.score??-Infinity))best.set(c.date,c)
  return [...best.values()].sort((a,b)=>b.score-a.score)
}

export async function hours(r:Resort,signal:AbortSignal):Promise<{hourly:Hourly;timezone:string}>{
  const params=new URLSearchParams({
    latitude:String(r.lat),longitude:String(r.lon),timezone:'auto',forecast_days:'7',
    hourly:'temperature_2m,wind_speed_10m,rain,showers,snowfall,weather_code,is_day',
    temperature_unit:'fahrenheit',wind_speed_unit:'mph'
  })
  const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,{
    signal:AbortSignal.any([signal,AbortSignal.timeout(16000)])
  })
  if(!response.ok)throw Error('Weather service unavailable')
  const {hourly,timezone}=await response.json()
  if(!hourly?.time?.length||!hourly.is_day||!timezone)throw Error('Missing hourly readings')
  return {hourly,timezone}
}
