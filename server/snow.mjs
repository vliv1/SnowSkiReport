import {endpoints, mountainReportTime, reportPage} from './providers.mjs'

// These resorts publish a separate report with IDs distinct from the terrain feed.
const snowIds = new Map([['va', 1], ['wb', 80], ['ss', 585], ['wt', 0], ['lm', 206]])
const empty = {season: null, base: null, last24: null}
const maxAge = 48 * 3600000

function inches(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const text = String(value).trim().replace(/&(?:quot|rdquo|#34|#8221|#8243);/gi, '"')
  const match = text.match(/^(\d{1,4}(?:\.\d+)?)\s*(?:["”″]|in\.?|inches)?$/i)
  return match ? Number(match[1]) : null
}

function range(low, high = low) {
  return low !== null && high !== null && high >= low ? [low, high] : null
}

function mountainReport(html) {
  const fields = new Map()
  for (const [, name, value] of html.matchAll(/class="snow-text">\s*<h6>([^<]+)<\/h6>\s*<h3>([^<]*)<\/h3>/gi)) {
    fields.set(name.trim().toLowerCase(), value)
  }
  const depths = fields.get('current base')?.split(/[-–—]|&ndash;|\bto\b/i).map(inches) ?? []
  return {
    published: mountainReportTime(html),
    season: inches(fields.get('season total')),
    base: depths.length === 1 || depths.length === 2 ? range(depths[0], depths[1]) : null,
    last24: inches(fields.get('last 24 hrs.')),
  }
}

function timberline(html) {
  const fields = new Map()
  for (const [, name, value] of html.matchAll(/class="resort-info-title">([^<]+)<\/p>\s*<p>([^<]*)<\/p>/gi)) {
    fields.set(name.trim(), inches(value))
  }
  return {
    published: null,
    season: null, // "Average Snowfall" is a climate statistic.
    base: range(fields.get('Base Lo') ?? null, fields.get('Base Hi') ?? null),
    last24: fields.get('Snow Last 24 Hours') ?? null,
  }
}

function vailReport(key, html) {
  const settings = JSON.parse(html.match(/FR\.snowReportSettings\s*=\s*(\{[^\n]+?\});/)?.[1] ?? 'null')
  if (settings?.SnowAndWebcamResortId !== snowIds.get(key)) throw Error('Unexpected snow report')
  if (settings.HideSnowReport !== false) return {...empty, published: null}
  const data = JSON.parse(html.match(/FR\.snowReportData\s*=\s*(\{[^\n]+?\});/)?.[1] ?? 'null')
  const updated = data?.LastUpdatedText?.match(/^Updated (.+) at (\d{1,2}:\d{2} [AP]M [EMCP][DS]T)$/i)
  return {
    published: updated ? Date.parse(updated[1] + ' ' + updated[2]) : null,
    season: settings.ShowTotalSeasonSnowfall === true ? inches(data?.CurrentSeason?.Inches) : null,
    base: settings.BaseDepth === true ? range(inches(data?.BaseDepth?.Inches)) : null,
    last24: settings.Show24Hr === true ? inches(data?.TwentyFourHourSnowfall?.Inches) : null,
  }
}

export function parseSnow(key, html, checked = Date.now(), now = checked) {
  if (!endpoints.has(key)) throw Error('Unsupported resort')
  const report = snowIds.has(key) ? vailReport(key, html)
    : key === 'tm' ? timberline(html) : mountainReport(html)
  const {season, base, last24} = report
  const published = Number.isFinite(report.published) ? report.published : null
  const times = {checked, published}
  if (season === null && !base && last24 === null) return {...times, ...empty, status: 'unavailable'}
  if (published === null) {
    // Only Timberline's report is expected to lack a timestamp.
    if (key === 'tm') return {...times, ...report, status: 'undated'}
    return {...times, ...empty, status: 'unavailable'}
  }
  if (published > now + 300000 || now - published > maxAge) return {...times, ...empty, status: 'stale'}
  return {...times, season, base, last24, status: 'reported'}
}

export async function fetchSnow(key) {
  if (!endpoints.has(key)) throw Error('Unsupported resort')
  const url = endpoints.get(key)
  const source = snowIds.has(key) ? new URL('snow-and-weather-report.aspx', url).href : url
  const {html, checked} = await reportPage(source)
  return {...parseSnow(key, html, checked, Date.now()), source}
}
