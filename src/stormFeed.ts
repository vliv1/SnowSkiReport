import type {Resort} from './resorts.ts'
import {batches} from './directory.ts'
import {requestStorms} from './stormModel.ts'
import {combineStorms, currentForecast, usableStormFeed, type StormFeed} from './storms.ts'

async function featuredStorms(list:Resort[],signal:AbortSignal):Promise<StormFeed> {
  let shared:StormFeed | undefined
  try {
    const response=await fetch('/api/storms',{
      signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
    })
    if (response.ok) {
      const feed=await response.json()
      if (usableStormFeed(feed,Date.now())) shared=feed
    }
  } catch {
    signal.throwIfAborted()
  }

  // A host outage or partial response must not take the featured mountains
  // out of Pulse. Use the same validated model as the directory mountains.
  const missing=shared && currentForecast(shared,Date.now())
    ? list.filter(r=>!shared.mountains[r.name]) : list
  if (shared && !missing.length) return shared
  try {
    const direct=await requestStorms(missing,signal)
    return shared ? combineStorms([shared,direct]) : direct
  } catch (err) {
    signal.throwIfAborted()
    if (shared) return shared
    throw err
  }
}

export async function loadStormFeed(resorts:Resort[],signal:AbortSignal,previous?:StormFeed) {
  signal.throwIfAborted()
  const featured=resorts.filter(r=>!r.id)
  const added=resorts.filter(r=>r.id)
  const results=await Promise.allSettled([
    ...(featured.length?[featuredStorms(featured,signal)]:[]),
    ...batches(added,25).map(group=>requestStorms(group,signal)),
  ])
  signal.throwIfAborted()
  const feeds=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[])
  if (!feeds.length) throw Error('Storm feed unavailable')
  // A failed group can retain its previous readings, with the original
  // timestamps, even when another group refreshed successfully.
  if (previous) {
    const now=Date.now()
    const retained:StormFeed[]=[]
    for (const r of resorts) {
      const storm=previous.mountains[r.name]
      if (!storm || feeds.some(f=>f.mountains[r.name])) continue
      const {hour,checked}=previous.times?.[r.name] ?? previous
      const cached={hour,checked,mountains:{[r.name]:storm}}
      if (usableStormFeed(cached,now)) retained.push(cached)
    }
    feeds.push(...retained)
  }
  return combineStorms(feeds)
}
