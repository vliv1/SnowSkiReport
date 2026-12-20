import {useResorts} from './ActiveResorts'
import {StormTracker} from './StormTracker'
import {PowderAlerts} from './PowderAlerts'
import {powderRules,recordPowder} from './storms'
import {usePowderPush} from './usePowderPush'
import {useEffect,useState} from 'react'
import {Bell,Activity} from 'lucide-react'
import {legend,useForecasts,RadarPanel,useStorms,SnowReport} from './features'
import type {Resort} from './resorts'
import {empty,record,type Journal,type Rule} from './journal'
import {Replay,clock} from './Replay'

const demo=legend.startsWith('Sample')
const key=demo?'pulse.demo.v1':'pulse.v1'
const off:Rule={snow:0,wind:0,quiet:true}
function restore():Journal{
  try{
    const value=JSON.parse(localStorage.getItem(key)??'null')
    if(value?.latest&&value.rules&&Array.isArray(value.events))return value
  }catch{ /* Local storage is optional. */ }
  return empty
}

export function usePulse(saved:string[]){
  const resorts=useResorts()
  const forecasts=useForecasts()
  const [journal,update]=useState(restore)
  const [temporary,warn]=useState(false)
  const stormQuery=useStorms()
  // Background checks only cover the resorts monitored by the collector.
  const rules=powderRules(resorts.filter(r=>!r.id && saved.includes(r.name)).map(r=>r.name),journal.rules)
  const push=usePowderPush(rules,demo)
  useEffect(()=>{
    const feed=stormQuery.data
    if(!feed || stormQuery.isError) return
    update(book=>recordPowder(book,saved,feed,Date.now()))
  },[saved,journal.rules,stormQuery.data,stormQuery.isError,stormQuery.dataUpdatedAt])
  const samples=resorts.flatMap((r,i)=>{
    const {data,updated,day}=forecasts[i]
    if(!data||!day||!updated)return []
    return [{name:r.name,at:demo?0:updated,day,snow:data.days[0].inches,temp:data.temp,wind:data.wind}]
  })
  const signature=JSON.stringify(samples)
  useEffect(()=>{
    update(old=>record(old,JSON.parse(signature),new Date().getHours()))
  },[signature])
  useEffect(()=>{
    try{localStorage.setItem(key,JSON.stringify(journal))}catch{warn(true)}
  },[journal])
  const activeEvents=journal.events.filter(e=>resorts.some(r=>r.name===e.name))
  const events=activeEvents.filter(e=>!saved.length||saved.includes(e.name))
  const unread=activeEvents.filter(e=>e.alert&&e.at>journal.read)
  return {journal,update,temporary,unread,events,activeEvents,forecasts,stormQuery,rules,push}
}

export function Pulse({store,saved,open,add,initial}:{initial:string|null;add:(name:string)=>void;store:ReturnType<typeof usePulse>;saved:string[];open:(r:Resort)=>void}){
  const {journal,update,temporary,unread,events,activeEvents,forecasts,stormQuery,rules,push}=store
  const resorts=useResorts()
  const [chosen,choose]=useState(resorts.find(r=>r.name===initial)?.name??resorts.find(r=>r.name===saved[0])?.name??resorts[0].name)
  const [scope,filter]=useState(saved.length?'saved':'all')
  const resort=resorts.find(r=>r.name===chosen)??resorts[0]
  const name=resort.name
  const status=forecasts[resorts.indexOf(resort)]
  const rule=journal.rules[name]??off
  function change(patch:Partial<Rule>){
    update(old=>({...old,rules:{...old.rules,[name]:{...rule,...patch}}}))
  }
  const feed=scope==='saved'?events:scope==='alerts'?activeEvents.filter(e=>e.alert):activeEvents
  return <section className="pulse">
    <div className="flex justify-between gap-4 flex-wrap items-center mb-6">
      <div><div className="tag flex gap-2 items-center"><Activity size={18}/>{legend}</div>
      <h1>Mountain Pulse</h1>
      <p>Forecast changes saved on this device. Times shown in your time zone.</p></div>
      <select value={resort.name} aria-label={demo?'Replay and alert resort':'Snow report, storm, radar, replay and alert resort'} onChange={e=>choose(e.target.value)}>
        {resorts.map(r=><option key={r.name}>{r.name}</option>)}
      </select>
    </div>
    {temporary&&<p role="alert">Storage unavailable. Changes last until reload.</p>}
    <SnowReport r={resort}/>
    {!demo && <div className="storm-deck">
      <StormTracker resort={resort} saved={saved} choose={choose} query={stormQuery}/>
      <PowderAlerts inAppOnly={!!resort.id} name={name} saved={saved.includes(name)} save={()=>add(name)} rule={rule} change={change} rules={rules} push={push}/>
    </div>}
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <Replay key={name} resort={resort}/>
      {!demo && <RadarPanel key={'radar-'+name} r={resort}/>}
      <article className="lg:col-start-1">
        <h3 className="flex gap-2 items-center"><Bell size={20}/>Alerts · {resort.name}</h3>
        <p>In-app alerts appear when a new reading crosses your threshold while Carvebound is active.</p>
        <div className="grid grid-cols-2 gap-3 my-4">
          <label>Today's snow forecast
            <select value={rule.snow} onChange={e=>change({snow:+e.target.value})}>
              {[0,1,2,3,6,9,12].map(n=><option key={n} value={n}>{n?n+'″ or more':'Off'}</option>)}
            </select>
          </label>
          <label>Current wind
            <select value={rule.wind} onChange={e=>change({wind:+e.target.value})}>
              {[0,10,15,20,25,30,40].map(n=><option key={n} value={n}>{n?n+' mph or more':'Off'}</option>)}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={rule.quiet}
          onChange={e=>change({quiet:e.target.checked})}/>Quiet hours · 10 PM–7 AM · Also applies to powder alerts</label>
        <small>{status.data?'Today’s forecast '+status.data.days[0].inches+'″ · Wind '+status.data.wind+' mph':
          status.pending?'Checking weather…':'Forecast unavailable'}</small>
        {demo&&<p>Demo readings are static. Alerts require new data.</p>}
      </article>
      <article className={demo?'lg:col-start-2 lg:row-start-1 lg:row-span-2':''}>
        <div className="flex justify-between gap-3 flex-wrap items-center">
          <h3>Activity</h3>
          <select aria-label="Activity filter" value={scope} onChange={e=>filter(e.target.value)}>
            <option value="all">All resorts</option>
            {!!saved.length&&<option value="saved">My Mountains</option>}
            <option value="alerts">Alerts only</option>
          </select>
        </div>
        {!!unread.length&&<button className="location my-2" onClick={()=>update(old=>({...old,read:Date.now()}))}>
          Mark {unread.length} {unread.length===1?'alert':'alerts'} read</button>}
        <small>Daily snow forecasts use each resort’s local date.</small>
        {!feed.length&&<p className="mt-5">{scope==='alerts'?'No threshold crossings recorded yet.':'No readings saved yet. Check your weather connection.'}</p>}
        <div className="feed">{feed.map(e=><button key={e.name+e.at+e.text} className="block text-left w-full"
          onClick={()=>open(resorts.find(r=>r.name===e.name)!)}>
          <div className="flex justify-between gap-2 flex-wrap"><strong>{e.name}</strong>
          <small>{demo?'Sample':clock(e.at)}</small></div>
          {e.alert&&<span className="tag">{e.at>journal.read?'New alert':'Alert'}</span>}
          <p>{e.text}</p>
        </button>)}</div>
      </article>
    </div>
  </section>
}
