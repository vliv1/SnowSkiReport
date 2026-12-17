import {useState, useEffect} from 'react'
import {Play, Pause, MountainSnow} from 'lucide-react'
import {useReplay} from './features'
import {replayWindows, type ReplayData, type TrailCheck} from './history'
import {surface} from './surface'
import type {Resort} from './resorts'

export function clock(at: number) {
  return new Date(at).toLocaleString(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'})
}

function inches(snow: number) {
  if (snow > 0 && snow < .01) return '<0.01″'
  return Number(snow.toFixed(2)) + '″'
}

function TrailSummary({check}: {check?: TrailCheck}) {
  return <div className="replay-check">
    <MountainSnow size={20} aria-hidden="true"/>
    {!check ? <small>No resort check saved for this hour.</small> : <div>
      <p>{check.open === null ? 'Trail counts withheld' :
        check.open + ' of ' + check.total + (check.summary ? ' trails open' : ' reported entries open')}</p>
      <small>Checked {clock(check.checked)} · {check.published ? 'Source dated ' + clock(check.published) : 'Undated source'}</small>
    </div>}
  </div>
}

type Window = ReturnType<typeof replayWindows>[number]
function Player({period, reports}: {period: Window; reports: TrailCheck[]}) {
  const {frames, end} = period
  const last = frames.length - 1
  const [index, seek] = useState<number>()
  const [playing, play] = useState(false)
  const i = Math.min(index ?? last, last)
  useEffect(() => {
    if (!playing) return
    if (i >= last) {play(false); return}
    const timer = setTimeout(() => seek(i + 1), 750)
    return () => clearTimeout(timer)
  }, [playing, i, last])
  const frame = frames[i]
  const max = Math.max(.1, ...frames.map(f => f.snow))
  if (!frame) return <p>Weather unavailable for this period.</p>
  return <>
    <small>24 hours ending {clock(end)} · Your time</small>
    <div className="readings">
      <div><b>{inches(frame.snow)}</b><small>Hourly snow</small></div>
      <div><b>{Math.round(frame.temp)}°F</b><small>Temperature</small></div>
      <div><b>{Math.round(frame.wind)} mph</b><small>Wind</small></div>
    </div>
    <div className="bars">{frames.map((f,j) =>
      <button key={f.at} title={clock(f.at) + ' · ' + inches(f.snow)}
        style={{gridColumn: 24 - (end - f.at) / 3600000}}
        aria-label={clock(f.at) + ' snowfall ' + inches(f.snow)}
        aria-pressed={j === i} onClick={() => {seek(j); play(false)}}>
        <span style={{height:Math.max(3, f.snow / max * 100) + '%'}}/>
      </button>)}</div>
    <div className="flex gap-3 items-center my-4">
      <button className="location" aria-label={playing ? 'Pause replay' : 'Play replay'} disabled={last < 1}
        onClick={() => {if (i === last) seek(0); play(!playing)}}>{playing ? <Pause/> : <Play/>}</button>
      <input type="range" aria-label="Replay hour" aria-valuetext={clock(frame.at)} min={0} max={last} value={i}
        onChange={e => {play(false); seek(Number(e.target.value))}}/>
    </div>
    <small>{clock(frame.at)} · {i + 1} of {frames.length} hours{frames.length < 24 && ' · Missing hours skipped'}</small>
    {!!reports.length && <TrailSummary check={reports.find(report => report.at === frame.at)}/>}
  </>
}

function Timeline({data}: {data: ReplayData}) {
  const periods = replayWindows(data)
  const [selected, select] = useState<number>()
  const active = periods.find(day => day.end === selected && day.frames.length) ??
    [...periods].reverse().find(day => day.frames.length)
  if (!active) return <p>No recent weather saved.</p>
  const reading = surface(data.weather, active.end)
  return <>
    <div className={'surface surface-' + reading.tone} role="status">
      <span className="tag">Surface estimate · {clock(active.end)}</span>
      <b>{reading.label}</b>
      <p>{reading.detail}</p>
      <small>{reading.freshness.phrase}
        {reading.freshness.last24!==null && ' · '+inches(reading.freshness.last24)+' past 24h'}
        {reading.freshness.last72!==null && ' · '+inches(reading.freshness.last72)+' past 72h'}
      </small>
    </div>
    <small>{data.source === 'sample' ? 'Sample weather' :
      <><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · Modeled weather</>}</small>
    {periods.length > 1 && <>
      <div className="flex flex-wrap justify-between gap-2 items-center mt-5">
        <p>Snow per 24 hours</p>
        <small>{data.source === 'combined' ? 'Saved + recent model data' : 'Saved history'}</small>
      </div>
      <div className="replay-days" role="group" aria-label="Choose 24 hours to replay">
        {periods.map(day => <button key={day.end} disabled={!day.frames.length}
          aria-pressed={day === active} onClick={() => select(day.end)}
          aria-label={'24 hours ending ' + clock(day.end) + (day.total === null ? ', incomplete' : ', ' + inches(day.total) + ' snow')}>
          <span>{new Date(day.end).toLocaleDateString(undefined, {weekday:'short'})}</span>
          {day.total === null ? '—' : inches(day.total)}
        </button>)}
      </div>
    </>}
    <div className={periods.length === 1 ? 'mt-3' : ''}>
      <Player key={active.end} period={active} reports={data.reports}/>
    </div>
  </>
}

export function Replay({resort}: {resort: Resort}) {
  const {data, isPending, isError, refetch} = useReplay(resort)
  return <article className="replay">
    <span className="tag">Mountain Replay</span>
    <h3>{resort.name}</h3>
    {data && <Timeline data={data}/>}
    {isPending && <p>Loading hourly weather…</p>}
    {isError && <button className="location mt-4" onClick={() => refetch()}>
      {data ? 'Cached replay · Retry refresh' : 'Replay unavailable · Retry'}
    </button>}
  </article>
}
