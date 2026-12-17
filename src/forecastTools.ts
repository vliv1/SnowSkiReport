import type { Resort } from './resorts'
type Daily = {time:string[]} & Record<string,unknown>
const avg=(a:number[])=>a.reduce((n,v)=>n+v,0)/a.length
const datePattern=/^\d{4}-\d{2}-\d{2}$/

export function weeks(d:Daily){
  if(!Array.isArray(d?.time)||d.time.length!==49||d.time.some((day,i)=>
    !datePattern.test(day)||Date.parse(day)!==Date.parse(d.time[0])+86400000*i))throw Error('Incomplete dates')
  function metric(key:string,start:number,precip=false){
    const values=Object.entries(d).flatMap(([name,series])=>{
      if(!new RegExp('^'+key+'(_member[0-9]+)?$').test(name)||!Array.isArray(series))return []
      const week=series.slice(start,start+7)
      if(week.length!==7||!week.every(Number.isFinite))return []
      return [precip?avg(week)*7/25.4:avg(week)*1.8+32]
    }).sort((a,b)=>a-b)
    if(values.length<26)return null
    const quantile=(q:number)=>values[Math.floor((values.length-1)*q)]
    return {median:quantile(.5),low:quantile(.1),high:quantile(.9)}
  }
  return Array.from({length:7},(_,i)=>{
    const n=i*7
    return {start:d.time[n],end:d.time[n+6],high:metric('temperature_2m_max',n),
      low:metric('temperature_2m_min',n),wet:metric('precipitation_sum',n,true)}
  })
}

interface Hourly {
  time:string[];temperature_2m:number[];wind_speed_10m:number[];snowfall:number[];
  rain:number[];showers:number[];weather_code:number[];is_day:number[]
}
export function windows(h:Hourly,now:string,ideal:number,windLimit:number){
  if(!Array.isArray(h?.time))throw Error('Missing hours')
  const candidates=h.time.flatMap((time,i)=>{
    const start=Number(time.slice(11,13))
    if(time<now||start<9||start>13||!time.endsWith(':00'))return []
    const date=time.slice(0,10)
    const span=[i,i+1,i+2]
    if(span.some((j,k)=>h.time[j]!==date+'T'+String(start+k).padStart(2,'0')+':00'||
      h.is_day[j]!==1||[h.temperature_2m,h.wind_speed_10m,h.weather_code]
        .some(a=>!Number.isFinite(a?.[j]))||h.weather_code[j]>=95||[56,57,66,67].includes(h.weather_code[j])))return []
    // Hourly precipitation is reported at the end of its accumulation period.
    const ends=span.map(j=>j+1)
    if(ends.some((j,k)=>h.time[j]!==date+'T'+(start+k+1)+':00'||
      [h.rain,h.showers,h.snowfall].some(a=>!Number.isFinite(a?.[j]))))return []
    const temp=Math.round(avg(span.map(j=>h.temperature_2m[j])))
    const wind=Math.round(Math.max(...span.map(j=>h.wind_speed_10m[j])))
    const rain=ends.reduce((s,j)=>s+h.rain[j]+h.showers[j],0)
    const snow=ends.reduce((s,j)=>s+h.snowfall[j],0)/2.54
    const fog=span.some(j=>[45,48].includes(h.weather_code[j]))
    const score=Math.round(85+Math.min(15,snow*8)-Math.min(35,Math.abs(temp-ideal)*2)
      -Math.min(40,Math.max(0,wind-windLimit)*3)-Math.min(50,rain*18)-(fog?25:0))
    return [{date,start,temp,wind,rain,snow,score}]
  })
  const best=new Map<string,typeof candidates[number]>()
  for(const c of candidates)if(c.score>(best.get(c.date)?.score??-Infinity))best.set(c.date,c)
  return [...best.values()].sort((a,b)=>b.score-a.score)
}

async function request(r:Resort,seasonal:boolean,signal:AbortSignal){
  const params=new URLSearchParams({latitude:String(r.lat),longitude:String(r.lon),timezone:'auto'})
  if(seasonal){
    params.set('daily','temperature_2m_max,temperature_2m_min,precipitation_sum')
    params.set('forecast_days','49')
  }else{
    params.set('forecast_days','7')
    params.set('hourly','temperature_2m,wind_speed_10m,rain,showers,snowfall,weather_code,is_day')
    params.set('temperature_unit','fahrenheit')
    params.set('wind_speed_unit','mph')
  }
  const base=seasonal?'https://seasonal-api.open-meteo.com/v1/seasonal':'https://api.open-meteo.com/v1/forecast'
  const response=await fetch(base+'?'+params,{signal:AbortSignal.any([signal,AbortSignal.timeout(16000)])})
  if(!response.ok)throw Error('Weather service unavailable')
  return response.json()
}
export async function outlook(r:Resort,signal:AbortSignal){
  return weeks((await request(r,true,signal)).daily)
}
export async function hours(r:Resort,signal:AbortSignal):Promise<{hourly:Hourly;timezone:string}>{
  const {hourly,timezone}=await request(r,false,signal)
  if(!hourly?.time?.length||!hourly.is_day||!timezone)throw Error('Missing hourly readings')
  return {hourly,timezone}
}
