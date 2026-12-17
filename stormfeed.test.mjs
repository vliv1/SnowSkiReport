import test from 'node:test'
import assert from 'node:assert/strict'
import {createStormReader, parseStorms} from './server/storms.mjs'
import {loadStormFeed} from './src/stormFeed.ts'
import {currentForecast} from './src/storms.ts'
import {resorts} from './src/resorts.ts'

const HOUR = 3600000

// An Open-Meteo multi-location response with aligned unixtime hours and a
// little snow, so parseStormModel keeps every mountain.
function payload(now, list=resorts) {
  const hour = Math.floor(now / HOUR) * HOUR
  const times = Array.from({length: 96}, (_, i) => (hour + (i - 23) * HOUR) / 1000)
  return list.map((r, i) => ({
    latitude: r.lat, longitude: r.lon, location_id: i,
    hourly_units: {time: 'unixtime', snowfall: 'cm', rain: 'mm', showers: 'mm',
      temperature_2m: '°F', wind_speed_10m: 'mp/h'},
    hourly: {time: times, snowfall: times.map((_, j) => j % 12 === 0 ? 0.6 : 0),
      rain: times.map(() => 0), showers: times.map(() => 0),
      temperature_2m: times.map(() => 20), wind_speed_10m: times.map(() => 5)},
  }))
}

test('the storm feed serves the last good result when the upstream later fails', async t => {
  t.mock.timers.enable({apis: ['Date'], now: Date.parse('2026-12-17T12:00:00Z')})
  const storms=createStormReader({read:async()=>null,write:async()=>{}})
  let healthy = true
  t.mock.method(globalThis, 'fetch', async () => healthy
    ? new Response(JSON.stringify(payload(Date.now())))
    : new Response('rate limited', {status: 429}))

  // A first successful check is retained.
  const first = await storms()
  assert.equal(Object.keys(first.mountains).length, resorts.length)

  // Past the cache window, with Open-Meteo now refusing the heavy request,
  // the tracker still receives the retained feed instead of a failure.
  healthy = false
  t.mock.timers.tick(31 * 60000)
  const second = await storms()
  assert.equal(second, first)
})

const now=Date.parse('2026-12-17T12:05:00Z')
const wisp=resorts.find(r=>r.name==='Wisp Resort')
const killington={id:'osmway1228774360',name:'Killington Resort',lat:43.61129,lon:-72.78887}
const signal=()=>new AbortController().signal
const ok=body=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}})

test('a 503 on Render recovers all featured mountains via one direct model request',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const calls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url)
    if (url==='/api/storms') return new Response(null,{status:503})
    return ok(payload(now))
  })
  const result=await loadStormFeed(resorts,signal())
  assert.equal(calls.length,2)
  assert.equal(calls[0],'/api/storms')
  assert.equal(new URL(calls[1]).hostname,'api.open-meteo.com')
  assert.equal(Object.keys(result.mountains).length,resorts.length)
  assert.equal(result.mountains[wisp.name].blocks.length,12)
  assert.ok(currentForecast(result.times[wisp.name],now))
})

test('a complete current server feed makes no duplicate browser weather call',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const feed=parseStorms(payload(now),now)
  const fetcher=t.mock.method(globalThis,'fetch',async()=>ok(feed))
  assert.deepEqual((await loadStormFeed(resorts,signal())).mountains,feed.mountains)
  assert.equal(fetcher.mock.callCount(),1)
})

test('only missing featured mountains are requested again, including singleton responses',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const feed=parseStorms(payload(now),now)
  delete feed.mountains[wisp.name]
  const calls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    if (url==='/api/storms') return ok(feed)
    calls.push(new URL(url).searchParams.get('latitude'))
    return ok(payload(now,[wisp])[0])
  })
  const result=await loadStormFeed(resorts,signal())
  assert.deepEqual(calls,[String(wisp.lat)])
  assert.equal(Object.keys(result.mountains).length,resorts.length)
})

test('a failed direct refresh retains a valid older forecast with the original check time',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const old=parseStorms(payload(now-HOUR),now-HOUR)
  t.mock.method(globalThis,'fetch',async url=>url==='/api/storms'?ok(old):new Response(null,{status:429}))
  const result=await loadStormFeed(resorts,signal())
  assert.equal(result.times[wisp.name].checked,now-HOUR)
  assert.equal(currentForecast(result.times[wisp.name],now),false)
})

test('a failing featured source cannot erase a successful directory forecast',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const old=parseStorms(payload(now-HOUR),now-HOUR)
  t.mock.method(globalThis,'fetch',async url=>{
    if (url==='/api/storms') return new Response('<html>starting</html>')
    if (new URL(url).searchParams.get('latitude')===String(killington.lat)) return ok(payload(now,[killington])[0])
    return new Response(null,{status:503})
  })
  const result=await loadStormFeed([...resorts,killington],signal(),old)
  assert.ok(currentForecast(result.times[killington.name],now))
  assert.equal(result.times[wisp.name].checked,now-HOUR)
  assert.equal(Object.keys(result.mountains).length,resorts.length+1)
})

test('a cancelled query does not launch additional fallback requests',async t=>{
  const controller=new AbortController()
  const mock=t.mock.method(globalThis,'fetch',async()=>{
    controller.abort()
    throw controller.signal.reason
  })
  await assert.rejects(loadStormFeed(resorts,controller.signal),{name:'AbortError'})
  assert.equal(mock.mock.callCount(),1)
})

test('a second server can use a fresh shared forecast without making an upstream call',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  let stored,requests=0
  const deps={read:async()=>stored,write:async f=>{stored=f},
    request:async()=>{requests++;return parseStorms(payload(Date.now()),Date.now())}}
  const collector=createStormReader(deps)
  await Promise.all([collector(),collector()])
  t.mock.timers.tick(25*60000)
  const web=createStormReader(deps)
  assert.equal(await web(),stored)
  assert.equal(requests,1)
  t.mock.timers.tick(6*60000)
  await web()
  assert.equal(requests,2)
})

test('an expired or incomplete stored forecast is never used after a cold start failure',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const partial=parseStorms(payload(now),now)
  delete partial.mountains[wisp.name]
  for (const stored of [partial,parseStorms(payload(now-7*HOUR),now-7*HOUR),{mountains:{}}]) {
    const web=createStormReader({read:async()=>stored,request:async()=>{throw Error('Offline')}})
    await assert.rejects(web(),/Offline/)
  }
})

test('database failure does not block live results or turn missing snow into zero',async t=>{
  t.mock.timers.enable({apis:['Date'],now})
  const offline=async()=>{throw Error('Offline')}
  const input=payload(now)
  input[0].hourly.snowfall[30]=null
  const web=createStormReader({read:offline,write:offline,request:async()=>parseStorms(input,now)})
  const result=await web()
  assert.equal(result.mountains[resorts[0].name].total,null)
  assert.ok(result.mountains[wisp.name].total>0)
})
