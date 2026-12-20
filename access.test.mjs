import {test} from 'node:test'
import assert from 'node:assert/strict'
import {allowLogin,authorized,grant,hashPassword,verifyPassword,revoke} from './server/access.mjs'
import {localRequest} from './server/localAdmin.mjs'
import {publicTrip} from './server/trips.mjs'
import {validOrganizerPassword} from './src/tripTools.ts'

test('organizer passwords need four characters, a number and a letter',()=>{
  for(const password of [null,1234,'','abcd','1234','a12','  a1 ','A!??','x1'.repeat(65)])
    assert.equal(validOrganizerPassword(password),false)
  for(const password of ['a123','123Z','Ski1!','雪山12'])assert.ok(validOrganizerPassword(password))
})

test('organizer hashes use unique salts and stay out of invitations',async()=>{
  const password='SnowTrip9'
  const hash=await hashPassword(password)
  assert.notEqual(hash,await hashPassword(password))
  assert.ok(await verifyPassword(password,hash))
  assert.equal(await verifyPassword('wrong',hash),false)
  const invite=publicTrip({organizer_password_hash:hash,days:['2026-12-18'],ballots:{}})
  assert.equal(invite.hasPassword,true)
  assert.equal(JSON.stringify(invite).includes(hash),false)
  assert.equal(publicTrip({days:[],ballots:{}}).hasPassword,false)
})

test('sessions stay scoped to one trip or admin and expire or revoke',()=>{
  const {token}=grant('trip1',60)
  assert.ok(authorized(token,'trip1'))
  assert.equal(authorized(token,'trip2'),false)
  assert.equal(authorized(token,'admin'),false)
  revoke(token,'trip1')
  assert.equal(authorized(token,'trip1'),false)
  assert.equal(authorized(grant('admin',-1).token,'admin'),false)
})

test('login throttling is scoped and resets after one minute',()=>{
  for(let i=0;i<5;i++)assert.ok(allowLogin('test',0))
  assert.equal(allowLogin('test',1),false)
  assert.ok(allowLogin('other',1))
  assert.ok(allowLogin('test',60000))
})

test('local admin accepts only direct loopback requests from the same origin',()=>{
  const headers={host:'localhost:5173',origin:'http://localhost:5173','content-type':'application/json'}
  const allowed=(changes,remoteAddress='::1')=>localRequest({headers:{...headers,...changes},socket:{remoteAddress}})
  assert.ok(allowed({}))
  assert.equal(allowed({},'192.0.2.1'),false)
  assert.equal(allowed({origin:'https://example.com'}),false)
  assert.equal(allowed({'x-forwarded-for':'192.0.2.1'}),false)
  assert.equal(allowed({host:'example.com',origin:'http://example.com'}),false)
})
