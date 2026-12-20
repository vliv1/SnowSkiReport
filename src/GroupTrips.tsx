/// <reference types="vite/client" />
import {TripDateInput} from './TripDateInput'
import {OrganizerAccess,PasswordFields,organizerRequest,type Access} from './TripAccess'
import {RecoveryEmail,AddRecovery,TripRecovery} from './TripRecovery'
import {LocalAdmin} from './LocalAdmin'
import {useEffect,useState} from 'react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {CalendarPlus,Copy,Pencil,Trash2,UserRound,Users} from 'lucide-react'
import {downloadIcs} from './ics'
import {useResorts} from './ActiveResorts'
import {toResort} from './directory'
import sources from './sources.json'
import {normalizeEmail,validOrganizerPassword,combinations,confirmedCount,dateText,today,readLocal,storeLocal,type Poll,type Vote,type HubProps} from './tripTools'
import {TripCosts} from './TripCosts'
import {Stays} from './Stays'
import {StayFields,readStay,stayDraft,type SaveStay} from './TripLodging'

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
  const options=resorts.map(r=>({id:r.id??(sources as Record<string,string[]>)[r.name][0],name:r.name}))
  const [title,setTitle]=useState('Weekend on the slopes')
  const [email,setEmail]=useState('')
  const [password,change]=useState('')
  const [confirm,repeat]=useState('')
  const [organizer,setOrganizer]=useState('')
  const [mountains,setMountains]=useState<string[]>([])
  const [found,setFound]=useState(false)
  const [stay,editStay]=useState(()=>stayDraft())
  const lodging=found?readStay(stay):null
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
      const poll=await request('',{title,organizer,mountains,days,start,end,owner,lodging,password,email:normalizeEmail(email)})
      storeLocal(ownerKey(poll.code),owner)
      client.setQueryData(['poll',poll.code],poll)
      join(poll.code)
    }catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Plan a group trip</h2>
    <p>Pick a few options, then invite friends to vote. This browser keeps organizer controls. Use your private password to sign in on another device.</p>
    <label>Trip name<input maxLength={72} placeholder="Weekend on the slopes" value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Organizer name<input required maxLength={32} placeholder="First name or nickname" value={organizer} onChange={e=>setOrganizer(e.target.value)}/>
      <small>Everyone with the invite can see this name.</small>
    </label>
    <RecoveryEmail {...{email,setEmail}} optional/>
    <PasswordFields {...{password,change,confirm,repeat}}/>
    <h3>Mountains · {mountains.length}/10</h3>
    <div className="hub-options">{options.map(({id,name})=>{
      const chosen=mountains.includes(id)
      return <button key={id} aria-pressed={chosen} disabled={!chosen&&mountains.length>=10}
        onClick={()=>{
          if(stay.mountainId===id)editStay({...stay,mountainId:''})
          setMountains(toggle(mountains,id))
        }}>{name}</button>
    })}</div>
    <p>Save more resorts in Discover to include them here.</p>
    <h3>Trip dates</h3>
    <div className="field-row">
      <label>Start date<TripDateInput min={today()} max={today(365)} value={start} onChange={e=>{
        const next=e.target.value
        setStart(next)
        if(next>end)setEnd(next)
        setDays(undefined)
      }}/></label>
      <label>End date<TripDateInput min={start||today()} max={today(365)} value={end}
        onChange={e=>{setEnd(e.target.value);setDays(undefined)}}/></label>
    </div>
    {!validRange?<p role="alert">Choose a valid trip range within the next year.</p>:<>
      <h3>Ski days to vote on · {days.length}/14</h3>
      <p>Choose up to 14 days. Deselect travel days to keep them out of the vote.</p>
      <div className="hub-options hub-dates">{dates.map(d=><button key={d} aria-pressed={days.includes(d)}
        disabled={!days.includes(d)&&days.length>=14} onClick={()=>setDays(toggle(days,d))}>{dateText(d)}</button>)}</div>
    </>}
    <section className="trip-stay" aria-label="Lodging options">
      <div className="stay-title">Already found a rental?</div>
      <div className="hub-options">
        <button aria-pressed={!found} onClick={()=>setFound(false)}>Not yet</button>
        <button aria-pressed={found} onClick={()=>setFound(true)}>Yes, add the cost</button>
      </div>
      {found?<StayFields draft={stay} change={editStay} mountains={options.filter(r=>mountains.includes(r.id))}/>:<small>You can add the cost later in the trip budget.</small>}
    </section>
    {(() => {
      const missing=!title.trim()?'Add a trip name.':!organizer.trim()?'Add an organizer name so people know who invited them.'
        :email.trim()&&!normalizeEmail(email)?'Check your recovery email address.'
        :!validOrganizerPassword(password)?'Use at least 4 characters including a letter and a number.'
        :password!==confirm?'Confirm your organizer password. Both entries must match.'
        :!mountains.length?'Pick at least one mountain.':!days.length?'Choose at least one ski day.'
        :found&&!lodging?'Add the rental cost, or switch to “Not yet”.':''
      return <>
        <button className="primary" disabled={busy||!!missing} onClick={create}>{busy?'Creating…':'Create invite code'}</button>
        {missing&&!busy&&<small className="hub-hint" role="status">{missing}</small>}
      </>
    })()}
    {error&&<p role="alert">{error}</p>}
  </section>
}

const responses={yes:'Yes',maybe:'Maybe',no:'No'} as const

function Ballot({poll,organizer}:{poll:Poll;organizer?:string}){
  const key='slope.ballot.'+poll.code
  const [vote,edit]=useState(()=>readLocal<Vote>(key,{name:organizer??'',mountains:[],days:[]}))
  const [message,say]=useState('')
  const [busy,setBusy]=useState(false)
  const client=useQueryClient()
  const incomplete=vote.rsvp!=='no'&&Boolean(vote.mountains.length)!==Boolean(vote.days.length)
  function update(changes:Partial<Vote>){edit({...vote,...changes});say('')}
  async function save(){
    setBusy(true)
    try{
      const token=readLocal<string>(key+'.token','')||Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
      if(!storeLocal(key+'.token',token)) throw Error('Enable browser storage to vote and edit your choices.')
      const response=vote.rsvp==='no'?{...vote,mountains:[],days:[]}:vote
      const result=await request(poll.code,{...response,token})
      await client.cancelQueries({queryKey:['poll',poll.code]})
      client.setQueryData(['poll',poll.code],result)
      storeLocal(key,response)
      say('RSVP saved. You can change your answer here before the poll expires.')
    }catch(e){say((e as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="hub-panel">
    <h2>Your vote</h2>
    <p>Anyone with the invite can see names and choices. One editable ballot per browser. Use a first name or nickname.</p>
    <fieldset disabled={busy}>
      <label>Display name<input maxLength={32} value={vote.name} onChange={e=>update({name:e.target.value})}/></label>
      <h3>Are you coming?</h3>
      <div className="hub-options" role="group" aria-label="Are you coming?">
        {(Object.keys(responses) as (keyof typeof responses)[]).map(rsvp=>
          <button key={rsvp} aria-pressed={vote.rsvp===rsvp} onClick={()=>update({rsvp})}>{responses[rsvp]}</button>)}
      </div>
      <p>Only a saved Yes counts toward the lodging split.{organizer&&' Save your own Yes to include yourself as organizer.'}</p>
      {vote.rsvp==='no'?<p>Saving No removes your mountain and date votes.</p>:<>
        <h3>Where can you go?</h3>
        <div className="hub-options">{poll.mountains.map(m=><button key={m.id} aria-pressed={vote.mountains.includes(m.id)}
          onClick={()=>update({mountains:toggle(vote.mountains,m.id)})}>{m.name} · {poll.votes.filter(v=>v.mountains.includes(m.id)).length}</button>)}</div>
        <h3>Which days work?</h3>
        <div className="hub-options">{poll.days.map(d=><button key={d} aria-pressed={vote.days.includes(d)}
          onClick={()=>update({days:toggle(vote.days,d)})}>{dateText(d)} · {poll.votes.filter(v=>v.days.includes(d)).length}</button>)}</div>
        <p>{incomplete?'Pick at least one mountain and one day, or clear both to RSVP only.':'Voting is optional. Each selected date counts for every mountain you pick.'}</p>
      </>}
      <button className="primary" disabled={!vote.name.trim()||!vote.rsvp||incomplete} onClick={save}>
        {busy?'Saving…':vote.rsvp!=='no'&&vote.mountains.length?'Save RSVP and vote':'Save RSVP'}
      </button>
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
    <div aria-live="polite" className="trip-scroll">{[...poll.comments].reverse().map((c,i)=><article key={poll.comments.length-i} className="hub-row">
      <strong>{c.name}</strong> · <small><time dateTime={c.at}>{new Date(c.at).toLocaleString()}</time></small>
      <p style={{whiteSpace:'pre-wrap'}}>{c.text}</p>
    </article>)}</div>
  </section>
}

function Results({poll,watch,saveStay}:Pick<HubProps,'watch'>&{poll:Poll;saveStay?:SaveStay}){
  const [message,say]=useState('')
  if(poll.cancelled)return <section className="hub-panel" role="status">
    <div className="tag">Trip cancelled</div>
    <h2>{poll.title}</h2>
    <p>The organizer cancelled this trip. Voting and comments are closed. This invite will work again if the organizer reopens the trip.</p>
  </section>
  const url=(import.meta.env.DEV?location.origin+location.pathname:'https://www.carvebound.com/')+'#trip='+poll.code
  const best=combinations(poll)
  const voters=poll.votes.filter(v=>v.mountains.length).length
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
      <p>Share only the link or code. Anyone with it can see trip details. Keep your organizer password private.</p>
    </section>
    <div className="hub-grid">
      <div className="trip-stack">
        <Ballot poll={poll} organizer={saveStay?poll.organizer??undefined:undefined}/>
        {poll.votes.length>0&&<section className="hub-panel">
          <div className="tag">{confirmedCount(poll.votes)} confirmed · {poll.votes.length} {poll.votes.length===1?'response':'responses'}</div>
          <h2>Who’s in?</h2>
          <div className="trip-scroll">{poll.votes.map((v,i)=><div className="hub-row" key={i}>
            <strong>{v.name}</strong> · {v.rsvp?responses[v.rsvp]:'Awaiting RSVP'}
            {v.mountains.length>0&&<>
              <p>{poll.mountains.filter(m=>v.mountains.includes(m.id)).map(m=>m.name).join(', ')}</p>
              <p>{v.days.map(dateText).join(' · ')}</p>
            </>}
          </div>)}</div>
        </section>}
      </div>
      <div className="trip-stack">
        <section className="hub-panel">
          <div className="tag">{voters} {voters===1?'vote':'votes'} · refreshes every 10s</div>
          <h2>Best matches</h2>
          {!best[0].count?<p>Vote to see which mountain and day work for the most people.</p>:
            <div className="trip-scroll">{best.filter(x=>x.count===best[0].count).map(({area,date,count})=><div className="hub-row" key={area.id+date}>
              <strong>{area.name} · {count}/{voters}</strong>
              <p>{dateText(date)}</p>
              {date>=today()&&<div className="hub-line">
                <button className="location" onClick={()=>watch({resort:toResort(area),date,buffer:30,maxMinutes:300})}>Watch this trip</button>
                <button className="location" onClick={()=>downloadIcs({title:poll.title+' · '+area.name,date,
                  location:area.name+', '+area.region,description:'Group trip on Carvebound · '+url})}><CalendarPlus size={15}/> Add to calendar</button>
              </div>}
            </div>)}</div>}
        </section>
        <Comments poll={poll}/>
      </div>
    </div>
    <TripCosts key={poll.code} poll={poll} saveStay={saveStay}/>
    <Stays key={'stays'+poll.code} heading="Find a place to stay"
      places={best[0].count?[...new Map([best[0].area,...poll.mountains].map(m=>[m.id,m])).values()]:poll.mountains}
      start={poll.start>=today()?poll.start:undefined} end={poll.start>=today()?poll.end:undefined}
      guests={confirmedCount(poll.votes)||poll.votes.length||2}/>
  </>
}

export default function GroupTrips({watch}:HubProps){
  const [code,setCode]=useState(()=>location.hash.startsWith('#trip=')&&valid(invite())?invite():'')
  const [input,type]=useState('')
  const recent=readLocal<string[]>(recentKey,[])
  const poll=useQuery({queryKey:['poll',code],enabled:!!code,queryFn:()=>request(code),refetchInterval:10000,retry:false})
  const client=useQueryClient()
  const [session,setSession]=useState<(Access & {code:string})>()
  const [recovering,recover]=useState(false)
  const [resetNotice,notice]=useState(false)
  const access=session?.code===code&&session.version===poll.data?.accessVersion?session:undefined
  const token=access?.token||(poll.data?.accessVersion?'':readLocal<string>(ownerKey(code),''))
  const owns=!!code&&!!token
  useEffect(()=>{
    if(!session)return
    const timer=setTimeout(()=>{setSession(undefined);setDraft(null);setPending('')},Math.max(0,session.expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[session])
  const [managing,setManaging]=useState(false)
  const [manageError,setManageError]=useState('')
  const [draft,setDraft]=useState<string|null>(null)
  const [pending,setPending]=useState<''|'delete'|'cancel'|'reopen'>('')
  // Drop the #trip hash when leaving group trips so a copied URL never points at a closed trip.
  useEffect(()=>()=>{
    if(location.hash.startsWith('#trip=')) history.replaceState(history.state,'',location.pathname+location.search)
  },[])
  function join(id:string){
    recover(false);notice(false)
    setSession(undefined)
    setDraft(null)
    setPending('')
    history.replaceState(history.state,'',location.pathname+location.search+(id?'#trip='+id:''))
    setManageError('')
    setCode(id)
    window.scrollTo({top:0,behavior:'instant'})
  }
  async function patchTrip(change:{organizer:string}|{cancelled:boolean}|{lodging:Poll['lodging']}|{password:string}|{email:string}){
    const updated=await request(code,{token,...change},'PATCH')
    await client.cancelQueries({queryKey:['poll',code]})
    client.setQueryData(['poll',code],updated)
  }
  async function confirmPending(){
    const action=pending
    if(action==='delete')await removeTrip()
    else if(action)await updateTrip({cancelled:action==='cancel'})
    setPending('')
  }
  async function updateTrip(change:{organizer:string}|{cancelled:boolean}){
    setManaging(true)
    setManageError('')
    try{
      await patchTrip(change)
      setDraft(null)
    }catch(e){setManageError((e as Error).message)}
    finally{setManaging(false)}
  }
  async function removeTrip(){
    setManaging(true)
    setManageError('')
    try{
      await request(code,{token},'DELETE')
      storeLocal(ownerKey(code),null)
      storeLocal(recentKey,readLocal<string[]>(recentKey,[]).filter(c=>c!==code))
      client.removeQueries({queryKey:['poll',code]})
      join('')
    }catch(e){setManageError((e as Error).message)}
    finally{setManaging(false)}
  }
  useEffect(()=>{
    const others=readLocal<string[]>(recentKey,[]).filter(c=>c!==code)
    if(poll.data&&!poll.error) storeLocal(recentKey,[code,...others].slice(0,6))
    if(poll.error instanceof PollError&&poll.error.status===404) storeLocal(recentKey,others)
  },[code,poll.data,poll.error])
  if(code)return <>
    <div className="trip-toolbar">
      <button className="location" disabled={managing} onClick={()=>join('')}>← All group trips</button>
      {owns&&poll.data&&!poll.error&&<div className="organizer-actions">
        <button className="location" disabled={managing} aria-expanded={!!pending} onClick={()=>setPending(poll.data.cancelled?'reopen':'cancel')}>
          {poll.data.cancelled?'Reopen trip':'Cancel trip'}
        </button>
        <button className="location" disabled={managing} aria-expanded={pending==='delete'} onClick={()=>setPending('delete')}><Trash2/> Delete trip</button>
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
    {owns&&poll.data?.hasPassword&&!poll.error&&(poll.data.hasRecovery?<small>Recovery email saved</small>:
      <AddRecovery save={email=>patchTrip({email})}/>)}
    {resetNotice&&!owns&&<p role="status">Password changed. Sign in with your new password.</p>}
    {recovering?<TripRecovery code={code} done={changed=>{
      recover(false)
      if(changed){notice(true);void poll.refetch()}
    }}/>:poll.data&&!poll.error&&(!owns&&poll.data.hasPassword||owns&&!poll.data.hasPassword)&&
      <OrganizerAccess key={code} setup={owns} forgot={poll.data.hasRecovery?()=>{notice(false);recover(true)}:undefined} submit={async password=>{
        if(owns)await patchTrip({password})
        else {setSession({...await organizerRequest(code,{password}),code});notice(false)}
      }}/>}
    {access&&<button className="location" onClick={()=>{
      setSession(undefined);setDraft(null);setPending('')
      void organizerRequest(code,{logout:true,token}).catch(()=>setManageError('Signed out locally. The server session will expire automatically.'))
    }}>Sign out as organizer</button>}
    {owns&&poll.data&&!poll.error&&pending&&<div className="hub-panel trip-confirm" role="alertdialog" aria-label="Confirm change">
      <p>{pending==='delete'?'Permanently delete this trip, votes and comments for everyone? This can’t be undone.'
        :pending==='cancel'?'Cancel this trip for everyone? Votes and comments are kept so you can reopen it later.'
        :'Reopen voting and comments for everyone with the original link?'}</p>
      <div className="hub-line">
        <button className={pending==='delete'?'primary danger':'primary'} disabled={managing} onClick={()=>void confirmPending()}>
          {managing?'Working…':pending==='delete'?'Delete trip':pending==='cancel'?'Cancel trip':'Reopen trip'}
        </button>
        <button type="button" className="location" disabled={managing} onClick={()=>setPending('')}>Never mind</button>
      </div>
    </div>}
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
    {poll.data&&!(poll.error instanceof PollError&&poll.error.status===404)&&<Results key={code} poll={poll.data} watch={watch} saveStay={owns?lodging=>patchTrip({lodging}):undefined}/>}
  </>
  return <>
    {import.meta.env.DEV&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&<LocalAdmin/>}
    <div className="hub-grid group-entry">
      <Create join={join}/>
      <section className="hub-panel join-trip">
        <div className="tag">Already invited?</div><h2>Join a trip</h2>
        <form onSubmit={e=>{e.preventDefault();if(valid(input)) join(input)}}>
          <label>Invite code<input value={input} placeholder="12 characters" onChange={e=>type(e.target.value.trim().toUpperCase())}/></label>
          <button className="primary" disabled={!valid(input)}><Users/> Join trip</button>
        </form>
        {recent.length>0&&<><h3>Recent trips on this device</h3>
          <div className="hub-options">{recent.map(c=><button key={c} onClick={()=>join(c)}>{c}</button>)}</div></>}
      </section>
    </div>

  </>
}
