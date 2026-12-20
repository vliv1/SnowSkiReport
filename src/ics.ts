// Minimal RFC 5545 calendar export for a decided trip day. All-day event, so
// it drops onto the date without a timezone to confuse. No dependencies.
export interface CalEvent {
  title: string
  date: string        // YYYY-MM-DD, the ski day
  location?: string
  description?: string
}

const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1').replace(/\r?\n/g, '\\n')
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
const plusDay = (date: string) =>
  new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10).replace(/-/g, '')

export function buildIcs(ev: CalEvent): string {
  const day = ev.date.replace(/-/g, '')
  const uid = stamp(new Date()) + '-' + Math.random().toString(16).slice(2) + '@carvebound.com'
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Carvebound//Trip//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp(new Date()),
    'DTSTART;VALUE=DATE:' + day, 'DTEND;VALUE=DATE:' + plusDay(ev.date),
    'SUMMARY:' + esc(ev.title),
    ev.location ? 'LOCATION:' + esc(ev.location) : '',
    ev.description ? 'DESCRIPTION:' + esc(ev.description) : '',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n')
}

export function downloadIcs(ev: CalEvent) {
  const blob = new Blob([buildIcs(ev)], {type: 'text/calendar;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = (ev.title.replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '') || 'ski-trip') + '.ics'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
