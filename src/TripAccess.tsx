import {useState} from 'react'
import {validOrganizerPassword} from './tripTools'

export type Access={token:string;expires:number;version?:number}

export function PasswordFields({password,change,confirm,repeat}:{
  password:string;change:(s:string)=>void;confirm:string;repeat:(s:string)=>void
}){
  return <>
    <div className="hub-line">
      <label>Organizer password<input type="password" required maxLength={128} autoComplete="new-password"
        value={password} onChange={e=>change(e.target.value)}/></label>
      <label>Confirm password<input type="password" required maxLength={128} autoComplete="new-password"
        value={confirm} onChange={e=>repeat(e.target.value)}/></label>
    </div>
    <small>Use at least 4 characters with a letter and a number. Choose a longer, unique password to manage this trip on another device. Guests only need the invite.</small>
  </>
}

export function OrganizerAccess({setup,submit,forgot}:{setup:boolean;forgot?:()=>void;submit:(password:string)=>Promise<void>}){
  const [open,setOpen]=useState(false)
  const [password,change]=useState('')
  const [confirm,repeat]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const title=setup?'Set organizer password':'Organizer sign-in'
  if(!open)return <button className="location" onClick={()=>setOpen(true)}>{title}</button>
  return <form className="hub-panel" onSubmit={async e=>{
    e.preventDefault()
    setBusy(true)
    setError('')
    try{await submit(password);setOpen(false);change('');repeat('')}
    catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }}>
    <h2>{title}</h2>
    {setup?<PasswordFields {...{password,change,confirm,repeat}}/>:<>
      <p>Unlock controls for one hour on this device. Guests can RSVP below without signing in.</p>
      <label>Organizer password<input autoFocus type="password" autoComplete="current-password" required maxLength={128}
        value={password} onChange={e=>change(e.target.value)}/></label>
    </>}
    {!setup&&(forgot?<button type="button" className="location" onClick={forgot}>Forgot password?</button>:
      <p>No recovery email was saved. Use the original organizer browser to add one.</p>)}
    {setup&&confirm&&confirm!==password&&<p role="alert">Passwords must match.</p>}
    {error&&<p role="alert">{error}</p>}
    <div className="hub-line">
      <button className="primary" disabled={busy||!password||(setup&&(!validOrganizerPassword(password)||password!==confirm))}>
        {busy?'Checking…':setup?'Save password':'Unlock controls'}
      </button>
      <button type="button" className="location" disabled={busy} onClick={()=>{setOpen(false);change('');repeat('');setError('')}}>Close</button>
    </div>
  </form>
}

export async function organizerRequest(code:string,body:{password:string}|{logout:true;token:string}):Promise<Access>{
  const response=await fetch('/api/trips/'+code+'/organizer',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!response.ok)throw Error(response.status===429?'Too many attempts. Try again in a minute.':
    response.status===403?'Incorrect organizer password.':'Organizer controls are unavailable. Try again.')
  return response.json()
}
