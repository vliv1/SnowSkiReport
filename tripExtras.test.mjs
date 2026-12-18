import test from 'node:test'
import assert from 'node:assert/strict'
import {passOf, passLabels} from './src/passes.ts'
import {suitsLevel, dominant, terrainOf} from './src/ability.ts'
import {buildIcs} from './src/ics.ts'

test('passes map known resorts and ignore unknown ones', () => {
  assert.equal(passOf('Vail'), 'epic')
  assert.equal(passOf('Snowshoe'), 'ikon')
  assert.equal(passOf('Wisp Resort'), 'indy')
  assert.equal(passOf('Nowhere Hill'), null)
  assert.equal(passLabels.epic, 'Epic')
})

test('ability matches levels to terrain and finds the dominant one', () => {
  assert.equal(suitsLevel('Vail', 'advanced'), true)       // 53% black
  assert.equal(suitsLevel('Seven Springs', 'advanced'), false) // 17% black, below threshold
  assert.equal(dominant('Vail'), 'advanced')
  assert.equal(dominant('Whistler Blackcomb'), 'intermediate')
  assert.equal(terrainOf('Nowhere Hill'), null)
})

test('ics builds an all-day VEVENT spanning one day', () => {
  const ics = buildIcs({title: 'Trip, with comma', date: '2026-12-19', location: 'Vail, CO'})
  assert.match(ics, /BEGIN:VCALENDAR/)
  assert.match(ics, /DTSTART;VALUE=DATE:20261219/)
  assert.match(ics, /DTEND;VALUE=DATE:20261220/)      // next day
  assert.match(ics, /SUMMARY:Trip\\, with comma/)     // comma escaped
  assert.ok(ics.includes('\r\n'))                     // CRLF line breaks
})
