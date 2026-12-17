import { lazy, Suspense, type ReactNode } from 'react'
import { Snowflake, Wind, Thermometer, MountainSnow, ArrowUpRight, Layers } from 'lucide-react'
import { weather } from './weather'
import { resorts, type Resort } from './resorts'
import { QueryClient, QueryClientProvider, useQuery, useQueries } from '@tanstack/react-query'
const MountainMap = lazy(() => import('./MountainMap'))
const SnowChart = lazy(() => import('./SnowChart'))
export const legend = 'Open-Meteo forecasts'
const client = new QueryClient()
export function Provider({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
function options(r: Resort) {
  return {
    queryKey: ['weather-week', r.lat, r.lon],
    queryFn: ({ signal }: {signal: AbortSignal}) => weather(r, signal),
    staleTime: 900000, refetchInterval: 900000, retry: 1
  }
}
function useWeather(r: Resort) {
  return useQuery(options(r))
}
export function useForecasts() {
  return useQueries({queries: resorts.map(options)}).map(q => ({
    data: q.isError ? undefined : q.data,
    pending: q.isPending, updated: q.dataUpdatedAt, day: q.data?.time.slice(0,10)
  }))
}
export function Stats({ r }: { r: Resort }) {
  const q = useWeather(r)
  if (!q.data) return <div className="stats p-4"><small>
    {q.isPending ? 'Checking mountain weather…' : 'Weather unavailable'}
  </small></div>
  return <div className="stats flex items-center flex-wrap gap-4">
    <span><Snowflake />{q.data.days[0].inches}″ <small>forecast today</small></span>
    <span><Thermometer />{q.data.temp}°F</span>
    <span><Wind />{q.data.wind} mph</span>
    {q.isError && <small>Cached · refresh failed</small>}
  </div>
}
export function Forecast({ r }: { r: Resort }) {
  const q = useWeather(r)
  return <>
    <h3>Seven-day snowfall forecast</h3>
    {q.data && <>
      <small>Full local days in inches · Model time {q.data.time} local</small>
      <Suspense fallback="Loading chart…"><SnowChart days={q.data.days} /></Suspense>
    </>}
    <div className="flex justify-between items-center text-sm">
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo ↗</a>
      <button className="location" disabled={q.isFetching} onClick={() => q.refetch()}>
        {q.isFetching ? 'Updating…' : q.isError ? 'Retry weather' : 'Refresh weather'}
      </button>
    </div>

  </>
}
export function ResortMap({ r }: { r: Resort }) {
  return <Suspense fallback="Loading map…"><MountainMap r={r} /></Suspense>
}

import {frames} from './journal'
import {mergeHistory, type HistoryData, type ReplayData} from './history'

async function loadReplay(r: Resort, signal: AbortSignal): Promise<ReplayData> {
  const key = pilots[r.name].key
  let saved: HistoryData = {weather: [], reports: []}
  try {
    const res = await fetch('/api/history/' + key, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    })
    if (res.ok) {
      const data = await res.json()
      if (Array.isArray(data?.weather) && Array.isArray(data?.reports)) saved = data
    }
  } catch {
    signal.throwIfAborted()
  }
  const now = Date.now()
  if (saved.weather.filter(f => f.at > now - 86400000 && f.at <= now).length === 24) {
    return mergeHistory(saved, [], now)
  }
  // Preserve the original 24-hour replay when the database is off or catching up.
  try {
    const params = new URLSearchParams({
      latitude: String(r.lat), longitude: String(r.lon), timeformat: 'unixtime',
      hourly: 'temperature_2m,wind_speed_10m,snowfall', temperature_unit: 'fahrenheit',
      wind_speed_unit: 'mph', past_hours: '24', forecast_hours: '1',
    })
    const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    })
    if (response.ok) return mergeHistory(saved, frames((await response.json()).hourly, now), now)
  } catch {
    signal.throwIfAborted()
  }
  return mergeHistory(saved, [], now)
}
export function useReplay(r: Resort) {
  return useQuery({
    queryKey: ['replay', r.lat, r.lon],
    queryFn: ({signal}) => loadReplay(r, signal),
    staleTime: 300000, refetchInterval: 900000, retry: 1,
  })
}

const Atlas=lazy(()=>import('./Atlas'))
export function DiscoveryMap(props:{list:Resort[];open:(r:Resort)=>void}){
  return <Suspense fallback="Loading map…"><Atlas {...props}/></Suspense>
}

import type {MapProps} from './trails'
import type {Report} from './operations'
import {operations} from './operations'
import {pilots} from './trails'
import {SkiOutlook} from './SkiOutlook'
const Overlay=lazy(()=>import('./TrailMap'))
export function Geographic(props:MapProps){
  return <Suspense fallback="Loading trails…"><Overlay {...props}/></Suspense>
}
const hasReport = (key:string) => !['snow','ch2','ni'].includes(key)
export function useReport(key:string){
  const enabled=hasReport(key)
  const q=useQuery({queryKey:['operations',key],enabled,queryFn:async({signal}):Promise<Report>=>{
    const res=await fetch('/api/reports/'+key,{signal})
    if(!res.ok)throw Error('Report unavailable')
    return res.json()
  },refetchInterval:600000,staleTime:600000,retry:1})
  return {data:q.isError?undefined:q.data,pending:enabled&&q.isPending}
}

type SnowData = {
  season: number | null
  base: [number, number] | null
  last24: number | null
  published: number | null
  checked: number
  source: string
  status: 'reported' | 'undated' | 'stale' | 'unavailable'
}
const snowTime = new Intl.DateTimeFormat('en-US', {
  month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
})

function reportNote(data:SnowData) {
  if (data.status === 'undated') return 'Undated report · Checked ' + snowTime.format(data.checked)
  if (data.status === 'stale') return 'Outdated report · ' + snowTime.format(data.published!)
  if (data.status === 'reported') return 'Reported ' + snowTime.format(data.published!)
  return 'No recent snow measurements available'
}

function depth(value?:number | null | [number, number]) {
  if (value == null) return <span aria-label="Not reported">—</span>
  if (typeof value === 'number') return value + '″'
  return (value[0] === value[1] ? value[0] : value.join('–')) + '″'
}

function useSnowReport(r:Resort) {
  const {key, report} = pilots[r.name]
  const enabled = hasReport(key)
  const query = useQuery({
    queryKey: ['resort-snow', key], enabled,
    queryFn: async ({signal}):Promise<SnowData> => {
      const response = await fetch('/api/snow/' + key, {signal})
      if (!response.ok) throw Error('Snow report unavailable')
      return response.json()
    },
    staleTime:600000, refetchInterval:600000, retry:1,
  })
  const data = query.isError ? undefined : query.data
  const note = !enabled ? 'Snow measurements unavailable for this resort'
    : data ? reportNote(data) : query.isPending ? 'Checking resort report…' : 'Couldn’t load the snow report'
  return {data, note, pending:enabled && query.isPending, source:data?.source ?? report}
}

export function BaseDepth({r}:{r:Resort}) {
  const {data, note, pending} = useSnowReport(r)
  const undated = data?.status === 'undated' && data.base !== null
  return <span className="base-depth" title={note} data-available={!!data?.base}>
    <Layers aria-hidden="true"/>Base depth
    <span>{pending ? '…' : depth(data?.base)}</span>
    {undated && <small>Undated</small>}
  </span>
}

export function SnowReport({r}:{r:Resort}) {
  const {data, note, source} = useSnowReport(r)
  return <section className="resort-snow" aria-label={'Snow report for ' + r.name}>
    <div>
      <div className="tag flex gap-2 items-center"><MountainSnow size={17} aria-hidden="true"/>Snow report</div>
      <a href={source} target="_blank" rel="noreferrer">
        {r.name}<ArrowUpRight size={16} aria-hidden="true"/>
      </a>
      <small role="status" className={data?.status === 'undated' ? 'text-amber-200' : ''}>{note}</small>
    </div>
    <dl>
      <div><dt>Season snowfall</dt><dd>{depth(data?.season)}</dd></div>
      <div><dt>Base depth</dt><dd>{depth(data?.base)}</dd></div>
      <div><dt>Last 24 hours</dt><dd>{depth(data?.last24)}</dd></div>
    </dl>
  </section>
}

export function PlanningWeather({r}:{r:Resort}){
  const {data}=useReport(pilots[r.name].key)
  const forecast=useWeather(r)
  return <SkiOutlook r={r} closed={operations(data).total?.open===0} days={forecast.data?.days}
    loading={forecast.isPending} cached={forecast.isError}/>
}

const SnowRadar = lazy(() => import('./SnowRadar'))
export function RadarPanel({r}: {r: Resort}) {
  return <Suspense fallback="Loading snow radar…"><SnowRadar r={r}/></Suspense>
}

import type {StormFeed} from './storms'
export function useStorms() {
  return useQuery({
    queryKey: ['storms'],
    queryFn: async ({signal}):Promise<StormFeed> => {
      const res = await fetch('/api/storms', {signal:AbortSignal.any([signal,AbortSignal.timeout(22000)])})
      if (!res.ok) throw Error('Storm feed unavailable')
      const data = await res.json()
      if (!Number.isFinite(data?.hour) || !Number.isFinite(data.checked) || !data.mountains) throw Error('Invalid storm data')
      return data
    },
    staleTime: 300000, refetchInterval: 300000, retry: 1,
  })
}
