import {useResorts} from './ActiveResorts'
import {CloudSnow, RotateCw, Snowflake} from 'lucide-react'
import {useState} from 'react'
import {HOUR, currentForecast, inches, type Storm, type Interval} from './storms'
import {useStorms} from './features'
import type {Resort} from './resorts'

const time = (at:number) => new Date(at).toLocaleString('en-US',{weekday:'short',hour:'numeric'})
const span = (block:Interval) => time(block.start) + ' – ' + time(block.end)

function Timeline({storm,cached}: {storm:Storm;cached:boolean}) {
  const [selection, select] = useState<number>()
  const next = storm.systems[0]
  const initial = storm.blocks.find(b=>next && b.start<=next.start && b.end>next.start)
  const current = storm.blocks.find(b=>b.start===selection) ?? initial ?? storm.blocks[0]
  const max = Math.max(.1,...storm.blocks.map(b=>b.snow??0))
  return <>
    <div className="storm-overview">
      <div>
        <h3>{next ? !cached && next.start===storm.blocks[0].start ? 'Snow forecast this hour' :
          'Snow expected '+time(next.start) : storm.total===null ? 'Incomplete forecast' : 'No snow forecast'}</h3>
        {next ? <p>{inches(next.snow)} in the next snow event · Peak hour {time(next.peak!)} ·
          {next.end===storm.blocks.at(-1)?.end ? ' Continues to forecast limit' : ' Ends around '+time(next.end)}
          {!!next.rain && ' · Some rain possible'}</p> :
          <p>{storm.total===null ? 'Some hours are missing. Check again later.' : 'No modeled accumulation in the next 72 hours.'}</p>}
      </div>
      <div className="storm-totals">
        <div><b>{inches(storm.past)}</b><small>Past 24h</small></div>
        <div><b>{inches(storm.upcoming)}</b><small>Next 24h</small></div>
        <div><b>{inches(storm.total)}</b><small>Next 72h</small></div>
      </div>
    </div>
    <div className="storm-hours" role="group" aria-label="Six-hour snowfall forecast">
      {storm.blocks.map(block=>
        <button key={block.start} onClick={()=>select(block.start)} aria-pressed={block===current}
          aria-label={span(block)+' · '+(block.snow==null?'Missing data':inches(block.snow)+' snow')}>
          <span style={{height: Math.max(4,(block.snow??0)/max*94)+'%'}} className={block.snow==null?'missing':block.snow===0?'dry':''}/>
        </button>)}
    </div>
    <div className="storm-axis">{[0,24,48,72].map(h=><small key={h}>{time(storm.blocks[0].start+h*HOUR)}</small>)}</div>
    <p aria-live="polite" className="storm-detail">
      <Snowflake size={16}/><span>{span(current)} · {current.snow===null ? 'Snow unavailable' : inches(current.snow)+' snow'}
      {current.temp!==null && ' · '+current.temp+'°F avg'}
      {current.wind!==null && ' · Wind up to '+current.wind+' mph'}</span>
    </p>
    {storm.systems.length>1 && <details>
      <summary>All {storm.systems.length} forecast snow events</summary>
      {storm.systems.map(event=><p key={event.start}>{span(event)} · {inches(event.snow)} · Peak {time(event.peak!)}</p>)}
    </details>}
  </>
}

export function StormTracker({resort, saved, choose, query}: {
  resort:Resort; saved:string[]; choose:(name:string)=>void; query:ReturnType<typeof useStorms>
}) {
  const {data, isPending, isError, refetch, isFetching} = query
  const now=Date.now()
  const timing=data?.times?.[resort.name] ?? data
  const storm=timing && now-timing.checked<=6*HOUR ? data?.mountains[resort.name] : undefined
  const cached=isError || !timing || !currentForecast(timing,now)
  const total=(r:Resort)=>data && !isError && currentForecast(data.times?.[r.name] ?? data,now)
    ? data.mountains[r.name]?.total ?? null : null
  const watch = useResorts().filter(r=>saved.includes(r.name)).sort((a,b)=>
    (total(b)??-1)-(total(a)??-1))
  return <article className="storm-tracker">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="tag flex items-center gap-2"><CloudSnow size={19}/>Storm Tracker · {resort.name}</div>
      <button className="location" disabled={isFetching} onClick={()=>refetch()}><RotateCw/>{isFetching?'Updating…':'Refresh'}</button>
    </div>
    {isPending || (isFetching && !storm) ? <p role="status">Checking the next 72 hours…</p> : !storm || !timing ?
      <p role="status">No storm forecast for {resort.name} yet. Refresh now or leave Pulse open for the next automatic check.</p> :
      <>
        {cached && <p role="status" className="text-amber-200">Cached forecast · Latest check unavailable</p>}
        <Timeline key={resort.name} storm={storm} cached={cached}/>
        <small><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · Modeled snowfall, including recent estimates.
          Select a six-hour block for details. Times in your zone · Checked {new Date(timing.checked).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}</small>
      </>}
    {watch.length>0 && <div className="storm-watch">
      <small>My Mountains · Next 72h</small>
      {watch.map(r=><button className="location" key={r.name} aria-pressed={r===resort} onClick={()=>choose(r.name)}>
        {r.name} · {inches(total(r))}
      </button>)}
    </div>}
  </article>
}
