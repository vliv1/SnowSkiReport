import {resetEmail} from './resetEmail.mjs'
import {createHash,randomInt,randomBytes} from 'node:crypto'
import {allowLogin,hashPassword,verifyPassword} from './access.mjs'
import {validOrganizerPassword,normalizeEmail} from '../src/tripTools.ts'

export function emailHash(code,email){
  const address=normalizeEmail(email)
  if(!address)throw new TypeError('Invalid poll input')
  return createHash('sha256').update(code+'|'+address).digest('hex')
}

export async function sendReset(email,code,pin,apiKey,send=fetch,options={}){
  const response=await send('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(10000),
    headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
    body:JSON.stringify({
      from:'Carvebound <help@carvebound.com>',to:[email],
      ...resetEmail(code,pin,options)
    })
  })
  if(!response.ok)throw Error('Resend rejected the request ('+response.status+')')
  return response.json()
}

export async function requestReset(sql,poll,email,apiKey,send=sendReset){
  const address=normalizeEmail(email)
  if(!address||!poll.organizer_password_hash||emailHash(poll.code,address)!==poll.recovery_email_hash)return
  const pin=String(randomInt(100000000)).padStart(8,'0')
  const hash=await hashPassword(pin)
  const [issued]=await sql`UPDATE trip_polls SET reset_hash=${hash},reset_sent_at=now(),reset_attempts=0
    WHERE code=${poll.code} AND recovery_email_hash=${poll.recovery_email_hash}
    AND access_version=${poll.access_version} AND expires_at>now()
    AND (reset_sent_at IS NULL OR reset_sent_at<=now()-interval '60 seconds') RETURNING code`
  if(issued)await send(address,poll.code,pin,apiKey)
}

export async function recover(sql,poll,body,reply){
  const {code}=poll
  if(body?.action==='request'){
    if(!process.env.RESEND_API_KEY)return reply(503,null)
    if(!normalizeEmail(body.email))return reply(400,null)
    if(!allowLogin('request:'+code))return reply(429,null)
    // Return the same response before checking for a match or contacting Resend.
    void requestReset(sql,poll,body.email,process.env.RESEND_API_KEY)
      .catch(()=>console.error('Carvebound recovery email failed. Check Resend and database configuration.'))
    return reply(202,{accepted:true})
  }
  if(body?.action!=='reset'||typeof body.pin!=='string'||!/^\d{8}$/.test(body.pin)||
    !validOrganizerPassword(body.password)||!normalizeEmail(body.email))return reply(400,null)
  if(!allowLogin('reset:'+code))return reply(429,null)
  // Reserve an attempt atomically so concurrent submissions cannot skip the limit.
  const [attempt]=await sql`UPDATE trip_polls SET reset_attempts=reset_attempts+1
    WHERE code=${code} AND recovery_email_hash=${emailHash(code,body.email)} AND expires_at>now()
    AND reset_hash IS NOT NULL AND reset_attempts<5 AND reset_sent_at>now()-interval '15 minutes'
    RETURNING reset_hash`
  if(!attempt||!await verifyPassword(body.pin,attempt.reset_hash))return reply(403,null)
  const next=await hashPassword(body.password)
  const [changed]=await sql`UPDATE trip_polls SET organizer_password_hash=${next},reset_hash=NULL,
    owner=${randomBytes(32).toString('hex')},access_version=access_version+1
    WHERE code=${code} AND reset_hash=${attempt.reset_hash} AND expires_at>now()
    AND reset_sent_at>now()-interval '15 minutes' RETURNING code`
  return changed?reply(200,{changed:true}):reply(403,null)
}
