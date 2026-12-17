import {HOUR, stormSummary, type StormFeed} from './storms.ts'
import type {Resort} from './resorts.ts'

type Model = {
  latitude:number; longitude:number; location_id?:number
  hourly_units:Record<string,string>
  hourly:Record<string,number[]>
}
const amount = (value:number) => Number.isFinite(value) && value >= 0 ? value : null

export function parseStormModel(payload:Model[], now:number, resorts:Resort[]):StormFeed {
  const hour = Math.floor(now/HOUR)*HOUR
  const mountains:StormFeed['mountains'] = {}
  if (!Array.isArray(payload)) throw Error('Missing mountain forecasts')
  for (const [index, data] of payload.entries()) {
    const r = resorts[data?.location_id ?? index]
    const units = data?.hourly_units
    const h = data?.hourly
    if (!r || !(Math.abs(data?.latitude-r.lat)<.25) || !(Math.abs(data?.longitude-r.lon)<.25) ||
        !Array.isArray(h?.time) || units?.time !== 'unixtime' || units.snowfall !== 'cm' ||
        units.temperature_2m !== '°F' || units.wind_speed_10m !== 'mp/h' ||
        units.rain !== 'mm' || units.showers !== 'mm') continue
    const indices = new Map(h.time.map((seconds,i)=>[seconds*1000,i]))
    const rows = Array.from({length:96}, (_,offset) => {
      const i = indices.get(hour + (offset-23)*HOUR) ?? -1
      const cm = amount(h.snowfall?.[i])
      const rain = amount(h.rain?.[i]), showers = amount(h.showers?.[i])
      const temp = h.temperature_2m?.[i]
      return {snow:cm === null ? null : cm/2.54,
        rain:rain === null || showers === null ? null : (rain+showers)/25.4,
        temp:Number.isFinite(temp) ? temp : null, wind:amount(h.wind_speed_10m?.[i])}
    })
    if (rows.some(row => row.snow !== null)) mountains[r.name] = stormSummary(rows, hour)
  }
  if (!Object.keys(mountains).length) throw Error('No matching forecasts')
  return {checked:now, hour, mountains}
}

export async function requestStorms(resorts:Resort[],signal?:AbortSignal) {
  const params = new URLSearchParams({
    latitude: resorts.map(r=>r.lat).join(','), longitude: resorts.map(r=>r.lon).join(','),
    hourly:'snowfall,rain,showers,temperature_2m,wind_speed_10m',
    timeformat:'unixtime', temperature_unit:'fahrenheit', wind_speed_unit:'mph',
    past_hours:'23', forecast_hours:'73',
  })
  const res = await fetch('https://api.open-meteo.com/v1/forecast?'+params,
    {signal:AbortSignal.any([...(signal?[signal]:[]),AbortSignal.timeout(18000)])})
  if (!res.ok) throw Error('Storm forecast HTTP '+res.status)
  const data=await res.json()
  return parseStormModel(Array.isArray(data)?data:[data],Date.now(),resorts)
}
