import {ComparisonScroll} from './ComparisonScroll'
import {useResorts} from './ActiveResorts'
import {Suspense, useState, type ReactNode} from 'react'
import type {Watch} from './tripTools'
import {CalendarDays, Radar, ArrowUpRight, Users, BellRing} from 'lucide-react'
import {miles, type Resort} from './resorts'
import {legend, useForecasts, WeekendPlanner, TripHub} from './features'
import {defaults, evaluate, type Preferences} from './scoring'
import {loadPass, savePass, passOf, passLabels, type Pass} from './passes'
import {loadLevel, saveLevel, suitsLevel, dominant, levelLabels, type Level} from './ability'

const controls = [
  ['days','Forecast window',[1,3,5,7],' days'],
  ['target','Snow goal',[1,3,6,9,12,18],'″'],
  ['ideal','Ideal temperature',[10,15,20,25,30,35,40],'°F'],
  ['windLimit','Wind limit',[5,10,15,20,25,30],' mph'],
  ['radius','Preferred radius',[50,100,150,250,500,1000],' mi']
] as const

export function loadPrefs(){
  const prefs={...defaults}
  try {
    const stored=JSON.parse(localStorage.getItem('slope.preferences')??'{}')
    for(const [key,,values] of controls)
      if(values.some(n=>n===stored[key])) prefs[key]=stored[key]
  } catch { /* Storage may be disabled. */ }
  return prefs
}

type Props={point?:GeolocationCoordinates; nearby:()=>void; open:(r:Resort)=>void; saved:string[]}
export type WeekendProps = Props & {
  watch:(trip:Watch)=>void; prefs:Preferences; preferenceFields:ReactNode; onlySaved:boolean; limit:(saved:boolean)=>void
}

export function Planner({point,nearby,open,saved}:Props){
  const resorts=useResorts()
  const demo=legend.includes('Sample')
  const [view,setView]=useState<'weekend'|'radar'|'watch'|'group'>(demo?'radar':location.hash.startsWith('#trip=')?'group':'weekend')
  const weekend=view==='weekend'
  const [initial,setInitial]=useState<Watch>()
  function watch(trip:Watch){
    setInitial(trip)
    setView('watch')
    window.scrollTo({top:0})
  }
  const forecasts=useForecasts()
  const [prefs,set]=useState(loadPrefs)
  const [temporary,warn]=useState(false)
  const [sort,rank]=useState<'snow'|'match'|'trip'>('snow')
  const [onlySaved,limit]=useState(false)
  const [pass,setPass]=useState(loadPass)
  const [level,setLevel]=useState(loadLevel)
  function choosePass(p:Pass|''){setPass(p);savePass(p)}
  function chooseLevel(l:Level|''){setLevel(l);saveLevel(l)}
  const [selected,pick]=useState<string[]>([])
  function change(next:Preferences){
    set(next)
    try{localStorage.setItem('slope.preferences',JSON.stringify(next))}
    catch{warn(true)}
  }
  const rows=resorts.map((r,i)=>{
    const {data,pending}=forecasts[i]
    const distance=point?miles(r,point):undefined
    const score=data && evaluate(data,prefs,distance)
    return {r,data,pending,distance,score}
  })
  const by=sort==='trip'&&!point?'snow':sort
  const ranked=rows.filter(({r})=>(!onlySaved||saved.includes(r.name))&&(!pass||passOf(r.name)===pass)&&(!level||suitsLevel(r.name,level)))
    .sort((a,b)=>(b.score?.[by]??-1)-(a.score?.[by]??-1))
  const max=Math.max(1,...ranked.flatMap(row=>row.score?.days.map(d=>d.inches)??[]))
  const compare=rows.filter(({r})=>selected.includes(r.name))
  const preferenceFields=<>
      {controls.filter(([key])=>!weekend || (key!=='days' && key!=='radius')).map(([key,label,values,unit])=><label key={key}>{label}
        <select value={prefs[key]} onChange={e=>change({...prefs,[key]:Number(e.target.value)})}>
          {values.map(n=><option key={n} value={n}>{n}{key==='days'&&n===1?' day':unit}</option>)}
        </select>
      </label>)}
  </>
  return <section className="planner">
    {!demo && <div className="planner-views flex flex-wrap items-center gap-3 mb-5" role="group" aria-label="Trip planner view">
      <button className="location" aria-pressed={weekend} onClick={()=>setView('weekend')}><CalendarDays/>Weekend picks</button>
      <button className="location" aria-pressed={view==='watch'} onClick={()=>{setInitial(undefined);setView('watch')}}><BellRing/>Trip Watch</button>
      <button className="location" aria-pressed={view==='group'} onClick={()=>setView('group')}><Users/>Group trips</button>
      <button className="location" aria-pressed={view==='radar'} onClick={()=>setView('radar')}><Radar/>Powder Radar</button>
    </div>}
    {temporary&&<small>Preferences last until you reload.</small>}
    {view==='watch'||view==='group'?<Suspense fallback={<p>Loading trip…</p>}>
      <TripHub mode={view} {...{initial,watch,open,nearby,point,prefs}}/>
    </Suspense>:weekend ? <Suspense fallback={<p role="status">Loading weekend planner…</p>}>
      <WeekendPlanner {...{watch,point,nearby,open,saved,prefs,preferenceFields,onlySaved,limit}}/>
    </Suspense> : <>
    <div className="panorama">
      <div className="tag flex items-center gap-2"><Radar size={18}/> Trip planner</div>
      <h1>Powder Radar</h1>
      <p>{demo?'Sample weather and scores':'Open-Meteo · Modeled snowfall'} · {prefs.days===1?'Today':prefs.days+' full local days including today'}</p>
      <small>Daily totals include snow earlier today. Temperature and wind are current.</small>
    </div>
    <div className="settings grid grid-cols-2 md:grid-cols-5 gap-3">
      {preferenceFields}
    </div>
    <details><summary>How Mountain Match and distance scores work</summary>
      <p>Mountain Match awards up to 55 points for reaching your snow goal, 25 for your ideal temperature and 20 for wind at or below your limit. Temperature points fall to zero at 20°F from ideal, wind points at 20 mph over your limit.</p>
      <p>The Powder Radar distance score halves that score at your preferred radius and reaches zero at twice the radius. Distance is straight-line mileage. Scores exclude driving time, terrain, trail reports and operating status. Check the resort before leaving.</p>
      <button className="underline" onClick={()=>change(defaults)}>Reset preferences</button>
    </details>
    <div className="flex flex-wrap gap-3 items-center my-5">
      <select aria-label="Rank mountains by" value={by} onChange={e=>rank(e.target.value as typeof sort)}>
        <option value="snow">Most snow</option><option value="match">Mountain Match</option>
        <option value="trip" disabled={!point}>Distance fit</option>
      </select>
      <select aria-label="Season pass" value={pass} onChange={e=>choosePass(e.target.value as Pass|'')}>
        <option value="">Any pass</option>
        <option value="epic">Epic</option><option value="ikon">Ikon</option><option value="indy">Indy</option>
      </select>
      <select aria-label="Ability level" value={level} onChange={e=>chooseLevel(e.target.value as Level|'')}>
        <option value="">Any level</option>
        <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
      </select>
      <button className="location" aria-pressed={onlySaved} onClick={()=>limit(!onlySaved)}>My Mountains only {onlySaved?'✓':''}</button>
      {!point&&<button className="location" onClick={nearby}>Use location for distance scores</button>}
    </div>
    {compare.length>0&&<section className="compare">
      <div className="flex justify-between items-center"><h3>Compare mountains</h3>
        <button onClick={()=>pick([])}>Clear</button></div>
      {compare.length===1?<p>Choose another mountain below to compare.</p>:
        <ComparisonScroll label="Mountain comparison"><table><thead><tr><th>Metric</th>{compare.map(({r})=><th key={r.name}>{r.name}</th>)}</tr></thead>
        <tbody>{['Snowfall','Temperature','Wind','Distance','Mountain Match','Distance fit'].map((label,i)=>
          <tr key={label}><th>{label}</th>{compare.map(({r,score,data,distance})=>
            <td key={r.name}>{[score&&score.snow+'″',data&&data.temp+'°F',data&&data.wind+' mph',
              distance!=null?distance+' mi':null,score?.match,score?.trip][i]??'—'}</td>)}</tr>)}</tbody></table></ComparisonScroll>}
    </section>}
    <div className="flex items-center justify-between gap-3 my-5"><h2>Mountain outlook</h2><small>Compare up to three · {selected.length}/3</small></div>
    {!ranked.length&&<p>{pass||level?'No monitored mountains match these filters. Clear the pass or level filter, or add resorts in Discover.':'Bookmark a resort in Discover or turn off My Mountains only.'}</p>}
    {ranked.map(({r,data,score,distance,pending})=>{
      const checked=selected.includes(r.name)
      const rPass=passOf(r.name),rLevel=dominant(r.name)
      return <article key={r.name} className="outlook">
        <div><button className="flex items-center gap-1 font-semibold text-left" onClick={()=>open(r)}>{r.name}<ArrowUpRight/></button>
          <small>{distance==null?r.region:distance+' mi straight-line'}</small>
          {(rPass||rLevel)&&<div className="resort-tags">
            {rPass&&<span className={'pass-badge pass-'+rPass}>{passLabels[rPass]}</span>}
            {rLevel&&<span className="level-badge">{levelLabels[rLevel]} terrain</span>}
          </div>}</div>
        {score&&data?<><div className="flex items-end gap-1 min-w-0">
          {score.days.map(d=><div className="day" key={d.day}>{d.inches}″
            <div style={{height:Math.max(2,d.inches/max*42),opacity:d.inches?1:0.25}}/><small>{d.day}</small></div>)}
        </div>
        <div className="scores">
          <div><b>{score.snow}″</b><small>Total</small></div>
          <div><b>{score.match}</b><small>Match</small></div>
          <div><b>{score.trip??'—'}</b><small>Distance fit</small></div>
        </div></>:<p className="md:col-span-2">{pending?'Checking forecast…':'Forecast unavailable · unranked'}</p>}
        <button className="location" aria-label={'Compare '+r.name} aria-pressed={checked}
          disabled={!checked&&selected.length>=3}
          onClick={()=>pick(checked?selected.filter(n=>n!==r.name):[...selected,r.name])}>
          {checked?'✓ Added':'+ Compare'}</button>
      </article>
    })}
    </>}
  </section>
}
