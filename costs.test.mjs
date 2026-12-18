import test from 'node:test'
import assert from 'node:assert/strict'
import {compareTripCosts, tripCost, estimateFor, defaultEstimate} from './src/costs.ts'

test('splits lodging across the group and adds per-person day costs', () => {
  const c = tripCost({people: 4, nights: 2, days: 2, rental: true, lift: true,
    lodging: 200, liftRate: 100, rentalRate: 50})
  assert.equal(c.lodgingTotal, 400)
  assert.equal(c.lodgingPer, 100)   // 400 / 4 people
  assert.equal(c.rentalPer, 100)    // 50 * 2 days
  assert.equal(c.liftPer, 200)      // 100 * 2 days
  assert.equal(c.perPerson, 400)    // 100 + 100 + 200
  assert.equal(c.total, 1600)       // 400 * 4 people
})

test('unchecked costs drop their line items', () => {
  const c = tripCost({people: 2, nights: 1, days: 1, rental: false, lift: false,
    lodging: 300, liftRate: 90, rentalRate: 40})
  assert.equal(c.rentalPer, 0)
  assert.equal(c.liftPer, 0)
  assert.equal(c.perPerson, 150)    // lodging only, 300 / 2
  assert.equal(c.total, 300)
})

test('a group of one carries the whole lodging cost', () => {
  const c = tripCost({people: 1, nights: 3, days: 3, rental: false, lift: true,
    lodging: 220, liftRate: 95, rentalRate: 50})
  assert.equal(c.lodgingPer, 660)
  assert.equal(c.perPerson, 660 + 285)
})

test('known resorts have their own estimate; unknowns use the default', () => {
  assert.notDeepEqual(estimateFor('Vail'), defaultEstimate)
  assert.deepEqual(estimateFor('Some Unlisted Hill'), defaultEstimate)
})

const mountains=[{id:'wisp',name:'Wisp Resort'},{id:'wt',name:'Whitetail'},{id:'ss',name:'Seven Springs'}]
const settings={people:4,nights:2,days:2,lift:true,rental:true}

test('compares only the trip mountains in their original order with one shared set of options',()=>{
  const columns=compareTripCosts(mountains,settings,{})
  assert.deepEqual(columns.map(c=>c.id),['wisp','wt','ss'])
  assert.deepEqual(columns.map(c=>c.cost.perPerson),[396,400,400])
  assert.deepEqual(columns.map(c=>c.extraPerPerson),[0,4,4])
  const lodging=compareTripCosts(mountains,{...settings,lift:false,rental:false},{})
  assert.deepEqual(lodging.map(c=>c.cost.total),[440,400,440])
  assert.deepEqual(lodging.map(c=>c.extraPerPerson),[10,0,10])
})

test('edits affect only the chosen resort and toggling rentals preserves its price',()=>{
  const edits={wt:{rental:25,lodging:180}}
  const without=compareTripCosts(mountains,{...settings,rental:false},edits)
  assert.equal(without[1].cost.rentalPer,0)
  const result=compareTripCosts(mountains,settings,edits)
  assert.deepEqual(result.map(c=>c.cost.perPerson),[396,340,400])
  assert.equal(estimateFor('Whitetail').rental,50)
  assert.equal(compareTripCosts(mountains.slice(0,1),settings,{})[0].extraPerPerson,0)
})

test('equal totals across different lodging and pass rates stay tied',()=>{
  const group={...settings,people:3,nights:1,days:1,rental:false}
  const pair=compareTripCosts(mountains.slice(0,2),group,{wt:{lodging:205}})
  assert.deepEqual(pair.map(c=>c.extraPerPerson),[0,0])
})

test('the full Airbnb quote replaces nightly rates once, independent of votes and nights',()=>{
  const lodging={totalCents:120050,people:5,mountainId:null}
  for(const nights of [0,1,3]){
    const costs=compareTripCosts(mountains,{...settings,people:1,nights},{wisp:{lodging:500}},lodging)
    for(const c of costs){
      assert.equal(c.sharedStay,true)
      assert.equal(c.cost.lodgingTotal,1200.50)
      assert.equal(c.cost.lodgingPer,240.10)
    }
    assert.equal(costs[0].cost.total,2630.50)
  }
})

test('a quote for one resort preserves other nightly estimates and compares equal group sizes',()=>{
  const lodging={totalCents:60000,people:3,mountainId:'wisp'}
  const options={...settings,rental:false,lift:false,nights:2}
  const cols=compareTripCosts(mountains,options,{},lodging)
  assert.deepEqual(cols.map(c=>c.sharedStay),[true,false,false])
  assert.deepEqual(cols.map(c=>c.cost.total),[600,400,440])
  assert.equal(cols[0].cost.lodgingPer,200)
  assert.equal(cols[0].extraPerPerson,200/3)
  assert.equal(compareTripCosts(mountains,options,{},null)[0].cost.lodgingTotal,440)
})
