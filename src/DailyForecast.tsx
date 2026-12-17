import {Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun, Wind} from 'lucide-react'
import {windowTime, type SkiWindow} from './forecastTools'
import type {ForecastDay} from './weather'

function condition(code: number | null) {
  if (code === null) return null
  if (code >= 95) return {Icon: CloudLightning, text:'Storms'}
  if ([71,73,75,77,85,86].includes(code)) return {Icon: CloudSnow, text:'Snow'}
  if ([56,57,66,67].includes(code)) return {Icon: CloudRain, text:'Freezing rain'}
  if (code >= 51) return {Icon: CloudRain, text:'Rain'}
  if (code >= 45) return {Icon: CloudFog, text:'Fog'}
  if (code === 3) return {Icon: Cloud, text:'Overcast'}
  return code === 0 ? {Icon: Sun, text:'Clear'} : {Icon: CloudSun, text:'Some sun'}
}

export function DailyForecast({days, picks, cached}: {
  days: ForecastDay[]
  picks?: SkiWindow[]
  cached: boolean
}) {
  return <>
    <small>{cached && 'Cached · Refresh failed · '}Resort local dates · High / low in °F · Peak wind</small>
    <ol className="forecast-days">
      {days.map(d => {
        const sky = condition(d.code)
        const pick = picks?.find(w => w.date === d.date)
        return <li key={d.date} data-rating={pick?.rating}>
          <time dateTime={d.date}>{d.weekday}<small>{d.label}</small></time>
          <div className="forecast-sky">{sky && <><sky.Icon size={23} aria-hidden="true"/>{sky.text}</>}</div>
          <div className="daily-snow">{d.inches}″ <small>snow</small></div>
          <div className="daily-temps">{d.high ?? '–'}° <small>/ {d.low ?? '–'}°</small></div>
          <small className="daily-wind"><Wind size={14} aria-hidden="true"/>{d.wind ?? '–'} mph</small>
          {picks && <div className="ski-rating">
            <span>{pick?.rating ?? 'No window'}</span>
            {pick && pick.rating !== 'Poor' && <span>{windowTime(pick.start)}</span>}
          </div>}
        </li>
      })}
    </ol>
    <small>Modeled daily snowfall · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo ↗</a></small>
  </>
}
