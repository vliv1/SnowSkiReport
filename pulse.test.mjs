import test from 'node:test'
import assert from 'node:assert/strict'
import {record,empty,frames} from './src/journal.ts'
const start={...empty,rules:{Wisp:{snow:3,wind:20,quiet:true}}}
const sample={name:'Wisp',day:'2026-12-16',snow:2,temp:22,wind:15,at:1}
const baseline=record(start,[sample],9)
test('only threshold crossings alert, identical updates are ignored',()=>{
  const next=record(baseline,[{...sample,snow:3,at:2}],12)
  assert.ok(next.events[0].alert)
  const later=record(next,[{...sample,snow:4,at:3}],12)
  assert.equal(later.events.filter(e=>e.alert).length,1)
  assert.equal(record(later,[sample],12),later)
  assert.equal(record(later,[{...sample,snow:4,at:4}],12).events.length,3)
})
test('quiet hours suppress alerts but keep the change',()=>{
  for(const hour of [22,0,6,7,21]){
    const next=record(baseline,[{...sample,wind:20,at:2}],hour)
    assert.equal(next.events[0].alert,hour===7||hour===21)
    assert.equal(next.events.length,2)
  }
})
test('replay drops future, missing and expired readings and converts units',()=>{
  const data={time:[1,86400,90000,93600],temperature_2m:[0,null,10,20],wind_speed_10m:[1,1,0,1],snowfall:[1,1,2.54,1]}
  assert.deepEqual(frames(data,90000000),[{at:90000000,temp:10,wind:0,snow:1}])
})
