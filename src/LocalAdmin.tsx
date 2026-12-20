import {useEffect,useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'
import type {Access} from './TripAccess'

type Trip={code:string;title:string;organizer_name:string|null;cancelled:boolean;expired:boolean;end_date:string}
type Action='cancel'|'reopen'|'delete'

async function adminRequest(action:string,token?:string,params={}){
  const response=await fetch('/api/local-admin',{
    method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify({action,...params})
  })
  if(!response.ok)throw Error(response.status===429?'Too many attempts. Try again in a minute.':
    response.status===403?'Check the local admin credentials.':response.status===401?'Session expired. Sign in again.':
    response.status===404?'Trip no longer available. Refresh the list.':'Admin unavailable. Try again.')
  return response.json()
}

export function LocalAdmin(){
  const client=useQueryClient()
  const [session,setSession]=useState<Access>()
  const [trips,list]=useState<Trip[]>()
  const [pending,ask]=useState<{trip:Trip;action:Action}>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  function clear(){
    setSession(undefined);list(undefined);ask(undefined);setError('')
  }
  useEffect(()=>{
    if(!session)return
    const timer=setTimeout(clear,Math.max(0,session.expires-Date.now()))
    return ()=>clearTimeout(timer)
  },[session])
  async function run(job:()=>Promise<void>){
    setBusy(true);setError('')
    try{await job()}catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  async function refresh(auth:Access){
    const rows=await adminRequest('list',auth.token)
    if(auth.expires>Date.now())list(rows)
    ask(undefined)
  }
  return <details className="hub-panel admin-local">
    <summary>Local admin · testing only</summary>
    {!session?<form onSubmit={e=>{
      e.preventDefault()
      const data=new FormData(e.currentTarget)
      e.currentTarget.reset()
      void run(async()=>{
        const auth:Access=await adminRequest('login',undefined,Object.fromEntries(data))
        list(undefined)
        setSession(auth)
        await refresh(auth)
      })
    }}>
      <div className="hub-line">
        <label>Username<input name="username" required autoComplete="username"/></label>
        <label>Admin password<input name="password" type="password" required autoComplete="current-password"/></label>
        <button disabled={busy} className="primary">Sign in as admin</button>
      </div>
    </form>:<>
      <p><span role="status">{trips?trips.length+(trips.length===1?' trip':' trips'):busy?'Loading trips…':'List unavailable'}</span> · Changes affect everyone, including guests on the live site.</p>
      <div className="hub-line">
        <button className="location" disabled={busy} onClick={()=>run(()=>refresh(session))}>Refresh list</button>
        <button className="location" disabled={busy} onClick={()=>run(async()=>{
          try{await adminRequest('logout',session.token)}finally{clear()}
        })}>Sign out</button>
      </div>
      {trips?.map(trip=><article className="hub-row" key={trip.code}>
        <strong>{trip.title}</strong> · {trip.organizer_name} · {trip.code}
        <p>{trip.expired?'Expired':trip.cancelled?'Cancelled':'Active'} · Ends {trip.end_date}</p>
        {pending?.trip.code===trip.code?<div role="alertdialog" aria-label="Confirm admin action">
          <p>{pending.action==='delete'?'Permanently delete this trip, comments and votes for everyone? This cannot be undone.':
            pending.action==='cancel'?'Cancel this trip for everyone?':'Reopen this trip for everyone?'}</p>
          <div className="hub-line">
            <button className={'primary'+(pending.action==='delete'?' danger':'')} disabled={busy} onClick={()=>run(async()=>{
              await adminRequest(pending.action,session.token,{code:trip.code})
              client.removeQueries({queryKey:['poll',trip.code]})
              ask(undefined)
              await refresh(session)
            })}>Confirm {pending.action}</button>
            <button className="location" disabled={busy} onClick={()=>ask(undefined)}>Never mind</button>
          </div>
        </div>:<div className="hub-line">
          {!trip.expired&&<button className="location" disabled={busy} onClick={()=>ask({trip,action:trip.cancelled?'reopen':'cancel'})}>
            {trip.cancelled?'Reopen trip':'Cancel trip'}
          </button>}
          <button className="location" disabled={busy} onClick={()=>ask({trip,action:'delete'})}>Delete trip</button>
        </div>}
      </article>)}
    </>}
    {error&&<p role="alert">{error}</p>}
  </details>
}
