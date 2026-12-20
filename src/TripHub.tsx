import {TripDateInput} from './TripDateInput'
import {useEffect,useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {BellRing} from 'lucide-react'
import {WeekendHero} from './WeekendPlanner'
import {planMountain,weekendForecasts} from './weekend'
import {driveTimes} from './drives'
import {TravelOrigin} from './TravelOrigin'
import {useResorts} from './ActiveResorts'
import {useTripReports} from './useReports'
import {surface} from './surface'
import GroupTrips from './GroupTrips'
import {daytime,today,dateText,readLocal,storeLocal,type HubProps,type Watch} from './tripTools'
import './trip.css'

const listKey='slope.watches'
const id=(w:Watch)=>(w.resort.id??w.resort.name)+'/'+w.date
const historyKey=(w:Watch)=>'slope.trend.'+id(w)
type Sample={at:number;score:number;snow:number|null}
function Trend({trip,score,snow,at}:{trip:Watch;score:number;snow:number|null;at:number}){
  const key=historyKey(trip)
  const [samples,set]=useState(()=>readLocal<Sample[]>(key,[]))
  useEffect(()=>{
    const old=readLocal<Sample[]>(key,[])
    const last=old.at(-1)
    if(last&&last.at>=at)return
    const list=[...old.slice(-47),{at,score,snow}]
    set(list)
    storeLocal(key,list)
  },[key,at,score,snow])
  const prev=samples.at(-2)
  const change=(n:number)=>n>0?'+'+n:String(n)
  return <section className="hub-panel">
    <div className="tag">Trip Worthiness · last {samples.length} checks</div>
    <h3>{prev?change(score-prev.score)+' points since the previous check':'First check saved on this device'}</h3>
    {prev&&snow!==null&&prev.snow!==null&&<p>Snow before skiing changed by {change(Math.round((snow-prev.snow)*10)/10)}″.</p>}
    <div className="hub-trend" aria-label="Score history">
      {samples.map(s=><span key={s.at} style={{height:Math.max(2,s.score)+'%'}} title={new Date(s.at).toLocaleString()+' · '+s.score+'/100'}/>)}
    </div>
    <p>Latest forecast check at {new Date(at).toLocaleString()}. Route, preferences and current resort reports also affect your score.</p>
  </section>
}

function Detail({trip,point,nearby,prefs,open}:HubProps&{trip:Watch}){
  const {resort:r,date,buffer,maxMinutes}=trip
  const [now,tick]=useState(Date.now)
  const [start,choose]=useState(trip.origin)
  const origin=start?.device&&!point?undefined:start
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),30000)
    return ()=>clearInterval(timer)
  },[])
  const days=Math.round((Date.parse(date)-Date.parse(today()))/86400000)
  const active=days>=0&&days<=7
  const {reports,pending}=useTripReports(now)
  const weather=useQuery({
    queryKey:['weekend-hours',[[r.name,r.lat,r.lon]]],enabled:active,
    queryFn:({signal})=>weekendForecasts([r],signal),retry:1,staleTime:900000,refetchInterval:900000
  })
  const drives=useQuery({
    queryKey:['watch-drive',origin?.latitude,origin?.longitude,r.lat,r.lon,r.name],enabled:active&&!!origin,
    queryFn:({signal})=>driveTimes(origin!,[r],signal),gcTime:0,staleTime:Infinity,retry:false,refetchOnWindowFocus:false
  })
  const forecast=weather.isError?undefined:weather.data?.[r.name]
  const plan=planMountain(r,forecast,reports[r.name]??{},{date,day:'Both days',prefs,maxMinutes,buffer},now,
    origin?drives.data?.[r.name]??null:undefined)
  const outlook=forecast&&daytime(forecast.hourly,date)
  const pick=plan.pick
  const estimate=forecast&&pick?surface(forecast.times.flatMap((at,i)=>{
    const {snowfall,temperature_2m,wind_speed_10m}=forecast.hourly
    const snow=snowfall[i],temp=temperature_2m[i],wind=wind_speed_10m[i]
    return [snow,temp,wind].every(Number.isFinite)&&snow>=0?[{at,snow:snow/2.54,temp,wind}]:[]
  }),pick.start):undefined
  const minutes=pick?Math.ceil((pick.start-now)/60000):0
  return <>
    <div className="hub-line">
      <div><div className="tag">{dateText(date)} · {days<0?'Past trip':!days?'Today':days===1?'Tomorrow':days+' days away'}</div>
        <h2>{r.name}</h2></div>
      {active&&<button className="location" disabled={weather.isFetching} onClick={()=>weather.refetch()}>{weather.isFetching?'Checking…':'Refresh forecast'}</button>}
    </div>
    {!active?<p>{days<0?'This date has passed.':'Forecast tracking begins seven days before the trip.'}</p>:<>
      <TravelOrigin {...{origin,choose,point,nearby}}/>
      {origin&&<p>Drive limit {maxMinutes} min · Arrival buffer {buffer} min. Your starting point stays out of saved trips.</p>}
      {weather.isPending||(origin&&drives.isPending)?<p>Checking your ski window…</p>:!pick?
        <div className="hub-panel"><h3>{plan.reason}</h3>
          {outlook?<p>Daylight forecast · {outlook.hours} hours · {outlook.low}–{outlook.high}°F · Wind up to {outlook.wind} mph · {outlook.snow}″ snow</p>:
            plan.reason!=='Forecast unavailable'&&<p>Daylight forecast unavailable.</p>}
          {plan.trails&&<p>Currently open · {plan.trails.open} of {plan.trails.total} trails. Future operations are unconfirmed.</p>}
          <p>{drives.isError?'Routing is unavailable. Clear your starting point to see weather only.':'Current conditions and opening reports can change. Check back before you go.'}</p>
          <button className="location" onClick={()=>open(r)}>Explore mountain</button></div>:<>
        <WeekendHero {...{plan,open,origin,buffer,pending}} top={false}/>
        <div className="hub-grid">
          <section className="hub-panel">
            <div className="tag">Ski window in {Math.floor(minutes/60)}h {minutes%60}m</div>
            <h3>Estimated surface · {estimate?.label}</h3><p>{estimate?.detail}</p>
            <p>Based on modeled weather. Check the resort’s snow report for observed conditions.</p>
          </section>
          {!pending&&!weather.isFetching&&<Trend trip={trip} score={pick.score} snow={pick.snow} at={weather.dataUpdatedAt}/>}
        </div>
      </>}
    </>}
  </>
}

function Watches(props:HubProps){
  const resorts=useResorts()
  const [mountain,pick]=useState(resorts[0].name)
  const [date,change]=useState(today(1))
  const [list,set]=useState<Watch[]>(()=>{
    const saved=readLocal<Watch[]>(listKey,[])
    const first=props.initial
    return first?[first,...saved.filter(w=>id(w)!==id(first))]:saved
  })
  const [failed,warn]=useState(false)
  useEffect(()=>{
    warn(!storeLocal(listKey,list.map(({resort,date,buffer,maxMinutes})=>({resort,date,buffer,maxMinutes}))))
  },[list])
  const selected=list[0]
  function select(trip:Watch){set([trip,...list.filter(w=>id(w)!==id(trip))])}
  return <>
    <section className="hub-panel">
      <h2>Trip Watch</h2>
      <p>Saved on this device. The selected trip checks the forecast every 15 minutes while this view is open.</p>
      <form className="hub-line watch-fields" onSubmit={e=>{
        e.preventDefault()
        select({resort:resorts.find(r=>r.name===mountain)!,date,buffer:30,maxMinutes:300})
      }}>
        <label>Mountain<select value={mountain} onChange={e=>pick(e.target.value)}>{resorts.map(r=><option key={r.name}>{r.name}</option>)}</select></label>
        <label>Ski date<TripDateInput required min={today()} max={today(365)} value={date} onChange={e=>change(e.target.value)}/></label>
        <button className="primary"><BellRing/> Watch trip</button>
      </form>
      {failed&&<p role="alert">Storage unavailable. Watches will only last until you leave this view.</p>}
      {list.length>0?<div className="hub-options">{list.map(w=><button key={id(w)} aria-pressed={w===selected} onClick={()=>select(w)}>{w.resort.name} · {dateText(w.date)}</button>)}</div>
        :<p>No trips watched yet. Pick a mountain and ski date above, or tap “Watch this trip” on a weekend pick or group-trip match.</p>}
    </section>
    {selected&&<>
      <Detail key={id(selected)} {...props} trip={selected}/>
      <button className="location" onClick={()=>{storeLocal(historyKey(selected),[]);set(list.slice(1))}}>Stop watching {selected.resort.name}</button>
    </>}
  </>
}
export default function TripHub(props:HubProps){
  return <section className="trip-hub weekend">{props.mode==='group'?<GroupTrips {...props}/>:<Watches {...props}/>}</section>
}
