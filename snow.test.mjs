import test from 'node:test'
import assert from 'node:assert/strict'
import {fetchSnow, parseSnow} from './server/snow.mjs'
import {endpoints, fetchReport} from './server/providers.mjs'

const published = Date.parse('2026-12-16T13:00:00Z')
const stamp = '<div class="title-date"><span>December 16, 2026 8:00 AM</span></div>'
const reading = (name, value) => '<div class="snow-text"><h6>' + name + '</h6><h3>' + value + '</h3></div>'
const mountain = stamp + reading('Season Total', '40.5”') + reading('Current Base', '12&quot; – 24″') +
  reading('Last 24 hrs.', '0”') + reading('Last 48 hrs.', '6”')

test('Wisp reports season, base range and an explicit zero for the last day', () => {
  const checked = published + 18 * 3600000
  assert.deepEqual(parseSnow('wisp', mountain, checked), {
    checked, published, season:40.5, base:[12, 24], last24:0, status:'reported',
  })
})

test('empty fields, unrecognized units and broken ranges never become measurements', () => {
  for (const value of ['”', '', 'Trace', '-2″', '5 cm', '40–20″', '8–', '8–9–10″']) {
    const result = parseSnow('wg', stamp + reading('Season Total', value) + reading('Current Base', value), published)
    assert.equal(result.season, null)
    assert.equal(result.base, null)
    assert.equal(result.status, 'unavailable')
  }
  assert.equal(parseSnow('wisp', reading('Current Base', '24”'), published).base, null)
})

test('expired and future reports keep their date without displaying snow totals', () => {
  for (const now of [published - 600000, published + 48 * 3600000 + 1]) {
    assert.deepEqual(parseSnow('wisp', mountain, published, now), {
      checked:published, published, status:'stale', season:null, base:null, last24:null,
    })
  }
})

test('Timberline distinguishes an undated report from annual averages and partial base ranges', () => {
  const row = (name, value) => '<p class="resort-info-title">' + name + '</p><p>' + value + ' in</p>'
  const partial = row('Average Snowfall', 170) + row('Base Lo', 0) + row('Snow Last 24 Hours', 4)
  assert.equal(parseSnow('tm', partial).base, null)
  assert.deepEqual(parseSnow('tm', partial + row('Base Hi', 16), published), {
    published:null, checked:published, season:null, base:[0,16], last24:4, status:'undated',
  })
})

function vail(settings = {}, data = {}) {
  return 'FR.snowReportSettings = ' + JSON.stringify({
    SnowAndWebcamResortId:1, HideSnowReport:false, ShowTotalSeasonSnowfall:true,
    BaseDepth:true, Show24Hr:true, ...settings,
  }) + '; FR.snowReportData = ' + JSON.stringify({
    CurrentSeason:{Inches:'70'}, BaseDepth:{Inches:'30'}, TwentyFourHourSnowfall:{Inches:'4'},
    LastUpdatedText:'Updated December 16, 2026 at 5:35 AM MST', ...data,
  }) + ';'
}

test('Vail checks the resort, publication timezone, units and display flags', () => {
  assert.deepEqual(parseSnow('va', vail(), published), {
    checked:published, published:Date.parse('2026-12-16T12:35Z'), season:70, base:[30,30], last24:4, status:'reported',
  })
  assert.throws(() => parseSnow('wb', vail(), published), /Unexpected/)
  assert.equal(parseSnow('va', vail({HideSnowReport:true}), published).status, 'unavailable')
  const disabled = vail({BaseDepth:false, Show24Hr:false, ShowTotalSeasonSnowfall:false})
  assert.equal(parseSnow('va', disabled, published).status, 'unavailable')
  const partial = parseSnow('va', vail({}, {CurrentSeason:{Centimeters:'178'}}), published)
  assert.equal(partial.season, null)
  assert.deepEqual(partial.base, [30,30])
  assert.equal(parseSnow('va', vail({}, {LastUpdatedText:'Unknown'}), published).base, null)
})

test('terrain and snow share a single page request without mixing sources or reports', async t => {
  const terrain = '<tr><td data-title="Run Name">Bear Paw</td><td data-title="Status" class="open"></td></tr>'
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, endpoints.get('wisp'))
    return new Response(mountain + terrain)
  })
  const [snow, trails] = await Promise.all([fetchSnow('wisp'), fetchReport('wisp')])
  assert.equal(snow.source, endpoints.get('wisp'))
  assert.equal(snow.checked, trails.checked)
  assert.equal(trails.entries[0].name, 'Bear Paw')
  assert.equal(await fetchReport('wisp'), trails)
  await assert.rejects(fetchSnow('unknown'), /Unsupported/)
  assert.equal(request.mock.callCount(), 1)
})

test('the official snow link stays available even when the resort feed fails',async()=>{
  const {snowSource}=await import('./src/reportSources.ts')
  for(const key of ['wb','va','wt','lm','ss']){
    const terrain=new URL(endpoints.get(key))
    const source=new URL(snowSource(key,terrain.href))
    assert.equal(source.origin,terrain.origin)
    assert.equal(source.pathname,'/the-mountain/mountain-conditions/snow-and-weather-report.aspx')
  }
  for(const key of ['wisp','tm','wg']) assert.equal(snowSource(key,endpoints.get(key)),endpoints.get(key))
})
