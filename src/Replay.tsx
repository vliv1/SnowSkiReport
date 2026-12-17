import {useState,useEffect} from 'react'
import {Play,Pause} from 'lucide-react'
import {legend,useReplay} from './features'
import type {Resort} from './resorts'

export function clock(at:number){
  return new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
}

export function Replay({resort}:{resort:Resort}){
  const {data=[],isPending,isError,refetch}=useReplay(resort)
  const last=data.length-1
  const [index,seek]=useState<number>()
  const [playing,play]=useState(false)
  const i=Math.min(index??last,last)
  useEffect(()=>{
    if(!playing)return
    if(i>=last || isError){play(false);return}
    const timer=setTimeout(()=>seek(i+1),750)
    return ()=>clearTimeout(timer)
  },[playing,i,last,isError])
  const frame=data[i]
  const max=Math.max(.1,...data.map(f=>f.snow))
  return <article className="replay">
    <span className="tag">Mountain Replay</span>
    <h3>{resort.name}</h3>
    <small>{legend.startsWith('Sample')?'Sample weather':'Open-Meteo · Modeled weather'} · Last 24 hours</small>
    {isPending?<p>Loading hourly weather…</p>:isError||!frame?
      <button className="location mt-4" onClick={()=>refetch()}>Replay unavailable · Retry</button>:<>
      <div className="readings">
        <div><b>{frame.snow}″</b><small>Hourly snow</small></div>
        <div><b>{frame.temp}°F</b><small>Temperature</small></div>
        <div><b>{frame.wind} mph</b><small>Wind</small></div>
      </div>
      <div className="bars">{data.map((f,j)=>
        <button key={f.at} title={clock(f.at)+' · '+f.snow+'″'} aria-label={clock(f.at)+' snowfall '+f.snow+' inches'}
          aria-pressed={j===i} onClick={()=>{seek(j);play(false)}}>
          <span style={{height:Math.max(3,f.snow/max*100)+'%'}}/>
        </button>)}</div>
      <div className="flex gap-3 items-center my-4">
        <button className="location" aria-label={playing?'Pause replay':'Play replay'} disabled={last<1}
          onClick={()=>{if(i===last)seek(0);play(!playing)}}>{playing?<Pause/>:<Play/>}</button>
        <input type="range" aria-label="Replay hour" min={0} max={last} value={i}
          onChange={e=>{play(false);seek(Number(e.target.value))}}/>
      </div>
      <small>{clock(frame.at)} · Your time · {i+1} of {data.length} hours</small>
    </>}
  </article>
}
