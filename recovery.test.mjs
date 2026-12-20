import test from 'node:test'
import assert from 'node:assert/strict'
import {emailHash,requestReset,sendReset,recover} from './server/recovery.mjs'
import {publicTrip} from './server/trips.mjs'
import {verifyPassword} from './server/access.mjs'
import {resetEmail} from './server/resetEmail.mjs'
import {readFileSync} from 'node:fs'

const email='test@example.com',code='ABAB12345678'
const poll={code,days:['2026-12-19'],ballots:{},access_version:0,organizer_password_hash:'saved',recovery_email_hash:emailHash(code,email)}

test('recovery address stays private and is scoped to the trip',()=>{
  assert.equal(emailHash(code,' TEST@example.com '),poll.recovery_email_hash)
  assert.notEqual(emailHash('BBBB12345678',email),poll.recovery_email_hash)
  for(const bad of ['a','invalid@','a@b.com,b@c.com','a@b.com\nBcc: e@x.com',{}])
    assert.throws(()=>emailHash(code,bad))
  const invite=publicTrip({...poll,reset_hash:'secret',reset_attempts:1})
  assert.equal(invite.hasRecovery,true)
  for(const key of ['reset_hash','reset_attempts','recovery_email_hash','organizer_password_hash'])
    assert.ok(!(key in invite))
})

test('Resend receives branded HTML and text with no code in the link',async()=>{
  await sendReset(email,code,'00123456','testing',async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails')
    const body=JSON.parse(options.body)
    assert.equal(body.from,'Carvebound <help@carvebound.com>')
    assert.deepEqual(body.to,[email])
    assert.ok(body.text.includes('00123456')&&body.html.includes('00123456'))
    assert.equal(body.text.match(/https:\/\/\S+/)[0],'https://www.carvebound.com/#trip='+code)
    return Response.json({id:'mock'})
  })
})

test('preview uses the real template with a nonfunctional sample code',()=>{
  const message=resetEmail('000000000000','48269137',{preview:true})
  assert.equal(message.html,readFileSync('docs/Carvebound-email-preview.html','utf8'))
  assert.ok(!message.html.includes('#trip='))
  assert.throws(()=>resetEmail('<script>','12345678'))
})

test('only a matching address gets a code and the database receives a hash',async()=>{
  let pin,hash
  const sql=async(strings,value)=>{hash=value;return [{code}]}
  const send=async(to,id,digits)=>{assert.equal(to,email);assert.equal(id,code);pin=digits}
  await requestReset(sql,poll,'other@example.com','test',send)
  assert.equal(pin,undefined)
  await requestReset(sql,poll,email,'test',send)
  assert.match(pin,/^\d{8}$/)
  assert.ok(await verifyPassword(pin,hash))
  const reply=status=>status
  const body={email,pin,password:'newPass1',action:'reset'}
  assert.equal(await recover(async()=>[],poll,body,reply),403)
  let replaced=false
  const resetSql=async(strings)=>{
    if(strings[0].includes('SET reset_attempts'))return [{reset_hash:hash}]
    if(replaced)return []
    replaced=true
    return [{code}]
  }
  assert.equal(await recover(resetSql,poll,body,reply),200)
  assert.equal(await recover(resetSql,poll,body,reply),403)
})
