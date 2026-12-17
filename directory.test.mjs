import test from 'node:test'
import assert from 'node:assert/strict'
import {directorySnapshot, parseRequest, searchSnapshot, handleDirectory} from './server/directory.mjs'
import {activeResorts, batches, restoreAdditions, toResort} from './src/directory.ts'
import {resorts} from './src/resorts.ts'
import {parseStormModel} from './src/stormModel.ts'
import {HOUR, combineStorms, currentForecast, recordPowder} from './src/storms.ts'
import {empty} from './src/journal.ts'

const input = fields=>parseRequest(new URLSearchParams(fields))
const search = (q,offset=0)=>searchSnapshot(input({q,offset}))

test('directory has unique keys, safe names, valid coordinates and the existing featured order',async()=>{
  const {rows}=await directorySnapshot()
  assert.ok(rows.length>4000)
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
  assert.equal(new Set(rows.map(r=>r.name)).size,rows.length)
  for (const row of rows) assert.doesNotThrow(()=>toResort(row))
  const page=await search('')
  assert.deepEqual(activeResorts(page.items,[]),resorts)
  assert.equal(page.total,rows.length)
  assert.ok(page.items.every(r=>r.featured))
  assert.equal((await search('wisp maryland')).items[0].id,'wisp')
  assert.equal((await search('Whitetail Resort')).items[0].id,'wt')
})

test('search matches multiword regions, aliases and accents without losing distinct mountains',async()=>{
  const {items:[r],matched}=await search('Killington, Vermont')
  assert.equal(matched,1)
  assert.equal(r.name,'Killington Resort')
  assert.equal((await search('Killington VT')).items[0].id,r.id)
  assert.deepEqual(await search('Zürs'),await search('zurs'))
  assert.equal((await search('Canaan Valley')).matched,1)
  assert.ok((await search('Mission Ridge')).matched>=2)
  assert.equal((await search('qqqqnosuchskiresort')).matched,0)
})

test('search pages are bounded, stable and non-overlapping',async()=>{
  const page=await search('Vermont')
  assert.equal(page.items.length,12)
  const second=await search('Vermont',12)
  assert.ok(second.matched>12)
  assert.equal(second.matched,page.matched)
  assert.equal(new Set([...page.items,...second.items].map(r=>r.id)).size,24)
  assert.deepEqual(await search('Vermont',12),second)
  assert.deepEqual((await search('Vermont',page.matched)).items,[])
})

test('restored IDs refresh resort data, retain offline entries and never monitor search hits',async()=>{
  const [area]=(await search('Killington')).items
  const stored=toResort({...area,lat:40})
  const restored=restoreAdditions(JSON.stringify([stored,stored,{},null,{...stored,id:'no/stuff'},{...stored,id:'test',lon:181}]))
  assert.deepEqual(restored,[stored])
  assert.deepEqual(restoreAdditions('!'),[])
  const page=await searchSnapshot(input({ids:area.id+',notfound'}))
  const active=activeResorts(page.items,restored)
  assert.equal(active.length,resorts.length+1)
  assert.equal(active.at(-1).lat,area.lat)
  assert.equal(activeResorts([],restored).at(-1).lat,40)
  assert.deepEqual(activeResorts(page.items,[]),resorts)
  assert.deepEqual(batches(Array.from({length:51}),25).map(b=>b.length),[25,25,1])
})

test('bad requests are rejected and clients cannot add rows to the shared directory',async()=>{
  for (const fields of [{q:'%'},{q:'x'.repeat(91)},{q:'x',ids:'wisp'},{ids:'bad/id'},
    {ids:Array(51).fill('wisp').join(',')},{offset:-1},{offset:'1.5'},{offset:7}]) assert.equal(input(fields),null)
  const response={writeHead(status){this.status=status;return this},end(){}}
  await handleDirectory({url:'/api/resorts',method:'POST'},response)
  assert.equal(response.status,405)
  await handleDirectory({url:'/api/resorts?ids=../wisp',method:'GET'},response)
  assert.equal(response.status,400)
})

test('single saved mountain receives its own storm timeline, never another resort’s weather',async()=>{
  const [mountain]=(await search('Killington')).items
  const now=Date.parse('2026-12-17T15:00Z')
  const point={latitude:mountain.lat,longitude:mountain.lon,
    hourly_units:{time:'unixtime',snowfall:'cm',rain:'mm',showers:'mm',temperature_2m:'°F',wind_speed_10m:'mp/h'},
    hourly:{time:Array.from({length:96},(_,i)=>(now+(i-23)*HOUR)/1000),snowfall:Array(96).fill(0)}}
  point.hourly.snowfall[24]=5.08
  const feed=parseStormModel([point],now,[mountain])
  assert.equal(feed.mountains[mountain.name].upcoming,2)
  assert.throws(()=>parseStormModel([point],now,resorts))
})

test('cached featured storms stay visible without triggering alerts alongside fresh directory data',()=>{
  const hour=Date.parse('2026-12-17T16:00Z')
  const old={hour:hour-HOUR,checked:hour-15*60000,mountains:{Wisp:{past:5,upcoming:3}}}
  const fresh={hour,checked:hour,mountains:{Killington:{past:2,upcoming:4}}}
  const feed=combineStorms([old,fresh])
  assert.equal(feed.mountains.Wisp.past,5)
  assert.equal(currentForecast(feed.times.Wisp,hour),false)
  assert.equal(currentForecast(feed.times.Killington,hour),true)
  const rule={past:1,upcoming:1,quiet:false}
  const book={...empty,rules:{Wisp:rule,Killington:rule},powder:{Wisp:['past']}}
  const next=recordPowder(book,['Wisp','Killington'],feed,hour)
  assert.deepEqual(next.events.map(e=>e.name),['Killington'])
  assert.deepEqual(next.powder.Wisp,['past'])
  assert.deepEqual(next.powder.Killington,['past','upcoming'])
  assert.throws(()=>combineStorms([]))
})

test('one stale batch cannot suppress another resort’s current hour alert',()=>{
  const hour=Date.parse('2026-12-17T16:00Z')
  const now=hour+40*60000
  const feed=combineStorms([
    {hour,checked:hour,mountains:{A:{past:3,upcoming:1}}},
    {hour,checked:now,mountains:{B:{past:3,upcoming:1}}},
  ])
  const rule={past:1,quiet:false}
  const book={...empty,rules:{A:rule,B:rule}}
  assert.deepEqual(recordPowder(book,['A','B'],feed,now).events.map(e=>e.name),['B'])
})
