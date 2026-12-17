import {useQuery} from '@tanstack/react-query'
import {useState,useEffect} from 'react'
import type {Resort} from './resorts'
import {hours,outlook,windows} from './forecastTools'
import {loadPrefs} from './Planner'

const day=(date:string)=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})
function localNow(timeZone:string){
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone,dateStyle:'short',timeStyle:'short'}).format(new Date())
  return parts.replace(' ','T')
}
export function SkiOutlook({r,closed}:{r:Resort;closed:boolean}){
  const [,tick]=useState(0)
  useEffect(()=>{const id=setInterval(()=>tick(n=>n+1),60000);return()=>clearInterval(id)},[])
  const prefs=loadPrefs()
  const hourly=useQuery({queryKey:['ski-hours',r.name],queryFn:({signal})=>hours(r,signal),staleTime:900000,refetchInterval:900000,retry:1})
  const season=useQuery({queryKey:['season',r.name],queryFn:({signal})=>outlook(r,signal),staleTime:3600000,retry:1})
  const data=hourly.data
  const ranked=data&&!hourly.isError?windows(data.hourly,localNow(data.timezone),prefs.ideal,prefs.windLimit):[]
  const best=ranked[0]
  const time=(n:number)=>n+':00–'+(n+3)+':00'
  return <section className="ski-outlook">
    <div className="tag">Best day & time to ski · Next 7 days</div>
    {closed&&<p className="warning">The latest report lists zero open trails. Check reopening before planning a visit.</p>}
    {hourly.isPending?<p>Checking hourly conditions…</p>:hourly.isError?
      <button onClick={()=>hourly.refetch()}>Hourly forecast unavailable · Retry</button>:
      !best||best.score<45?<p>No favorable three-hour window in the available forecast.</p>:
      <><h3>{day(best.date)} · {time(best.start)}</h3>
        <p>{best.temp}°F average · Wind up to {best.wind} mph · {best.snow.toFixed(1)}″ snow · {(best.rain/25.4).toFixed(2)}″ rain</p>
        <div className="alternates">{ranked.slice(1,4).filter(v=>v.score>=45).map(v=>
          <span key={v.date}>{day(v.date)} · {time(v.start)} · {v.temp}°F</span>)}</div></>}
    <small>Weather only · Resort local time · Verify lift hours and terrain before going.</small>
    <details><summary>How the window is chosen</summary>
      <p>Compares upcoming three-hour daylight windows from 09:00 to 16:00. Favors snow, temperatures near {prefs.ideal}°F and winds under {prefs.windLimit} mph. Penalizes rain and fog and skips missing readings, freezing rain and thunderstorms. Ties favor earlier starts.</p>
    </details>
    <h3>Seven-week regional outlook</h3>
    <small>Seasonal ensemble · Typical daily low and high · Weekly precipitation includes rain and melted snow.</small>
    {season.isPending?<p>Loading seven weeks…</p>:season.isError?
      <button onClick={()=>season.refetch()}>Seasonal outlook unavailable · Retry</button>:
      <div className="week-grid">{season.data?.map((w,i)=>
        <div key={w.start}><small>Week {i+1}</small><strong>{w.start.slice(5)} – {w.end.slice(5)}</strong>
        {w.low&&w.high&&w.wet?<><b>{Math.round(w.low.median)}–{Math.round(w.high.median)}°F</b>
          <span>{w.wet.median.toFixed(1)}″ precip.</span>
          <small>{w.wet.low.toFixed(1)}–{w.wet.high.toFixed(1)}″ range</small></>:<small>Insufficient data</small>}</div>)}</div>}
    <small>Regional trends only. Values are medians with the 10th–90th percentile precipitation range. <a href="https://open-meteo.com/en/docs/seasonal-forecast-api">Open-Meteo ↗</a></small>
  </section>
}
