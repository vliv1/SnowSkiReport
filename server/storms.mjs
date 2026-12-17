import {resorts} from '../src/resorts.ts'
import {HOUR} from '../src/storms.ts'
import {parseStormModel, requestStorms} from '../src/stormModel.ts'

export const parseStorms = (payload,now) => parseStormModel(payload,now,resorts)

let cache, lastGood
export function storms() {
  const now = Date.now()
  if (cache && cache.expires > now) return cache.promise
  // Hold a fresh feed for half an hour (the model updates hourly), which also
  // keeps the heavy upstream request well under Open-Meteo's per-IP limit.
  const entry = {expires:Math.min(now+1800000,(Math.floor(now/HOUR)+1)*HOUR), promise:null}
  entry.promise = requestStorms(resorts).then(
    feed => {lastGood = feed; return feed},
    err => {
      // Open-Meteo rate-limits by IP, and on a shared host (e.g. Render) this
      // large request is throttled first. Keep serving the last good feed —
      // the tracker flags it as cached — and retry shortly instead of a 503.
      entry.expires = Date.now()+60000
      if (lastGood) return lastGood
      throw err
    },
  )
  cache = entry
  return entry.promise
}
