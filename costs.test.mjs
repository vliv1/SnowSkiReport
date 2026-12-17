import test from 'node:test'
import assert from 'node:assert/strict'
import {tripCost, estimateFor, defaultEstimate} from './src/costs.ts'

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
