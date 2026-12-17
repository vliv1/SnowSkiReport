import {useQuery} from '@tanstack/react-query'
import {useState,useEffect} from 'react'
import type {Resort} from './resorts'
import {hours, windows, skiThresholds, windowTime, type SkiWindow} from './forecastTools'
import {DailyForecast} from './DailyForecast'
import type {ForecastDay} from './weather'
import {loadPrefs} from './Planner'

const day=(date:string)=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
function localNow(timeZone:string){
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone,dateStyle:'short',timeStyle:'short'}).format(new Date())
  return parts.replace(' ','T')
}

function DayPicks({picks}: {picks: SkiWindow[]}) {
  if (!picks.length) return <p>No upcoming three-hour windows to rate.</p>
  const chronological = [...picks].sort((a,b) => a.date.localeCompare(b.date))
  return <div className="day-picks">
    {(['Best', 'Moderate'] as const).map(rating => {
      const dates = chronological.filter(pick => pick.rating === rating)
      return <div key={rating} data-rating={rating}>
        <span>{rating} days</span>
        <p>{dates.length ? dates.map(pick => day(pick.date)).join(' · ') : 'None this week'}</p>
      </div>
    })}
  </div>
}

function WindowComparison({picks}: {picks: SkiWindow[]}) {
  return <details>
    <summary>Compare three-hour forecasts</summary>
    <ul className="window-comparison">
      {picks.map(w => <li key={w.date} data-rating={w.rating}>
        <span>{day(w.date)} · {windowTime(w.start)} · {w.rating} ({w.score}/100)</span>
        <p>{w.temp}°F average · Wind up to {w.wind} mph · {w.snow.toFixed(1)}″ snow · {(w.rain/25.4).toFixed(2)}″ rain</p>
      </li>)}
    </ul>
  </details>
}

export function SkiOutlook({r,closed,days,loading,cached}:{r:Resort;closed:boolean;days?:ForecastDay[];loading:boolean;cached:boolean}){
  const [,tick]=useState(0)
  useEffect(()=>{const id=setInterval(()=>tick(n=>n+1),60000);return()=>clearInterval(id)},[])
  const prefs=loadPrefs()
  const hourly=useQuery({queryKey:['ski-hours',r.name],queryFn:({signal})=>hours(r,signal),staleTime:900000,refetchInterval:900000,retry:1})
  const data=hourly.data
  const picks=data&&!hourly.isError?windows(data.hourly,localNow(data.timezone),prefs.ideal,prefs.windLimit):undefined
  return <section className="ski-outlook">
    <div className="tag">Best days & times to ski · Next 7 days</div>
    {closed&&<p className="warning">The latest report lists zero open trails. Check reopening before planning a visit.</p>}
    {hourly.isPending?<p>Checking hourly conditions…</p>:hourly.isError?
      <button onClick={()=>hourly.refetch()}>Hourly forecast unavailable · Retry</button>:
      picks && <DayPicks picks={picks}/>}
    <small>Weather only · Resort local time · Verify lift hours and terrain before going.</small>
    <details><summary>How days are rated</summary>
      <p>Each day gets the score of its strongest remaining three-hour daylight window between 09:00 and 16:00.
        Best starts at {skiThresholds.best}/100, Moderate at {skiThresholds.moderate}/100. Lower scores are Poor.</p>
      <p>Scores favor snow, temperatures near {prefs.ideal}°F and winds under {prefs.windLimit} mph.
        Rain and fog lower the score. Ties favor earlier starts. “No window” means no eligible time remains
        after skipping past hours, missing readings, freezing rain and thunderstorms.</p>
    </details>
    <h3>Seven-day forecast</h3>
    {days ? <DailyForecast days={days} picks={picks} cached={cached}/> :
      <p>{loading?'Checking daily conditions…':'Daily forecast unavailable. Retry below.'}</p>}
    {!!picks?.length && <WindowComparison picks={picks}/>}
  </section>
}
