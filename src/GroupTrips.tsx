import {useEffect,useState} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {Copy,Users} from 'lucide-react'
import {useResorts} from './ActiveResorts'
import {toResort} from './directory'
import sources from './sources.json'
import {combinations,dateText,today,readLocal,storeLocal,type Poll,type Vote,type HubProps} from './tripTools'

const recentKey='slope.group.recent'
const invite=()=>location.hash.slice(6).trim().toUpperCase()
const valid=(code:string)=>/^[A-F0-9]{12}$/.test(code)
const toggle=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
class PollError extends Error {
  constructor(readonly status:number,message:string){super(message)}
}
async function request(code='',body?:unknown):Promise<Poll>{
  const res=await fetch('/api/trips'+(code?'/'+code:''),body?{
    method:code?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{cache:'no-store'})
  if(!res.ok) throw new PollError(res.status,({
    400:'Check the name, mountains and dates.',404:'This code is incorrect or the poll has expired.',
    409:'This poll is full.',429:'Too many requests. Try again in a minute.'
  } as Record<number,string>)[res.status]??'Group trips are unavailable. Please retry.')
  return res.json()
}

function Create({join}:{join:(code:string)=>void}){
  const resorts=useResorts()
  const [title,setTitle]=useState('')
  const [mountains,setMountains]=useState<string[]>([])
  const [date,setDate]=useState(today(1))
  const [days,setDays]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const client=useQueryClient()
  async function create(){
    setBusy(true)
    setError('')
    try{
      const poll=await request('',{title,mountains,days})
      client.setQueryData(['poll',poll.code],poll)
      join(poll.code)
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Plan a group trip</h2>
    <p>Pick a few options, then invite friends to vote. No accounts needed.</p>
    <label>Trip name<input maxLength={72} placeholder="Weekend on the slopes" value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <h3>Mountains · {mountains.length}/10</h3>
    <div className="hub-options">{resorts.map(r=>{
      const id=r.id??(sources as Record<string,string[]>)[r.name][0]
      const chosen=mountains.includes(id)
      return <button key={id} aria-pressed={chosen} disabled={!chosen&&mountains.length>=10}
        onClick={()=>setMountains(toggle(mountains,id))}>{r.name}</button>
    })}</div>
    <p>Save more resorts in Discover to include them here.</p>
    <h3>Possible dates · {days.length}/14</h3>
    <div className="hub-line">
      <input type="date" aria-label="Possible date" min={today()} max={today(365)} value={date} onChange={e=>setDate(e.target.value)}/>
      <button className="location" disabled={!date||date<today()||date>today(365)||days.includes(date)||days.length>=14}
        onClick={()=>setDays([...days,date].sort())}>Add date</button>
    </div>
    <div className="hub-options">{days.map(d=><button key={d} aria-pressed="true" onClick={()=>setDays(toggle(days,d))}>{dateText(d)} ×</button>)}</div>
    <button className="primary" disabled={busy||!title.trim()||!days.length||!mountains.length} onClick={create}>{busy?'Creating…':'Create invite code'}</button>
    {error&&<p role="alert">{error}</p>}
  </section>
}

function Ballot({poll}:{poll:Poll}){
  const key='slope.ballot.'+poll.code
  const [vote,edit]=useState(()=>readLocal<Vote>(key,{name:'',mountains:[],days:[]}))
  const [message,say]=useState('')
  const [busy,setBusy]=useState(false)
  const client=useQueryClient()
  function update(changes:Partial<Vote>){edit({...vote,...changes});say('')}
  async function save(){
    setBusy(true)
    try{
      const token=readLocal<string>(key+'.token','')||Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
      if(!storeLocal(key+'.token',token)) throw Error('Enable browser storage to vote and edit your choices.')
      const result=await request(poll.code,{...vote,token})
      await client.cancelQueries({queryKey:['poll',poll.code]})
      client.setQueryData(['poll',poll.code],result)
      storeLocal(key,vote)
      say('Vote saved. You can update it here anytime before the poll expires.')
    }catch(e){say((e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Your vote</h2>
    <p>Anyone with the invite can see names and choices. One editable ballot per browser. Use a first name or nickname.</p>
    <fieldset disabled={busy}>
      <label>Display name<input maxLength={32} value={vote.name} onChange={e=>update({name:e.target.value})}/></label>
      <h3>Where can you go?</h3>
      <div className="hub-options">{poll.mountains.map(m=><button key={m.id} aria-pressed={vote.mountains.includes(m.id)}
        onClick={()=>update({mountains:toggle(vote.mountains,m.id)})}>{m.name} · {poll.votes.filter(v=>v.mountains.includes(m.id)).length}</button>)}</div>
      <h3>Which days work?</h3>
      <div className="hub-options">{poll.days.map(d=><button key={d} aria-pressed={vote.days.includes(d)}
        onClick={()=>update({days:toggle(vote.days,d)})}>{dateText(d)} · {poll.votes.filter(v=>v.days.includes(d)).length}</button>)}</div>
      <p>Each selected date counts for every mountain you picked.</p>
      <button className="primary" disabled={!vote.name.trim()||!vote.mountains.length||!vote.days.length} onClick={save}>{busy?'Saving…':'Save vote'}</button>
    </fieldset>
    <p role="status">{message}</p>
  </section>
}

function Results({poll,watch}:Pick<HubProps,'watch'>&{poll:Poll}){
  const [message,say]=useState('')
  const url=location.origin+location.pathname+'#trip='+poll.code
  const best=combinations(poll)
  return <>
    <section className="hub-panel">
      <div className="tag">Group trip · {poll.code}</div>
      <h2>{poll.title}</h2>
      <div className="hub-line">
        <input readOnly aria-label="Invite link" value={url} onFocus={e=>e.target.select()}/>
        <button className="location" onClick={async()=>{
          try{await navigator.clipboard.writeText(url);say('Link copied')}
          catch{say('Select the link above and copy it manually.')}
        }}><Copy/> Copy link</button>
      </div>
      <p role="status">{message}</p>
      <p>Share the link or code with your group. Access expires after the last trip date.</p>
    </section>
    <div className="hub-grid">
      <Ballot poll={poll}/>
      <section className="hub-panel">
        <div className="tag">{poll.votes.length} votes · refreshes every 10s</div>
        <h2>Best matches</h2>
        {!best[0].count?<p>Vote to see which mountain and day work for the most people.</p>:
          best.filter(x=>x.count===best[0].count).map(({area,date,count})=><div className="hub-row" key={area.id+date}>
            <strong>{area.name} · {count}/{poll.votes.length}</strong>
            <p>{dateText(date)}</p>
            {date>=today()&&<button className="location" onClick={()=>watch({resort:toResort(area),date,buffer:30,maxMinutes:300})}>Watch this trip</button>}
          </div>)}
        <h3>Who’s in?</h3>
        {poll.votes.map((v,i)=><div className="hub-row" key={i}><strong>{v.name}</strong>
          <p>{poll.mountains.filter(m=>v.mountains.includes(m.id)).map(m=>m.name).join(', ')}</p>
          <p>{v.days.map(dateText).join(' · ')}</p></div>)}
      </section>
    </div>
  </>
}

export default function GroupTrips({watch}:HubProps){
  const [code,setCode]=useState(()=>location.hash.startsWith('#trip=')&&valid(invite())?invite():'')
  const [input,type]=useState('')
  const recent=readLocal<string[]>(recentKey,[])
  const poll=useQuery({queryKey:['poll',code],enabled:!!code,queryFn:()=>request(code),refetchInterval:10000,retry:false})
  function join(id:string){
    history.replaceState(history.state,'',location.pathname+location.search+(id?'#trip='+id:''))
    setCode(id)
  }
  useEffect(()=>{
    if(poll.data&&!poll.error) storeLocal(recentKey,[code,...readLocal<string[]>(recentKey,[]).filter(c=>c!==code)].slice(0,6))
  },[code,poll.data,poll.error])
  if(code)return <>
    <button className="location" onClick={()=>join('')}>← All group trips</button>
    {poll.isPending&&<p>Opening trip…</p>}
    {poll.error&&<p role="alert">{poll.error.message} <button onClick={()=>poll.refetch()}>Retry</button></p>}
    {poll.data&&!(poll.error instanceof PollError&&poll.error.status===404)&&<Results key={code} poll={poll.data} watch={watch}/>}
  </>
  return <div className="hub-grid">
    <Create join={join}/>
    <section className="hub-panel">
      <div className="tag">Already invited?</div><h2>Join a trip</h2>
      <form onSubmit={e=>{e.preventDefault();if(valid(input)) join(input)}}>
        <label>Invite code<input value={input} placeholder="12-character code" onChange={e=>type(e.target.value.trim().toUpperCase())}/></label>
        <button className="primary" disabled={!valid(input)}><Users/> Join trip</button>
      </form>
      {recent.length>0&&<><h3>Recent trips on this device</h3>
        <div className="hub-options">{recent.map(c=><button key={c} onClick={()=>join(c)}>{c}</button>)}</div></>}
    </section>
  </div>
}
