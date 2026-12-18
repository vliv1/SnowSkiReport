import {Geographic,useReport} from './features'
import {operations} from './operations'
import {useState} from 'react'
import {Star,Radio} from 'lucide-react'
import {levels,states,pilots} from './trails'
import {resorts,type Resort} from './resorts'

export function useStars(){
  const [ids,set]=useState<string[]>(()=>{
    try {
      const data=JSON.parse(localStorage.getItem('slopesync.trails')||'[]')
      return Array.isArray(data)?data.filter(id=>typeof id==='string').flatMap(id=>id==='lm1'?['lm:Upper Heavenly','lm:Lower Heavenly']:[id]):[]
    } catch {return []}
  })
  const [temporary,warn]=useState(false)
  function toggle(id:string){
    const next=ids.includes(id)?ids.filter(n=>n!==id):[...ids,id]
    set(next)
    try {localStorage.setItem('slopesync.trails',JSON.stringify(next))}
    catch {warn(true)}
  }
  return {ids,toggle,temporary}
}
type Stars=ReturnType<typeof useStars>
export function Shortcuts({mine,stars,open}:{mine:boolean;stars:Stars;open:(r:Resort,id?:string)=>void}){
  const links=resorts.flatMap(r=>{
    const p=pilots[r.name]
    if(!p)return []
    if(!mine)return ['wisp','wt','lm'].includes(p.key)?[<button className="location" key={r.name} onClick={()=>open(r)}>{r.name} ↗</button>]:[]
    return p.trails.filter(t=>stars.ids.includes(t.id)).map(t=>
      <button className="location" key={t.id} onClick={()=>open(r,t.id)}>★ {t.name} · {r.name}</button>)
  })
  return <section className="flex flex-wrap items-center gap-3 my-5">
    <span className="tag">{mine?'Favorite trails':'Trail explorer'}</span>
    {links.length?links:<small>Star a trail in Discover to save it here.</small>}
  </section>
}
export function Trails({name,stars,initial}:{name:string;stars:Stars;initial:string}){
  const p=pilots[name]!
  const [id,select]=useState(initial)
  const [level,rate]=useState('')
  const [state,filter]=useState('')
  const [search,find]=useState('')
  const {data,pending,retry,retrying}=useReport(p.key)
  const report=operations(data)
  const visible=p.trails.map(t=>({...t,state:report.status(t.name)})).filter(t=>
    (!level||t.level===level)&&(!state||t.state===state)&&t.name.toLowerCase().includes(search.trim().toLowerCase()))
  const current=visible.find(t=>t.id===id)??visible[0]
  const mapped=visible.filter(t=>t.state!=='Unknown').length
  return <section className="trails">
    <h3 className="flex items-center gap-2"><Radio color="#83dbff"/> Mountain Live</h3>
    <div className="flex gap-4 flex-wrap my-3 text-sm">
      <a href={p.report} target="_blank" rel="noreferrer">{p.key==='ni'?'Official map':p.key==='wisp'||p.key==='wg'?'Report & webcams':'Official report'} ↗</a>
      {p.cams&&<a href={p.cams} target="_blank" rel="noreferrer">Webcams ↗</a>}
      {p.map&&<a href={p.map} target="_blank" rel="noreferrer">Trail map ↗</a>}
    </div>
    {pending?<p>Checking resort report…</p>:report.total?
      <p>{report.total.open} of {report.total.total} open · {data?.summary?'Resort total':'Reported entries'}</p>:
      <p>Current operations unverified. Check the resort directly.</p>}
    {retry&&<button className="location" disabled={retrying} onClick={retry}>{retrying?'Checking…':'Retry trail report'}</button>}
    {data&&<small>Checked {new Date(data.checked).toLocaleString()} · {data.published?'Source timestamp '+new Date(data.published).toLocaleString():'Undated report'}{!report.fresh?' · Status withheld':''}</small>}
    <p>Partial coverage · Community routes and ratings. Follow posted signs and official maps.</p>
    <div className="grid grid-cols-2 gap-2 my-3">
      <select aria-label="Difficulty" value={level} onChange={e=>rate(e.target.value)}>
        <option value="">All levels</option>{levels.filter(l=>p.trails.some(t=>t.level===l)).map(l=><option key={l}>{l}</option>)}
      </select>
      <select aria-label="Trail status" value={state} onChange={e=>filter(e.target.value)}>
        <option value="">All statuses</option>{states.map(s=><option key={s}>{s}</option>)}
      </select>
    </div>
    <input type="search" className="location mb-3" aria-label="Find trail" placeholder="Find trail" value={search} onChange={e=>find(e.target.value)}/>
    <Geographic area={p.key} visible={visible} selected={current?.id} select={select}/>
    <small><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · {visible.length} mapped · {mapped} with status</small>
    <p><span style={{color:'#29e7a5'}}>● Open</span> · <span style={{color:'#ff858b'}}>● Closed</span> · <span style={{color:'#92b5e5'}}>● Unknown</span> · Yellow outline marks the selection</p>
    {current?<p aria-live="polite">{current.name} · {current.level} · {current.state}</p>:<p>No matching trails. Change the filters.</p>}
    <div className="trail-list">{visible.map(t=>{
      const saved=stars.ids.includes(t.id)
      return <div key={t.id} className="flex items-center border-t border-white/10">
        <button className="flex-1 py-3 text-left" aria-pressed={t===current} onClick={()=>select(t.id)}>
          {t.name}<br/><small>{t.level} · {t.state}</small>
        </button>
        <button className="p-3" aria-label={'Favorite '+t.name} aria-pressed={saved} onClick={()=>stars.toggle(t.id)}>
          <Star fill={saved?'currentColor':'none'}/>
        </button>
      </div>
    })}</div>
    {stars.temporary&&<small>Favorites will last until reload.</small>}
  </section>
}
