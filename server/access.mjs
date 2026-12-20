import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'

const derive=promisify(scrypt)
const options={N:32768,r:8,p:3,maxmem:64*1024*1024}
export async function hashPassword(password,salt=randomBytes(16).toString('hex')){
  const hash=await derive(password,salt,32,options)
  return salt+':'+hash.toString('hex')
}

export async function verifyPassword(password,stored){
  if(typeof password!=='string'||password.length>256||!stored||!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored))return false
  const candidate=await hashPassword(password,stored.split(':')[0])
  return timingSafeEqual(Buffer.from(candidate),Buffer.from(stored))
}

// Short-lived, scoped grants. Restarting the server requires a fresh sign-in.
const grants=new Map()
const attempts=new Map()
export function allowLogin(scope,now=Date.now()){
  for(const [key,item] of attempts)if(item.until<=now)attempts.delete(key)
  if(!attempts.has(scope))attempts.set(scope,{count:0,until:now+60000})
  return ++attempts.get(scope).count<=5
}
export function grant(scope,minutes){
  const token=randomBytes(32).toString('hex')
  const expires=Date.now()+minutes*60000
  for(const [key,item] of grants)if(item.expires<=Date.now())grants.delete(key)
  grants.set(token,{scope,expires})
  return {token,expires}
}
export function authorized(token,scope){
  const item=grants.get(token)
  return !!item&&item.scope===scope&&item.expires>Date.now()
}
export function revoke(token,scope){
  if(authorized(token,scope))grants.delete(token)
}
