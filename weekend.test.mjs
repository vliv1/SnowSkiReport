import assert from 'node:assert/strict'
import test from 'node:test'
import {weekendDates, parseWeekend, planMountain, weekendScore, byWeekendScore} from './src/weekend.ts'
import {parseDrives, deviceOrigin, places, duration, directions} from './src/drives.ts'

const resort={name:'Example',lat:39.56,lon:-79.36}
const now=Date.parse('2026-12-17T12:00Z')
const settings={day:'Both days',maxMinutes:300,buffer:30,prefs:{ideal:25,windLimit:15,target:6}}
const drive={minutes:180,miles:155}
const zone='America/New_York'
function model() {
  const time=Array.from({length:96},(_,i)=>Date.parse('2026-12-18T05:00Z')/1000+3600*i)
  const fill=value=>time.map(()=>value)
  return {latitude:resort.lat,longitude:resort.lon,timezone:zone,
    hourly_units:{time:'unixtime',snowfall:'cm',temperature_2m:'°F',wind_speed_10m:'mp/h',rain:'mm',showers:'mm'},
    hourly:{time,temperature_2m:fill(25),wind_speed_10m:fill(8),weather_code:fill(0),is_day:fill(1),
      snowfall:fill(0),rain:fill(0),showers:fill(0)}}
}
function forecast(item=model()) {
  return parseWeekend([item],[resort])[resort.name]
}

test('weekends roll after the final Sunday slot in each mountain time zone',()=>{
  assert.deepEqual(weekendDates(now,zone),['2026-12-19','2026-12-20'])
  const sunday=Date.parse('2026-12-20T18:01Z')
  assert.deepEqual(weekendDates(sunday,zone),['2026-12-26','2026-12-27'])
  assert.deepEqual(weekendDates(sunday,'America/Denver'),['2026-12-19','2026-12-20'])
  assert.deepEqual(weekendDates(Date.parse('2027-01-01T11:00Z'),zone),['2027-01-02','2027-01-03'])
})

test('model units, resort coordinates and continuous UTC hours are required',()=>{
  for(const mutate of [m=>m.hourly_units.snowfall='in',m=>m.longitude=20,m=>m.hourly.time.splice(5,1),m=>m.timezone='Bad/Zone']){
    const m=model()
    mutate(m)
    assert.throws(()=>forecast(m))
  }
})

test('preceding snow includes the hour ending at ski time and excludes later snowfall',()=>{
  const m=model()
  m.hourly.snowfall[33]=2.54
  m.hourly.snowfall[34]=1.27
  const plan=planMountain(resort,forecast(m),{},settings,now,drive)
  assert.equal(plan.pick.slot.start,9)
  assert.equal(plan.pick.snow,1)
  assert.equal(plan.pick.start,Date.parse('2026-12-19T14:00Z'))
  assert.equal(plan.pick.leave,Date.parse('2026-12-19T10:30Z'))
  assert.equal(plan.pick.arrive,Date.parse('2026-12-19T13:30Z'))
  m.hourly.snowfall[19]=null
  assert.equal(planMountain(resort,forecast(m),{},settings,now).pick.snow,null)
})

test('day filter, arrival buffer, later windows and missed departures',()=>{
  const morning=Date.parse('2026-12-19T10:31Z')
  const f=forecast()
  assert.equal(planMountain(resort,f,{},settings,morning,drive).pick.slot.start,10)
  assert.equal(planMountain(resort,f,{},{...settings,buffer:0},morning,drive).pick.slot.start,9)
  assert.equal(planMountain(resort,f,{},{...settings,day:'Sunday'},now,drive).pick.slot.date,'2026-12-20')
  assert.equal(planMountain(resort,f,{},{...settings,day:'Saturday'},Date.parse('2026-12-19T15:00Z'),drive).pick,undefined)
})

test('spring daylight saving uses real elapsed time across the transition',()=>{
  const m=model()
  m.hourly.time=m.hourly.time.map((_,i)=>Date.parse('2027-03-13T05:00Z')/1000+3600*i)
  const plan=planMountain(resort,forecast(m),{},{...settings,day:'Sunday',maxMinutes:600},
    Date.parse('2027-03-12T18:00Z'),{minutes:420,miles:380})
  assert.equal(plan.pick.start,Date.parse('2027-03-14T13:00Z'))
  assert.equal(plan.pick.leave,Date.parse('2027-03-14T05:30Z'))
})

test('unknown travel differs from no route, over-limit travel and reported closures',()=>{
  const f=forecast()
  assert.equal(planMountain(resort,f,{},settings,now).pick.leave,undefined)
  assert.equal(planMountain(resort,f,{},settings,now,null).pick,undefined)
  assert.equal(planMountain(resort,f,{},settings,now,{...drive,minutes:301}).pick,undefined)
  assert.equal(planMountain(resort,f,{trails:{open:0,total:10}},settings,now).pick,undefined)
  const m=model()
  m.hourly.weather_code.fill(95)
  assert.equal(planMountain(resort,forecast(m),{},settings,now).pick,undefined)
  m.hourly.weather_code.fill(0)
  m.hourly.rain.fill(9)
  assert.equal(planMountain(resort,forecast(m),{},settings,now).pick,undefined)
})

test('base, open fraction, snow goal and drive time affect Trip Worthiness',()=>{
  const reports={base:[12,30],trails:{open:6,total:10}}
  assert.equal(weekendScore(100,6,reports,drive,settings),80)
  assert.equal(weekendScore(100,6,{...reports,base:[24,30]},drive,settings),85)
  assert.equal(weekendScore(100,6,reports,drive,{...settings,prefs:{...settings.prefs,target:12}}),70)
  assert.equal(weekendScore(80,null,{},undefined,settings),80)
  assert.equal(weekendScore(80,0,{},undefined,settings),53)
  const f=forecast()
  const rows=[null,drive,{...drive,minutes:20}].map(d=>planMountain(resort,f,reports,settings,now,d))
  assert.equal(rows.sort(byWeekendScore)[0].drive.minutes,20)
  assert.equal(rows[2].pick,undefined)
})

test('route table preserves destination order, rejects bad snaps and rounds minutes up',()=>{
  const destinations=[{distance:3},{distance:50},{distance:4000},{distance:70}]
  const matrix={code:'Ok',sources:[{distance:5}],destinations,
    durations:[[null,7200.5,900,0]],distances:[[null,160934.4,5000,0]]}
  const list=['skip','first','far','here'].map(name=>({name}))
  assert.deepEqual(parseDrives(matrix,list),{first:{minutes:121,miles:100},here:{minutes:0,miles:0}})
  assert.throws(()=>parseDrives(matrix,list.slice(1)))
  assert.equal(duration(121),'2h 1m')
})

test('only a rounded device origin or valid city goes into a driving plan',()=>{
  const start=deviceOrigin({latitude:39.293423,longitude:-76.609987})
  assert.equal(start.latitude,39.29)
  assert.equal(start.longitude,-76.61)
  assert.deepEqual(places([{name:'Bad',latitude:999,longitude:-76,timezone:zone}]),[])
  const link=new URL(directions(start,resort))
  assert.equal(link.searchParams.get('origin'),'39.29,-76.61')
  assert.equal(link.searchParams.get('destination'),'39.56,-79.36')
  assert.equal(link.searchParams.get('travelmode'),'driving')
})

test('Trip Watch scores the selected weekday only and respects closures',()=>{
  const opts={...settings,date:'2026-12-21'}
  assert.equal(planMountain(resort,forecast(),{},opts,now).pick.slot.date,opts.date)
  assert.equal(planMountain(resort,forecast(),{trails:{open:0}},opts,now).pick,undefined)
  assert.equal(planMountain(resort,forecast(),{},{...opts,date:'2026-12-24'},now).pick,undefined)
})
