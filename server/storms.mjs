import {resorts} from '../src/resorts.ts'
import {HOUR, currentForecast, usableStormFeed} from '../src/storms.ts'
import {parseStormModel, requestStorms} from '../src/stormModel.ts'
import {readStormFeed, saveStormFeed} from './storage.mjs'

export const parseStorms = (payload,now) => parseStormModel(payload,now,resorts)

function complete(feed,now) {
  return usableStormFeed(feed,now) && resorts.every(r=>feed.mountains[r.name])
}

export function createStormReader({
  read=readStormFeed, write=saveStormFeed, request=requestStorms,
}={}) {
  let cache, lastGood

  async function refresh(entry) {
    try {
      const stored=await read()
      if (complete(stored,Date.now()) && (!lastGood || stored.checked>lastGood.checked)) lastGood=stored
    } catch {
      console.warn('Shared storm cache read failed. Check the Neon schema and permissions.')
    }
    if (lastGood && currentForecast(lastGood,Date.now())) {
      entry.expires=Math.min(lastGood.checked+1800000,lastGood.hour+HOUR)
      return lastGood
    }

    let feed
    try {
      feed=await request(resorts)
    } catch (err) {
      // Log only the HTTP status or error type, never request credentials.
      const reason=/^Storm forecast HTTP \d{3}$/.test(err?.message) ? err.message : err?.name
      console.warn('Featured storm refresh failed.',reason)
      entry.expires=Date.now()+60000
      if (complete(lastGood,Date.now())) return lastGood
      throw err
    }
    if (!complete(feed,Date.now())) {
      // Let the browser fill individual gaps. Keep the last complete copy.
      entry.expires=Date.now()+60000
      return feed
    }
    lastGood=feed
    entry.expires=Math.min(feed.checked+1800000,feed.hour+HOUR)
    try {await write(feed)}
    catch {console.warn('Shared storm cache write failed. Serving the current forecast from memory.')}
    return feed
  }

  // Share one in-flight request across the public endpoint, collector and push.
  return function storms() {
    if (cache && cache.expires>Date.now()) return cache.promise
    const entry={expires:Infinity,promise:null}
    entry.promise=refresh(entry)
    cache=entry
    return entry.promise
  }
}

export const storms=createStormReader()
