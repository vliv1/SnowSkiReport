import { lazy, Suspense, type ReactNode } from 'react'
import { Snowflake, Wind, Thermometer } from 'lucide-react'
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
    queryKey: ['weather', r.lat, r.lon],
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
    <span><Snowflake />{q.data.days[0].inches}″ <small>today</small></span>
    <span><Thermometer />{q.data.temp}°F</span>
    <span><Wind />{q.data.wind} mph</span>
    {q.isError && <small>Cached · refresh failed</small>}
  </div>
}
export function Forecast({ r }: { r: Resort }) {
  const q = useWeather(r)
  return <>
    <h3>Five-day snowfall forecast</h3>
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
export function useReplay(r:Resort){
  return useQuery({
    queryKey:['replay',r.lat,r.lon],
    queryFn: async ({signal})=>{
      const params=new URLSearchParams({
        latitude:String(r.lat),longitude:String(r.lon),timeformat:'unixtime',
        hourly:'temperature_2m,wind_speed_10m,snowfall',temperature_unit:'fahrenheit',
        wind_speed_unit:'mph',past_hours:'24',forecast_hours:'1'
      })
      const response=await fetch('https://api.open-meteo.com/v1/forecast?'+params,
        {signal:AbortSignal.any([signal,AbortSignal.timeout(10000)])})
      if(!response.ok)throw Error('Replay unavailable')
      return frames((await response.json()).hourly,Date.now())
    },staleTime:900000,refetchInterval:900000,retry:1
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
export function useReport(key:string){
  const enabled=!['snow','ch2','ni'].includes(key)
  const q=useQuery({queryKey:['operations',key],enabled,queryFn:async({signal}):Promise<Report>=>{
    const res=await fetch('/api/reports/'+key,{signal})
    if(!res.ok)throw Error('Report unavailable')
    return res.json()
  },refetchInterval:600000,staleTime:600000,retry:1})
  return {data:q.isError?undefined:q.data,pending:enabled&&q.isPending}
}
export function PlanningWeather({r}:{r:Resort}){
  const {data}=useReport(pilots[r.name].key)
  return <SkiOutlook r={r} closed={operations(data).total?.open===0}/>
}
