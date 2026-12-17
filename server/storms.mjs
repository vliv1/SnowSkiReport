import {resorts} from '../src/resorts.ts'
import {HOUR} from '../src/storms.ts'
import {parseStormModel, requestStorms} from '../src/stormModel.ts'

export const parseStorms = (payload,now) => parseStormModel(payload,now,resorts)

let cache
export function storms() {
  const now = Date.now()
  if (cache && cache.expires > now) return cache.promise
  const entry = {expires:Math.min(now+900000,(Math.floor(now/HOUR)+1)*HOUR), promise:requestStorms(resorts)}
  entry.promise.catch(()=>{entry.expires=Date.now()+60000})
  cache = entry
  return entry.promise
}
