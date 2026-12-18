import {useEffect,useState} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {Copy,Pencil,Trash2,UserRound,Users} from 'lucide-react'
import {useResorts} from './ActiveResorts'
import {toResort} from './directory'
import sources from './sources.json'
import {combinations,dateText,today,readLocal,storeLocal,type Poll,type Vote,type HubProps} from './tripTools'
import {estimateFor,tripCost} from './costs'

const recentKey='slope.group.recent'
const ownerKey=(code:string)=>'slope.trip.owner.'+code
const invite=()=>location.hash.slice(6).trim().toUpperCase()
const valid=(code:string)=>/^[A-F0-9]{12}$/.test(code)
const toggle=(list:string[],id:string)=>list.includes(id)?list.filter(x=>x!==id):[...list,id]
class PollError extends Error {
  constructor(readonly status:number,message:string){super(message)}
}
async function request(code='',body?:unknown,method=code?'PUT':'POST'):Promise<Poll>{
  const res=await fetch('/api/trips'+(code?'/'+code:''),body?{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  }:{cache:'no-store'})
  if(!res.ok) throw new PollError(res.status,({
    400:'Check the name, mountains and dates.',403:'Only the trip’s creator can manage it.',423:'This trip has been cancelled.',
    404:'This code is incorrect or the poll has expired.',
    409:'This poll is full.',429:'Too many requests. Try again in a minute.'
  } as Record<number,string>)[res.status]??'Group trips are unavailable. Please retry.')
  return res.json()
}

function Create({join}:{join:(code:string)=>void}){
  const resorts=useResorts()
  const [title,setTitle]=useState('')
  const [organizer,setOrganizer]=useState('')
  const [mountains,setMountains]=useState<string[]>([])
  const [start,setStart]=useState(today(1))
  const [end,setEnd]=useState(today(2))
  const validRange=start>=today()&&start<=end&&end<=today(365)
  const dates=validRange?Array.from({length:1+(Date.parse(end)-Date.parse(start))/86400000},
    (_,i)=>new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10)):[]

  const [selection,setDays]=useState<string[]>()
  const days=selection??(dates.length<=14?dates:[])
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const client=useQueryClient()
  async function create(){
    setBusy(true)
    setError('')
    try{
      const owner=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
      if(!storeLocal('slope.trip.storageCheck',true)) throw Error('Enable browser storage to keep your trip controls.')
      const poll=await request('',{title,organizer,mountains,days,start,end,owner})
      storeLocal(ownerKey(poll.code),owner)
      client.setQueryData(['poll',poll.code],poll)
      join(poll.code)
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Plan a group trip</h2>
    <p>Pick a few options, then invite friends to vote. Use this same browser to cancel, reopen or delete your trip. Clearing site data removes those controls.</p>
    <label>Trip name<input maxLength={72} placeholder="Weekend on the slopes" value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Organizer name<input required maxLength={32} placeholder="First name or nickname" value={organizer} onChange={e=>setOrganizer(e.target.value)}/>
      <small>Everyone with the invite can see this name.</small>
    </label>
    <h3>Mountains · {mountains.length}/10</h3>
    <div className="hub-options">{resorts.map(r=>{
      const id=r.id??(sources as Record<string,string[]>)[r.name][0]
      const chosen=mountains.includes(id)
      return <button key={id} aria-pressed={chosen} disabled={!chosen&&mountains.length>=10}
        onClick={()=>setMountains(toggle(mountains,id))}>{r.name}</button>
    })}</div>
    <p>Save more resorts in Discover to include them here.</p>
    <h3>Trip dates</h3>
    <div className="hub-line">
      <label>Start date<input type="date" min={today()} max={today(365)} value={start} onChange={e=>{
        const next=e.target.value
        setStart(next)
        if(next>end)setEnd(next)
        setDays(undefined)
      }}/></label>
      <label>End date<input type="date" min={start||today()} max={today(365)} value={end}
        onChange={e=>{setEnd(e.target.value);setDays(undefined)}}/></label>
    </div>
    {!validRange?<p role="alert">Choose a valid trip range within the next year.</p>:<>
      <h3>Ski days to vote on · {days.length}/14</h3>
      <p>Choose up to 14 days. Deselect travel days to keep them out of the vote.</p>
      <div className="hub-options hub-dates">{dates.map(d=><button key={d} aria-pressed={days.includes(d)}
        disabled={!days.includes(d)&&days.length>=14} onClick={()=>setDays(toggle(days,d))}>{dateText(d)}</button>)}</div>
    </>}
    <button className="primary" disabled={busy||!title.trim()||!organizer.trim()||!days.length||!mountains.length} onClick={create}>{busy?'Creating…':'Create invite code'}</button>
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

function Comments({poll}:{poll:Poll}){
  const client=useQueryClient()
  const [name,setName]=useState(()=>readLocal('slope.ballot.'+poll.code,{name:''}).name)
  const [text,write]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function post(){
    setBusy(true)
    setError('')
    try{
      const next=await request(poll.code,{name,text},'POST')
      await client.cancelQueries({queryKey:['poll',poll.code]})
      client.setQueryData(['poll',poll.code],next)
      write('')
    }catch(e){setError(e instanceof PollError&&e.status===409?'This discussion is full.':(e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Trip comments · {poll.comments.length}</h2>
    <p>Discuss rides, lodging and plans. Anyone with the invite can read and post comments. Names are unverified.</p>
    <form onSubmit={e=>{e.preventDefault();void post()}}>
      <fieldset disabled={busy}>
        <label>Comment as<input value={name} maxLength={32} placeholder="First name or nickname" onChange={e=>setName(e.target.value)}/></label>
        <label>Comment<textarea rows={3} value={text} maxLength={500} placeholder="Who wants to carpool?" onChange={e=>write(e.target.value)}/></label>
        <div className="hub-line"><button className="primary" disabled={!name.trim()||!text.trim()}>{busy?'Posting…':'Post comment'}</button>
          <small>{text.length}/500</small></div>
      </fieldset>
      {error&&<p role="alert">{error}</p>}
    </form>
    <div aria-live="polite">{[...poll.comments].reverse().map((c,i)=><article key={poll.comments.length-i} className="hub-row">
      <strong>{c.name}</strong> · <small><time dateTime={c.at}>{new Date(c.at).toLocaleString()}</time></small>
      <p style={{whiteSpace:'pre-wrap'}}>{c.text}</p>
    </article>)}</div>
  </section>
}

function Results({poll,watch}:Pick<HubProps,'watch'>&{poll:Poll}){
  const [message,say]=useState('')
  if(poll.cancelled)return <section className="hub-panel" role="status">
    <div className="tag">Trip cancelled</div>
    <h2>{poll.title}</h2>
    <p>The organizer cancelled this trip. Voting and comments are closed. This invite will work again if the organizer reopens the trip.</p>
  </section>
  const url=location.origin+location.pathname+'#trip='+poll.code
  const best=combinations(poll)
  return <>
    <section className="hub-panel">
      <div className="tag">Group trip · {poll.code}</div>
      <h2>{poll.title}</h2>
      <strong>{dateText(poll.start)}{poll.start!==poll.end&&' – '+dateText(poll.end)}</strong>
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
    <CostEstimator poll={poll}/>
    <Comments poll={poll}/>
  </>
}

const money=(n:number)=>'$'+Math.round(n).toLocaleString()
const clamp=(v:string,min:number,max:number)=>Math.max(min,Math.min(max,Math.round(+v||0)))

// Let the field be empty while someone retypes it, instead of snapping to the minimum on each keystroke.
function NumberField({value,min,max,onChange}:{value:number;min:number;max:number;onChange:(n:number)=>void}){
  const [text,setText]=useState(String(value))
  useEffect(()=>setText(String(value)),[value])
  return <input type="number" min={min} max={max} value={text} onBlur={()=>setText(String(value))}
    onChange={e=>{
      setText(e.target.value)
      if(e.target.value.trim()!=='') onChange(clamp(e.target.value,min,max))
    }}/>
}

function CostEstimator({poll}:{poll:Poll}){
  const resorts=poll.mountains
  const [mountain,setMountain]=useState(()=>combinations(poll)[0].area.name)
  const [override,setPeople]=useState<number>()
  const people=override??Math.max(1,poll.votes.length)
  const [nights,setNights]=useState(()=>(Date.parse(poll.end)-Date.parse(poll.start))/86400000)
  const [days,setDays]=useState(poll.days.length)
  const [rental,setRental]=useState(true)
  const [lift,setLift]=useState(true)
  const [rates,setRates]=useState(()=>estimateFor(mountain))
  function chooseMountain(name:string){
    setMountain(name)
    setRates(estimateFor(name)) // refresh the estimates to the chosen resort
  }
  const cost=tripCost({people,nights,days,rental,lift,
    lodging:rates.lodging,liftRate:rates.lift,rentalRate:rates.rental})
  return <section className="hub-panel cost-estimator">
    <div className="tag">Budget</div>
    <h2>Trip cost estimate</h2>
    {poll&&<p>Starts with the top mountain, one person per ballot (minimum one), nights between trip dates and all proposed ski days. Adjust for your plans. Changes are private and reset when you leave.</p>}
    <p>Rough per-person and group totals. These are estimates — live Airbnb and lift prices can’t be pulled in, so adjust each figure to match the listings and tickets you actually book. Food, travel and parking aren’t included.</p>
    <div className="hub-line">
      <label>Mountain<select value={mountain} onChange={e=>chooseMountain(e.target.value)}>
        {resorts.map(r=><option key={r.name}>{r.name}</option>)}</select></label>
      <label>People<NumberField min={1} max={100} value={people} onChange={setPeople}/></label>
      <label>Nights<NumberField min={0} max={365} value={nights} onChange={setNights}/></label>
      <label>Ski days<NumberField min={0} max={30} value={days} onChange={setDays}/></label>
    </div>
    <h3>Which costs should we include?</h3>
    <p>Tap to include. Each is shown as an average per person.</p>
    <div className="hub-options">
      <button aria-pressed={rental} onClick={()=>setRental(!rental)}>Renting skis or a snowboard · {money(rates.rental)}/day</button>
      <button aria-pressed={lift} onClick={()=>setLift(!lift)}>Lift pass · {money(rates.lift)}/day</button>
    </div>
    <h3>Estimated prices · edit to match your trip</h3>
    <div className="hub-line">
      <label>Cabin / Airbnb per night<NumberField min={0} max={5000} value={rates.lodging}
        onChange={lodging=>setRates(r=>({...r,lodging}))}/></label>
      {rental&&<label>Rental per person / day<NumberField min={0} max={500} value={rates.rental}
        onChange={rental=>setRates(r=>({...r,rental}))}/></label>}
      {lift&&<label>Lift pass per person / day<NumberField min={0} max={1000} value={rates.lift}
        onChange={lift=>setRates(r=>({...r,lift}))}/></label>}
    </div>
    <div className="cost-summary">
      <div className="cost-head">
        <div><small>Average per person</small><b>{money(cost.perPerson)}</b></div>
        <div><small>Trip total · {people} {people===1?'person':'people'}</small><b>{money(cost.total)}</b></div>
      </div>
      <dl className="cost-lines">
        <div><dt>Cabin / Airbnb · {nights} {nights===1?'night':'nights'}</dt>
          <dd>{money(cost.lodgingTotal)} total · {money(cost.lodgingPer)}/person</dd></div>
        {rental&&<div><dt>Gear rental · {days} {days===1?'day':'days'}</dt><dd>{money(cost.rentalPer)}/person</dd></div>}
        {lift&&<div><dt>Lift pass · {days} {days===1?'day':'days'}</dt><dd>{money(cost.liftPer)}/person</dd></div>}
      </dl>
    </div>
    <p>Lodging splits evenly across your group; rentals and lift passes are counted per person.</p>
  </section>
}

export default function GroupTrips({watch}:HubProps){
  const [code,setCode]=useState(()=>location.hash.startsWith('#trip=')&&valid(invite())?invite():'')
  const [input,type]=useState('')
  const recent=readLocal<string[]>(recentKey,[])
  const poll=useQuery({queryKey:['poll',code],enabled:!!code,queryFn:()=>request(code),refetchInterval:10000,retry:false})
  const client=useQueryClient()
  const owns=!!code&&!!readLocal<string>(ownerKey(code),'')
  const [managing,setManaging]=useState(false)
  const [manageError,setManageError]=useState('')
  const [draft,setDraft]=useState<string|null>(null)
  function join(id:string){
    setDraft(null)
    history.replaceState(history.state,'',location.pathname+location.search+(id?'#trip='+id:''))
    setManageError('')
    setCode(id)
  }
  async function changeStatus(cancelled:boolean){
    const question=cancelled?'Cancel this trip for everyone? Votes and comments will be kept so you can reopen it.':'Reopen voting and comments for everyone with the original link?'
    if(window.confirm(question))await updateTrip({cancelled})
  }
  async function updateTrip(change:{organizer:string}|{cancelled:boolean}){
    setManaging(true)
    setManageError('')
    try{
      const updated=await request(code,{token:readLocal<string>(ownerKey(code),''),...change},'PATCH')
      await client.cancelQueries({queryKey:['poll',code]})
      client.setQueryData(['poll',code],updated)
      setDraft(null)
    }catch(e){setManageError((e as Error).message)}
    finally{setManaging(false)}
  }
  async function removeTrip(){
    if(!window.confirm('Permanently delete this trip, votes and comments for everyone? This can’t be undone.')) return
    setManaging(true)
    setManageError('')
    try{
      await request(code,{token:readLocal<string>(ownerKey(code),'')},'DELETE')
      storeLocal(ownerKey(code),null)
      storeLocal(recentKey,readLocal<string[]>(recentKey,[]).filter(c=>c!==code))
      client.removeQueries({queryKey:['poll',code]})
      join('')
    }catch(e){setManageError((e as Error).message)}
    finally{setManaging(false)}
  }
  useEffect(()=>{
    if(poll.data&&!poll.error) storeLocal(recentKey,[code,...readLocal<string[]>(recentKey,[]).filter(c=>c!==code)].slice(0,6))
  },[code,poll.data,poll.error])
  if(code)return <>
    <div className="trip-toolbar">
      <button className="location" disabled={managing} onClick={()=>join('')}>← All group trips</button>
      {owns&&poll.data&&!poll.error&&<div className="organizer-actions">
        <button className="location" disabled={managing} onClick={()=>changeStatus(!poll.data.cancelled)}>
          {poll.data.cancelled?'Reopen trip':'Cancel trip'}
        </button>
        <button className="location" disabled={managing} onClick={removeTrip}><Trash2/> Delete trip</button>
      </div>}
      {poll.data&&!poll.error&&(owns||poll.data.organizer)&&<div className="trip-organizer">
        <UserRound aria-hidden="true"/>
        <div><span className="tag">Organizer</span>
          {poll.data.organizer&&<strong>{poll.data.organizer}</strong>}
        </div>
        {owns&&<button aria-label={poll.data.organizer?'Edit organizer name':'Add organizer name'}
          aria-expanded={draft!==null} disabled={managing}
          onClick={()=>{setManageError('');setDraft(draft===null?poll.data.organizer??'':null)}}>
          {poll.data.organizer?<Pencil size={16}/>:'Add name'}
        </button>}
      </div>}
    </div>
    {owns&&poll.data&&!poll.error&&draft!==null&&<form className="hub-panel organizer-edit"
      onSubmit={e=>{e.preventDefault();void updateTrip({organizer:draft.trim()})}}>
      <div className="hub-line">
        <label>Organizer name<input required autoFocus maxLength={32} value={draft}
          disabled={managing} onChange={e=>setDraft(e.target.value)} placeholder="First name or nickname"/></label>
        <button className="primary" disabled={managing||!draft.trim()}>Save name</button>
        <button type="button" className="location" disabled={managing} onClick={()=>{setDraft(null);setManageError('')}}>Discard</button>
      </div>
      <small>Everyone with the invite can see this name.</small>
    </form>}
    {manageError&&<p role="alert">{manageError}</p>}
    {poll.isPending&&<p>Opening trip…</p>}
    {poll.error&&<p role="alert">{poll.error.message} <button onClick={()=>poll.refetch()}>Retry</button></p>}
    {poll.data&&!(poll.error instanceof PollError&&poll.error.status===404)&&<Results key={code} poll={poll.data} watch={watch}/>}
  </>
  return <>
    <div className="hub-grid">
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

  </>
}
