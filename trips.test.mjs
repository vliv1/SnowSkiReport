import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseTrip,parseVote,publicTrip} from './server/trips.mjs'
import {combinations} from './src/tripTools.ts'

const now=Date.parse('2026-12-17')
const days=['2026-12-22','2026-12-23']
const trip={title:'Test',days,mountains:['wisp','wt']}
const ballot={name:'Sam',mountains:['wt'],days,token:'a'.repeat(64)}

test('only known mountains and real dates within a year can be invited',async()=>{
  for(const changes of [{days:[]},{days:['2027-02-29']},{days:['2028-01-01']},{mountains:['bogus']},{title:' '}])
    await assert.rejects(parseTrip({...trip,...changes},now),/Invalid poll input/)
  const poll=await parseTrip({...trip,days:[days[1],...days]},now)
  assert.deepEqual(poll.days,days)
  assert.equal(poll.expires,'2026-12-25T00:00:00.000Z')
})

test('votes require an edit token and at least one valid option on each axis',async()=>{
  const poll=await parseTrip(trip,now)
  for(const changes of [{name:''},{token:'abc'},{days:[]},{mountains:[]},{mountains:['va']},{days:['2026-12-24']}])
    assert.throws(()=>parseVote({...ballot,...changes},poll))
})

test('duplicate names remain separate, edits replace, public response hides keys and tokens',async()=>{
  const poll=await parseTrip(trip,now)
  const votes=[ballot,{...ballot,token:'b'.repeat(64)},{...ballot,days:[days[1]]}].map(v=>parseVote(v,poll))
  const ballots=Object.fromEntries(votes.map(({key,vote})=>[key,vote]))
  const result=publicTrip({...poll,ballots})
  assert.equal(result.votes.length,2)
  assert.ok(!JSON.stringify(result).includes(votes[0].key))
  assert.ok(!JSON.stringify(result).includes(ballot.token))
  assert.deepEqual(combinations(result).map(c=>c.count),[2,1,0,0])
})

test('best pairs count joint availability and retain ties',async()=>{
  const poll=await parseTrip(trip,now)
  const pairs=combinations({...poll,votes:[{mountains:['wt'],days:[days[0]]},{mountains:['wisp'],days:[days[1]]}]})
  assert.deepEqual(pairs.slice(0,2).map(x=>[x.area.id,x.date]),[['wt',days[0]],['wisp',days[1]]])
})

test('daytime summary uses only valid resort-local daylight hours on the selected day',async()=>{
  const {daytime}=await import('./src/tripTools.ts')
  const h={time:['2026-12-21T10:00','2026-12-22T02:00','2026-12-22T10:00','2026-12-22T11:00'],
    temperature_2m:[0,4,24,36],wind_speed_10m:[30,35,7,2],snowfall:[5,5,2.54,null],is_day:[1,0,1,1]}
  assert.deepEqual(daytime(h,days[0]),{hours:1,low:24,high:24,wind:7,snow:'1.0'})
  assert.equal(daytime(h,days[1]),null)
})

test('trip dates include travel days and bound the ballot',async()=>{
  const range={...trip,start:'2026-12-21',end:'2026-12-25'}
  assert.equal((await parseTrip(range,now)).expires,'2026-12-27T00:00:00.000Z')
  await assert.rejects(parseTrip({...range,end:'2026-12-21'},now))
  await assert.rejects(parseTrip({...range,start:'2026-12-23'},now))
  const legacy=publicTrip({...trip,ballots:{}})
  assert.deepEqual([legacy.start,legacy.end,legacy.comments],[...days,[]])
})

test('comments require a name and bounded plain text',async()=>{
  const {parseComment}=await import('./server/trips.mjs')
  for(const text of ['  ','a'.repeat(501),null])assert.throws(()=>parseComment({name:'Pat',text}))
  assert.throws(()=>parseComment({name:' ',text:'Hello'}))
  assert.equal(parseComment({name:'Pat',text:' Hi\nall '}).text,'Hi\nall')
})

test('organizer names are validated separately from private ownership credentials',async()=>{
  const poll=await parseTrip({...trip,organizer:'  Morgan  '},now)
  assert.equal(poll.organizer,'Morgan')
  for(const organizer of ['  ','a'.repeat(33),'foo\nbar',123])
    await assert.rejects(parseTrip({...trip,organizer},now),/Invalid poll input/)
  const row={...poll,ballots:{},owner:'private'}
  const result=publicTrip({...row,organizer_name:poll.organizer})
  assert.equal(result.organizer,'Morgan')
  assert.ok(!('owner' in result))
  assert.equal(publicTrip({...trip,ballots:{}}).organizer,null)
})

test('lodging accepts whole cents and a headcount, scoped to a selected mountain or the full group',async()=>{
  const lodging={totalCents:85267,people:4,mountainId:'wt'}
  const parsed=await parseTrip({...trip,lodging:{...lodging,privateNote:'omit'}},now)
  assert.deepEqual(publicTrip({...parsed,ballots:{}}).lodging,lodging)
  assert.equal(publicTrip({...trip,ballots:{}}).lodging,null)
  for(const invalid of [{totalCents:0},{totalCents:10.5},{totalCents:'120'},{totalCents:100000001},
    {people:0},{people:101},{people:2.5},{mountainId:'va'}]){
    await assert.rejects(parseTrip({...trip,lodging:{...lodging,...invalid}},now),/Invalid poll input/)
  }
})

test('RSVP edits replace the original response and declining clears old votes',async()=>{
  const poll=await parseTrip(trip,now)
  const ballots={}
  for(const rsvp of ['yes','maybe','no']){
    const {key,vote}=parseVote({...ballot,rsvp},poll)
    ballots[key]=vote
    const result=publicTrip({...poll,ballots})
    assert.equal(result.votes.length,1)
    assert.equal(result.votes[0].rsvp,rsvp)
    assert.equal(combinations(result)[0].count,rsvp==='no'?0:1)
  }
  assert.deepEqual(Object.values(ballots)[0],{name:'Sam',rsvp:'no',mountains:[],days:[]})
  for(const rsvp of [true,null,'Yes','',1,{}])
    assert.throws(()=>parseVote({...ballot,rsvp},poll),/Invalid poll input/)
  for(const rsvp of ['yes','maybe']){
    const {vote}=parseVote({...ballot,rsvp,mountains:[],days:[]},poll)
    assert.equal(vote.rsvp,rsvp)
    assert.throws(()=>parseVote({...ballot,rsvp,days:[]},poll),/Invalid poll input/)
  }
})

test('the rental listing is optional, persisted and restricted to public HTTPS format',async()=>{
  const base={totalCents:89000,mountainId:null}
  const url='https://www.airbnb.com/rooms/123?guests=4'
  for(const lodging of [base,{...base,url}]){
    const parsed=await parseTrip({...trip,lodging},now)
    assert.deepEqual(publicTrip({...parsed,ballots:{}}).lodging,lodging)
  }
  for(const url of ['javascript:alert(1)','//example.com','https://',42,'https://example.com/a b',
    'https://user:secret@example.com','http://example.com','https://example.com/'+'x'.repeat(2048)]){
    await assert.rejects(parseTrip({...trip,lodging:{...base,url}},now),/Invalid poll input/)
  }
})
