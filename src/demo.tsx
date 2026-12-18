import type { ReactNode } from 'react'
import type { Resort } from './resorts'
export function Provider({ children }: { children: ReactNode }) { return <>{children}</> }
const sampleWeek = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
export function Forecast({ r }: { r: Resort }) {
  return <><h3>Seven-day snowfall · Sample</h3>
    <div className="flex items-end gap-1 h-36 text-xs">{[1, 0.5, 0.2, 0.8, 0.4, 0.6, 0.1].map((factor, i) =>
      <div className="text-center flex-1" key={i}>{Math.round(r.snow! * factor)}″
        <div className="rounded bg-sky-400 my-1" style={{ height: factor * 80 }} />{sampleWeek[i]}</div>)}</div></>
}
export function ResortMap({ r }: { r: Resort }) {
  return <a className="underline" href={`https://www.openstreetmap.org/#map=13/${r.lat}/${r.lon}`}>View {r.name} on OpenStreetMap ↗</a>
}
import { Snowflake } from 'lucide-react'
export const legend = 'Sample conditions'
export function Stats({ r }: { r: Resort }) {
  return <div className="stats flex items-center gap-5">
    <span><Snowflake />{r.snow}″ <small>24h</small></span>

    <span>{r.temp}°F</span></div>
}

import { resorts } from './resorts'
export function useForecasts(){
  return resorts.map(r=>({pending:false,updated:1,day:'Sample',data:{
    temp:r.temp,wind:10,scene:'Snow' as const,sky:{light:'Night' as const,clouds:38,fog:false,strength:1},
    days:[1,0.5,0.2,0.8,0.4,0.6,0.1].map((factor,i)=>({day:sampleWeek[i],inches:Math.round(r.snow!*factor)}))
  }}))
}

import type {ReplayData} from './history'
export function useReplay(r:Resort){
  const hour=Math.floor(Date.now()/3600000)*3600000
  const weather=Array.from({length:24},(_,i)=>({
    at:hour-(23-i)*3600000,temp:r.temp!+Math.round(6*Math.cos(i/4)),
    wind:6+i%9,snow:+(r.snow!*(i%5)/48).toFixed(2)
  }))
  const data:ReplayData={weather,source:'sample',reports:[],asOf:hour}
  return {isPending:false,isError:false,refetch:()=>{},data}
}

export function DiscoveryMap({list}:{list:Resort[];open:(r:Resort)=>void}){
  return <div className="grid gap-2">{list.map(r=><ResortMap key={r.name} r={r}/>)}</div>
}

import type {MapProps} from './trails'
import type {Report} from './operations'
export function Geographic(_props:MapProps){return <p>Geographic overlays are available in connected mode.</p>}
export function useReport(_key:string):{data?:Report;pending:boolean;retry?:()=>void;retrying?:boolean}{return {pending:false}}
export function PlanningWeather(_props:{r:Resort}){return <p>Use connected mode for ski windows and the seven-day forecast.</p>}
export function RadarPanel(_props:{r:Resort}){return null}
export function SnowReport(_props:{r:Resort}){return null}
export function BaseDepth(_props:{r:Resort}){return null}
export function SurfaceChip(_props:{r:Resort}){return null}
import type {StormFeed} from './storms'
export function useStorms():{data?:StormFeed;dataUpdatedAt?:number;isPending:boolean;isError:boolean;isFetching:boolean;refetch:()=>void}{
  return {isPending:false,isError:false,isFetching:false,refetch:()=>{}}
}

export function TripHub(_props:import('./tripTools').HubProps){return null}
export function WeekendPlanner(_props:import('./Planner').WeekendProps){return null}

import type {DirectoryState, SearchProps} from './directory'
export function useDirectory(_additions:Resort[]):DirectoryState { return {active:resorts} }
export function WorldResults(_props:SearchProps){return null}
export function useDetailWeather(r:Resort):import('./Scenery').Reading|undefined{
  return useForecasts()[resorts.findIndex(s=>s.name===r.name)]?.data
}
