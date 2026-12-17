import {lazy, Suspense, useEffect, useRef, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {ArrowUpRight, CalendarDays, ChevronRight, Clock, ExternalLink, Route, SlidersHorizontal} from 'lucide-react'
import {useResorts} from './ActiveResorts'
import {pilots} from './trails'
import {Scenery, Credits} from './Scenery'
import {useTripReports} from './useReports'
import {directions, driveTimes, duration, type Drives, type Origin} from './drives'
import {TravelOrigin} from './TravelOrigin'
import {inches} from './storms'
import {planMountain, weekendForecasts, byWeekendScore, type MountainPlan, type WeekendDay, type TripOption} from './weekend'
import type {WeekendProps} from './Planner'
import './weekend.css'

const DriveMap=lazy(()=>import('./DriveMap'))
const dateLabel=(time:number,zone:string)=>new Date(time).toLocaleDateString('en-US',{
  weekday:'short',month:'short',day:'numeric',timeZone:zone,
})
const clock=(time:number,zone:string,abbreviate=false)=>new Date(time).toLocaleTimeString('en-US',{
  hour:'numeric',minute:'2-digit',timeZone:zone,timeZoneName:abbreviate ? undefined : 'short',
})
function skiHours(p:TripOption) {
  return clock(p.start,p.zone,true)+' – '+clock(p.start+3*3600000,p.zone)
}
function depth(base:MountainPlan['base']) {
  return base ? (base[0]===base[1] ? base[0] : base.join('–'))+'″' : '—'
}
function terrain(trails:MountainPlan['trails']) {
  return trails ? trails.open+' / '+trails.total : '—'
}

function TripSchedule({plan,origin,buffer}:{plan:MountainPlan;origin:Origin;buffer:number}) {
  const [showMap,toggle]=useState(false)
  const {drive,pick,resort}=plan
  if (!drive || !pick || pick.leave===undefined || pick.arrive===undefined) return null
  return <section className="trip-schedule" aria-label="Driving plan">
    <div className="trip-stops">
      <div><small>Leave · {dateLabel(pick.leave,origin.zone)}</small>
        <b>{clock(pick.leave,origin.zone)}</b></div>
      <div><small>One way · {drive.miles} mi</small><b>{duration(drive.minutes)}</b></div>
      <div><small>Arrive · {buffer} min to gear up</small><b>{clock(pick.arrive,pick.zone)}</b></div>
      <div><small>Start skiing · {dateLabel(pick.start,pick.zone)}</small><b>{clock(pick.start,pick.zone)}</b></div>
    </div>
    <div className="trip-inline">
      <button className="location" aria-expanded={showMap} onClick={()=>toggle(!showMap)}>
        <Route/>{showMap?'Hide route':'Show route'}</button>
      <a className="location" href={directions(origin,resort)} target="_blank" rel="noreferrer">
        Google Maps directions <ExternalLink size={15}/></a>
      <small>Estimates exclude live traffic and road closures. Check the resort entrance before leaving.</small>
    </div>
    {showMap && <Suspense fallback={<p>Loading map…</p>}><DriveMap origin={origin} resort={resort}/></Suspense>}
  </section>
}

export function WeekendHero({plan,top,open,origin,buffer,pending,onWatch}:{
  onWatch?:()=>void
  plan:MountainPlan;top:boolean;open:WeekendProps['open'];origin?:Origin;buffer:number;pending:boolean
}) {
  const {resort,pick,base,trails,baseTime,trailTime}=plan
  if (!pick) return null
  const {slot,zone}=pick
  return <div className="trip-highlight">
    <section className="weekend-hero">
      <Scenery key={resort.name} r={resort}/>
      <div className="trip-lead">
        <div className="tag">{pending?'Checking reports':top?'Top weekend pick':'Selected trip'} · {resort.region}</div>
        <h1>{resort.name}</h1>
        <div className="trip-window"><CalendarDays size={18}/>{dateLabel(pick.start,zone)}
          <span>{skiHours(pick)}</span></div>
        <p>{slot.temp}°F average · Wind up to {slot.wind} mph · {slot.rain>0 ? (slot.rain/25.4).toFixed(2)+'″ rain' : 'No rain forecast'}</p>
      </div>
      <div className="trip-score" aria-label={'Trip Worthiness '+pick.score+' out of 100'}>
        <b>{pick.score}<small>/100</small></b><span>Trip Worthiness</span></div>
      <dl className="trip-values">
        <div><dt>Snow before skiing</dt><dd>{inches(pick.snow)}</dd><small>24h model</small></div>
        <div><dt>Base depth</dt><dd>{depth(base)}</dd><small>{baseTime ? 'Reported '+dateLabel(baseTime,zone) : 'Unconfirmed'}</small></div>
        <div><dt>Trails open</dt><dd>{terrain(trails)}</dd><small>{trailTime ? 'Reported '+dateLabel(trailTime,zone) : 'Unconfirmed'}</small></div>
      </dl>
      <div className="trip-actions">
        {onWatch && <button className="location" onClick={onWatch}>Watch this trip</button>}
        <button className="primary" onClick={()=>open(resort)}>Explore mountain <ArrowUpRight/></button>
        {pilots[resort.name] ? <a href={pilots[resort.name].report} target="_blank" rel="noreferrer">Check resort operations ↗</a> : <small>Confirm opening hours and parking with the resort.</small>}
      </div>
    </section>
    <div className="trip-fineprint"><span>Weather and terrain can change. Confirm lift hours and openings before your trip.</span><Credits r={resort}/></div>
    {origin && <TripSchedule key={resort.name} {...{plan,origin,buffer}}/>}
  </div>
}

const sortColumns = [
  ['resort','Resort','asc'],
  ['window','Ski window','asc'],
  ['snow','Snow · 24h','desc'],
  ['base','Base','desc'],
  ['trails','Trails open','desc'],
  ['drive','Drive','asc'],
  ['score','Score','desc'],
] as const
type SortKey = typeof sortColumns[number][0]
const sortDefaults = Object.fromEntries(sortColumns.map(([k,,d])=>[k,d])) as Record<SortKey,'asc'|'desc'>

function sortValue(row:MountainPlan, key:SortKey):number|string|null {
  switch (key) {
    case 'resort': return row.resort.name.toLowerCase()
    case 'window': return row.pick?.start ?? null
    case 'snow': return row.pick?.snow ?? null
    case 'base': return row.base ? row.base[0] : null
    case 'trails': return row.trails?.total ? row.trails.open/row.trails.total : null
    case 'drive': return row.drive?.minutes ?? null
    case 'score': return row.pick?.score ?? null
  }
}

function Rankings({rows,selected,pick,driving}:{
  rows:MountainPlan[];selected?:string;pick:(name:string)=>void;driving:boolean
}) {
  const [sort,setSort]=useState<{key:SortKey;dir:'asc'|'desc'}>({key:'score',dir:'desc'})
  // Clicking the active column flips direction; a new column starts at the
  // direction that puts the most useful trips first.
  function choose(key:SortKey){
    setSort(s=>s.key===key ? {key,dir:s.dir==='asc'?'desc':'asc'} : {key,dir:sortDefaults[key]})
  }
  // Rows with no value for the chosen column always sink to the bottom.
  const sorted=[...rows].sort((a,b)=>{
    const av=sortValue(a,sort.key), bv=sortValue(b,sort.key)
    if (av===null && bv===null) return byWeekendScore(a,b)
    if (av===null) return 1
    if (bv===null) return -1
    const cmp=typeof av==='string' ? av.localeCompare(bv as string) : av-(bv as number)
    return sort.dir==='asc' ? cmp : -cmp
  })
  const arrow=(key:SortKey)=>sort.key!==key ? '' : sort.dir==='asc' ? ' ▲' : ' ▼'
  return <section className="trip-list" aria-label="Weekend comparison">
    <div className="trip-sort">
      <label>Sort by
        <select value={sort.key} onChange={e=>setSort({key:e.target.value as SortKey,dir:sortDefaults[e.target.value as SortKey]})}>
          {sortColumns.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <button className="location" onClick={()=>setSort(s=>({...s,dir:s.dir==='asc'?'desc':'asc'}))}>
        {sort.dir==='asc' ? 'Ascending ▲' : 'Descending ▼'}</button>
    </div>
    <div className="trip-row trip-head">
      {sortColumns.map(([key,label])=>
        <button key={key} type="button" className="trip-sort-col" aria-pressed={sort.key===key}
          aria-sort={sort.key===key ? (sort.dir==='asc'?'ascending':'descending') : 'none'}
          onClick={()=>choose(key)}>{label}{arrow(key)}</button>)}
    </div>
    {sorted.map(({resort:r,pick:option,base,trails,drive,reason})=>
      <button key={r.name} className="trip-row" disabled={!option} aria-pressed={r.name===selected} onClick={()=>pick(r.name)}>
        <span className="trip-name">{r.name}</span>
        <span className="trip-date">{option ? <>{dateLabel(option.start,option.zone)}<small>{skiHours(option)}</small></> : reason}</span>
        <span><small>Snow · 24h </small>{inches(option?.snow ?? null)}</span>
        <span><small>Base </small>{depth(base)}</span>
        <span><small>Open </small>{terrain(trails)}</span>
        <span><small>Drive </small>{drive?duration(drive.minutes):'—'}</span>
        <span className="trip-points" data-rating={option && (option.score>=75?'Best':option.score>=45?'Moderate':'Poor')}>
          <small>Score </small>{option?.score ?? '—'}{option && <ChevronRight/>}</span>
      </button>)}
    <small>{driving?'Trips over your one-way limit are unranked.':'Add a starting point for drive times and departure planning.'}
      {' '}Snow is the modeled 24 hours before the window. Base and open trails use the latest dated reports.</small>
  </section>
}

export default function WeekendPlanner({watch,point,nearby,open,saved,prefs,preferenceFields,onlySaved,limit}:WeekendProps) {
  const resorts=useResorts()
  const destinations=resorts.map(r=>[r.name,r.lat,r.lon])
  const [day,chooseDay]=useState<WeekendDay>('Both days')
  const [maxMinutes,setMax]=useState(300)
  const [buffer,setBuffer]=useState(30)
  const [start,chooseStart]=useState<Origin>()
  const [selected,select]=useState<string>()
  const [now,tick]=useState(()=>Date.now())
  const hero=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const refresh=()=>tick(Date.now())
    const timer=setInterval(refresh,30000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  useEffect(()=>{if (start?.device && !point) chooseStart(undefined)},[start,point])
  const origin=start?.device && !point ? undefined : start
  const {reports,pending}=useTripReports(now)
  const weather=useQuery({
    queryKey:['weekend-hours',destinations],queryFn:({signal})=>weekendForecasts(resorts,signal),
    staleTime:900000,refetchInterval:900000,retry:1,
  })
  const drives=useQuery({
    queryKey:['drive-times',origin?.latitude,origin?.longitude,destinations],enabled:!!origin,
    queryFn:({signal}):Promise<Drives>=>driveTimes(origin!,resorts,signal),
    staleTime:Infinity,gcTime:0,retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false,
  })
  const settings={day,maxMinutes,buffer,prefs}
  const rows=resorts.filter(r=>!onlySaved || saved.includes(r.name)).map(r=>
    planMountain(r,weather.isError ? undefined : weather.data?.[r.name],reports[r.name] ?? {},settings,now,
      origin ? drives.data?.[r.name] ?? null : undefined)
  ).sort(byWeekendScore)
  const plan=rows.find(row=>row.pick && row.resort.name===selected) ?? rows.find(row=>row.pick)
  const loading=weather.isPending || (origin && drives.isPending)
  const routeFailure=origin && drives.isError
  const change=(next?:Origin)=>{select(undefined);chooseStart(next)}
  function showChoice(name:string) {
    select(name)
    hero.current?.scrollIntoView({block:'start'})
  }
  return <section className="weekend" aria-label="Weekend trip planner">
    <div className="trip-heading">
      <h2>Where should I ski?</h2>
      <div className="trip-inline">
        <select aria-label="Weekend day" value={day} onChange={e=>{chooseDay(e.target.value as WeekendDay);select(undefined)}}>
          <option>Both days</option><option>Saturday</option><option>Sunday</option>
        </select>
        <button className="location" aria-pressed={onlySaved} onClick={()=>{limit(!onlySaved);select(undefined)}}>My Mountains only</button>
      </div>
    </div>
    <TravelOrigin {...{origin,nearby,point}} choose={change}/>
    <details className="trip-options">
      <summary>
        <SlidersHorizontal size={18}/>
        <span className="trip-options-label">Trip preferences</span>
        <span className="trip-options-summary">{prefs.target}″ goal · {prefs.ideal}°F · {prefs.windLimit} mph · {duration(maxMinutes)} drive · {buffer} min early</span>
        <ChevronRight className="trip-options-caret" size={18}/>
      </summary>
      <div className="settings grid grid-cols-2 md:grid-cols-5 gap-3" onChange={()=>select(undefined)}>
        {preferenceFields}
        <label>Max one-way drive<select value={maxMinutes} onChange={e=>setMax(+e.target.value)}>
          {[60,90,120,180,240,300,360,480,600,720].map(n=><option value={n} key={n}>{duration(n)}</option>)}</select></label>
        <label>Arrival buffer<select value={buffer} onChange={e=>setBuffer(+e.target.value)}>
          {[0,15,30,45,60,90,120].map(n=><option value={n} key={n}>{n} min</option>)}</select></label>
      </div>
    </details>
    <div ref={hero} className="trip-anchor">
      {loading ? <p className="trip-empty" role="status">{origin && drives.isPending?'Comparing driving routes…':'Finding weekend ski windows…'}</p>
      : weather.isError ? <p className="trip-empty" role="status">Hourly forecasts unavailable. <button onClick={()=>weather.refetch()}>Retry forecast</button></p>
      : routeFailure ? <p className="trip-empty" role="status">Drive times unavailable. <button onClick={()=>drives.refetch()}>Retry routes</button> or clear the origin to compare conditions.</p>
      : !rows.length ? <p className="trip-empty">Save a mountain in Discover or turn off My Mountains only.</p>
      : plan ? <WeekendHero onWatch={()=>watch({resort:plan.resort,date:plan.pick!.slot.date,origin,buffer,maxMinutes})} {...{plan,open,origin,buffer,pending}} top={plan===rows[0]}/>
      : <p className="trip-empty">No qualifying trip. Try both days{origin?', a longer drive limit or a different starting point':''}.</p>}
    </div>
    {!loading && !weather.isError && !routeFailure && !!rows.length && <>
      <div className="trip-heading"><h3>Compare weekend trips</h3>
        {plan && plan!==rows[0] && <button className="location" onClick={()=>showChoice(rows[0].resort.name)}>Return to top pick</button>}</div>
      <Rankings rows={rows} selected={plan?.resort.name} pick={showChoice} driving={!!origin}/>
    </>}
    <details className="trip-explainer">
      <summary>How Trip Worthiness works</summary>
      <p>We score remaining three-hour windows on Saturday and Sunday from 9 AM to 4 PM in each resort’s time zone. We skip poor weather scores below 45, incomplete windows, thunderstorms, freezing rain and resorts reporting zero open trails. After 1 PM on Sunday, we look at next weekend.</p>
      <p>Weather earns up to 40 points for temperature, wind, snowfall, rain and fog. Snow in the 24 hours leading up to the start earns up to 20 at your goal. The fraction of trails open earns up to 15. Base depth earns up to 10 at 24 inches, using the lower end of a range. Shorter drives earn up to 15, falling to zero at your limit.</p>
      <p>Missing factors are omitted and the remaining score is scaled to 100. Without an origin we compare all regions without travel. Routing checks resorts within 1,000 straight-line miles and skips routes over your time limit or with a departure already in the past.</p>
    </details>
    <small className="trip-source"><Clock size={13}/> <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo forecasts</a>
      {!!weather.dataUpdatedAt && ' · Checked '+new Date(weather.dataUpdatedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</small>
  </section>
}
