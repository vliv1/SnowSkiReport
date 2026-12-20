import {useState} from 'react'
import {normalizeEmail,validOrganizerPassword} from './tripTools'
import {PasswordFields} from './TripAccess'

export function RecoveryEmail({email,setEmail,optional=false}:{
  email:string;setEmail:(value:string)=>void;optional?:boolean
}){
  return <label>Recovery email{optional?' (optional)':''}
    <input type="email" required={!optional} autoComplete="email" maxLength={254} placeholder="you@example.com"
      value={email} onChange={e=>setEmail(e.target.value)}/>
    <small>Private to the organizer. Double-check the address. You’ll need it to reset this trip’s password.</small>
  </label>
}

export function AddRecovery({save}:{save:(email:string)=>Promise<void>}){
  const [email,setEmail]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  return <details className="hub-panel">
    <summary>Add recovery email</summary>
    <form onSubmit={async e=>{
      e.preventDefault()
      setBusy(true)
      try{await save(email)}catch{setError('Could not add this address. Refresh the trip and try again.')}
      finally{setBusy(false)}
    }}>
      <RecoveryEmail {...{email,setEmail}}/>
      <button className="primary" disabled={busy||!normalizeEmail(email)}>Save recovery email</button>
      {error&&<p role="alert">{error}</p>}
    </form>
  </details>
}

export function TripRecovery({code,done}:{code:string;done:(changed:boolean)=>void}){
  const [email,setEmail]=useState('')
  const [pin,setPin]=useState('')
  const [sent,setSent]=useState(false)
  const [password,change]=useState('')
  const [confirm,repeat]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function send(reset:boolean){
    setBusy(true)
    setError('')
    try{
      const response=await fetch('/api/trips/'+code+'/recovery',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(reset?{action:'reset',email,pin,password}:{action:'request',email})
      })
      if(!response.ok){
        setError(response.status===429?'Too many attempts. Try again in a minute.':
          response.status===403?'Incorrect or expired code. Check your email or request another code.':
          'Email recovery is unavailable. Please try again later.')
      }else if(reset)done(true)
      else{setSent(true);setPin('')}
    }catch{setError('Connection failed. Try again.')}
    finally{setBusy(false)}
  }
  return <form className="hub-panel" onSubmit={e=>{e.preventDefault();void send(sent)}}>
    <h2>Reset organizer password</h2>
    <fieldset disabled={busy}>
      {!sent?<><p>Enter the recovery email saved for this trip. Guests don’t need a password.</p>
        <RecoveryEmail {...{email,setEmail}}/></>:<>
        <p role="status">If the address matches, look for an eight-digit code from help@carvebound.com. It expires in 15 minutes. Check spam too.</p>
        <label>Reset code<input inputMode="numeric" autoComplete="one-time-code" maxLength={8} required
          value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,''))}/></label>
        <PasswordFields {...{password,change,confirm,repeat}}/>
        {confirm&&password!==confirm&&<p role="alert">Passwords must match.</p>}
        <p>Resetting signs out all organizer devices, including the original browser.</p>
      </>}
      <div className="hub-line">
        <button className="primary" disabled={!normalizeEmail(email)||(sent&&(pin.length!==8||!validOrganizerPassword(password)||password!==confirm))}>
          {busy?'Working…':sent?'Reset password':'Send reset code'}
        </button>
        {sent&&<button type="button" className="location" onClick={()=>{setSent(false);setError('')}}>Change email or resend after 1 minute</button>}
        <button type="button" className="location" onClick={()=>done(false)}>Back to sign-in</button>
      </div>
    </fieldset>
    {error&&<p role="alert">{error}</p>}
  </form>
}
