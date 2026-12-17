import type { Resort } from './resorts'

interface Reading {
  current: { temperature_2m: number; wind_speed_10m: number; time: string; snowfall?:number; rain?:number; showers?:number; weather_code?:number; cloud_cover?:number; is_day?:number }
  daily: {
    time:string[]; snowfall_sum:number[]; sunrise?:string[]; sunset?:string[]
    temperature_2m_max?:number[]; temperature_2m_min?:number[]; wind_speed_10m_max?:number[]
    weather_code?:number[]
  }
}

// The API supplies calendar dates in the resort's timezone. Format them without
// converting midnight to the visitor's timezone, which can change the weekday.
const weekday = new Intl.DateTimeFormat('en-US', {weekday:'long', timeZone:'UTC'})
const monthDay = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', timeZone:'UTC'})
const rounded = (value?:number) => value != null && Number.isFinite(value) ? Math.round(value) : null
export type ForecastDay = ReturnType<typeof parseWeather>['days'][number]

export function parseWeather({ current, daily }: Reading) {
  if (!Number.isFinite(current?.temperature_2m) || !Number.isFinite(current?.wind_speed_10m) ||
    typeof current.time !== 'string' || !Array.isArray(daily?.time) ||
    daily.time.length !== 7 || !Array.isArray(daily.snowfall_sum) ||
    daily.snowfall_sum.length !== 7 || !daily.snowfall_sum.every(n => Number.isFinite(n) && n >= 0) ||
    !daily.time.every((d,i) => /^\d{4}-\d{2}-\d{2}$/.test(d) &&
      Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d &&
      Date.parse(d) === Date.parse(daily.time[0]) + i * 86400000) || !current.time.startsWith(daily.time[0]))
    throw Error('Incomplete or inconsistent forecast')
  return {
    scene: precipitation(current),
    sky: skyConditions(current,daily),
    temp: Math.round(current.temperature_2m), wind: Math.round(current.wind_speed_10m),
    time: current.time.replace('T', ' '),
    days: daily.time.map((date, i) => {
      const name = weekday.format(Date.parse(date))
      return {
        date, weekday: name, day: name.slice(0,3), label: monthDay.format(Date.parse(date)),
        inches: +(daily.snowfall_sum[i] / 2.54).toFixed(1),
        high: rounded(daily.temperature_2m_max?.[i]), low: rounded(daily.temperature_2m_min?.[i]),
        wind: rounded(daily.wind_speed_10m_max?.[i]), code: daily.weather_code?.[i] ?? null,
      }
    })
  }
}

export async function weather(r: Resort, signal: AbortSignal) {
  const params = new URLSearchParams({
    latitude: String(r.lat), longitude: String(r.lon), timezone: 'auto',
    current: 'temperature_2m,wind_speed_10m,snowfall,rain,showers,weather_code,cloud_cover,is_day', temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph', daily: 'snowfall_sum,sunrise,sunset,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,weather_code',
    forecast_days: '7'
  })
  const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
  if (!response.ok) throw Error('Forecast unavailable')
  return parseWeather(await response.json())
}

export type Scene = 'Snow'|'Rain'|'Mixed'|'Dry'|'Unknown'
export function precipitation(c:Partial<Reading['current']>):Scene {
  const code=c.weather_code??-1
  const snow=(c.snowfall??0)>0
  const rain=(c.rain??0)>0 || (c.showers??0)>0
  if(snow&&rain)return 'Mixed'
  if(snow)return 'Snow'
  if(rain)return 'Rain'
  if([71,73,75,77,85,86].includes(code))return 'Snow'
  if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code))return 'Rain'
  return [0,1,2,3,45,48].includes(code)||[c.snowfall,c.rain,c.showers].every(x=>x===0)?'Dry':'Unknown'
}

export type Light='Sunrise'|'Day'|'Sunset'|'Night'|'Unknown'
export interface SkyData {
  light:Light
  clouds:number
  fog:boolean
  strength:number
  local?:string
  rise?:string
  set?:string
}

// Open-Meteo provides all three timestamps in the resort's local time.
export function daylight(now:string,rise?:string,set?:string,isDay?:number):Light {
  const valid=(s?:string)=>s && s.slice(0,10)===now.slice(0,10) && /T([01]\d|2[0-3]):[0-5]\d$/.test(s)
  const fallback=isDay===1?'Day':isDay===0?'Night':'Unknown'
  if(!rise||!set||!valid(now)||!valid(rise)||!valid(set)||rise>=set)return fallback
  const minutes=(s:string)=>Number(s.slice(11,13))*60+Number(s.slice(14,16))
  const t=minutes(now)
  if(Math.abs(t-minutes(rise))<=35)return 'Sunrise'
  if(Math.abs(t-minutes(set))<=35)return 'Sunset'
  return now>rise&&now<set?'Day':'Night'
}

function skyConditions(c:Reading['current'],daily:Reading['daily']):SkyData {
  const rise=daily.sunrise?.[0],set=daily.sunset?.[0]
  const code=c.weather_code??-1
  const amount=Math.max(c.snowfall??0,(c.rain??0)+(c.showers??0))
  const heavy=amount>=.5||[55,65,67,75,82,86].includes(code)
  const moderate=amount>=.15||[53,63,73,81].includes(code)
  return {
    light:daylight(c.time,rise,set,c.is_day),
    clouds:Math.max(0,Math.min(100,c.cloud_cover??0)),
    fog:code===45||code===48,
    strength:heavy?1.95:moderate?1:.46,
    local:c.time.slice(11,16),rise:rise?.slice(11,16),set:set?.slice(11,16)
  }
}
