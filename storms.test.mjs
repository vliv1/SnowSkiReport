import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes, createECDH} from 'node:crypto'
import {generateVAPIDKeys, generateRequestDetails} from 'web-push'
import {HOUR, stormSummary, evaluatePowder, recordPowder, powderRules} from './src/storms.ts'
import {empty} from './src/journal.ts'
import {parseStorms} from './server/storms.mjs'
import {notifyDevice, validateDevice, validateSettings} from './server/push.mjs'

const hour = Date.parse('2026-12-17T15:00Z')
const name = 'Wisp Resort'
const rules = {[name]:{past:2,upcoming:3,quiet:true}}
const snowfall = (past=2,upcoming=4) => ({hour,checked:hour,mountains:{[name]:{past,upcoming}}})
const series = () => Array.from({length:96},()=>({snow:0,temp:26,rain:0,wind:6}))

test('storm events include one dry gap, split after two and report the peak hour',()=>{
  const rows=series()
  for (const [i,snow] of [[0,3],[23,1],[24,1],[26,2],[29,3],[48,5],[95,2]]) rows[i].snow=snow
  const result=stormSummary(rows,hour)
  assert.equal(result.past,4)
  assert.equal(result.upcoming,6)
  assert.equal(result.total,13)
  assert.equal(result.blocks.length,12)
  assert.equal(result.blocks[0].snow,6)
  assert.equal(result.systems.length,4)
  assert.equal(result.systems[0].start,hour)
  assert.equal(result.systems[0].end,hour+3*HOUR)
  assert.equal(result.systems[0].peak,hour+2*HOUR)
  assert.equal(result.systems.at(-1).end,hour+72*HOUR)
})

test('missing hours split events, withhold totals and never simulate a dry period',()=>{
  const rows=series()
  rows[24].snow=1
  rows[25].snow=null
  rows[26].snow=1
  const result=stormSummary(rows,hour)
  assert.equal(result.systems.length,2)
  assert.equal(result.upcoming,null)
  assert.equal(result.total,null)
  assert.equal(result.past,0)
  assert.equal(stormSummary(series(),hour).systems.length,0)
})

test('model parsing aligns UTC end times, flags gaps and validates location and units',()=>{
  const location={location_id:4,latitude:39.56,longitude:-79.36,
    hourly_units:{time:'unixtime',snowfall:'cm',rain:'mm',showers:'mm',temperature_2m:'°F',wind_speed_10m:'mp/h'},
    hourly:{time:series().map((_,i)=>(hour+(i-23)*HOUR)/1000),snowfall:series().map(()=>0)}}
  location.hourly.snowfall[23]=2.54
  location.hourly.snowfall[24]=5.08
  const result=parseStorms([location],hour+120000).mountains[name]
  assert.equal(result.past,1)
  assert.equal(result.upcoming,2)
  location.hourly.time.pop()
  assert.equal(parseStorms([location],hour).mountains[name].total,null)
  assert.throws(()=>parseStorms([{...location,latitude:10}],hour))
  assert.throws(()=>parseStorms([{...location,hourly_units:{}}],hour))
})

test('only saved mountains with enabled rules count, with recent and future snow separate',()=>{
  assert.deepEqual(powderRules([],rules),{})
  assert.deepEqual(powderRules([name],{[name]:{snow:1,wind:20}}),{})
  const result=evaluatePowder(rules,{},snowfall(),10)
  assert.equal(result.hits.length,1)
  assert.match(result.hits[0].text,/modeled.*forecast/)
  assert.deepEqual(evaluatePowder(rules,result.sent,snowfall(null,5),10).sent,result.sent)
  const reset=evaluatePowder(rules,result.sent,snowfall(0,4),10)
  const next=evaluatePowder(rules,reset.sent,snowfall(),10)
  assert.match(next.hits[0].text,/modeled/)
  assert.doesNotMatch(next.hits[0].text,/forecast/)
})

test('quiet hours defer new hits and the journal rejects stale and duplicate samples',()=>{
  for (const h of [22,0,6]) assert.equal(evaluatePowder(rules,{},snowfall(),h).hits.length,0)
  assert.equal(evaluatePowder(rules,{},snowfall(),7).hits.length,1)
  const book={...empty,rules:{[name]:{...rules[name],quiet:false}}}
  const result=recordPowder(book,[name],snowfall(),hour)
  assert.equal(result.events.length,1)
  assert.equal(result.events[0].alert,true)
  assert.equal(recordPowder(result,[name],snowfall(),hour),result)
  assert.equal(recordPowder(book,[name],snowfall(),hour+HOUR),book)
  assert.equal(recordPowder(book,[],snowfall(),hour),book)
})

function subscription() {
  return {endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{
    auth:randomBytes(16).toString('base64url'),p256dh:createECDH('prime256v1').generateKeys().toString('base64url')
  }}
}
test('push accepts only trusted service URLs, known resorts, valid time zones and configured thresholds',()=>{
  const device=subscription()
  assert.deepEqual(validateDevice(device),device)
  assert.throws(()=>validateDevice({...device,endpoint:'https://example.org/test'}))
  assert.throws(()=>validateDevice({...device,endpoint:'http://fcm.googleapis.com/test'}))
  assert.throws(()=>validateSettings({rules,zone:'invalid'}))
  assert.throws(()=>validateSettings({rules:{other:rules[name]},zone:'UTC'}))
  assert.throws(()=>validateSettings({rules:{[name]:{...rules[name],past:-2}},zone:'UTC'}))
})
test('push prepares an encrypted request offline, deduplicates, and respects device local time',async()=>{
  const keys=generateVAPIDKeys()
  const identity={public_key:keys.publicKey,private_key:keys.privateKey}
  const row={rules,notified:{},zone:'America/New_York',subscription:subscription()}
  let sends=0
  const fake=(sub,body,options)=>{
    const message=JSON.parse(body)
    assert.equal(message.resort,name)
    assert.match(message.body,/modeled/)
    const req=generateRequestDetails(sub,body,options)
    assert(!req.body.includes(name))
    sends++
  }
  row.notified=await notifyDevice(row,snowfall(),identity,fake,hour)
  await notifyDevice(row,snowfall(),identity,fake,hour)
  await notifyDevice({...row,zone:'Asia/Tokyo',notified:{}},snowfall(),identity,fake,hour)
  assert.equal(sends,1)
})
