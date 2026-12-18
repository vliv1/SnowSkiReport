import {useQueries, useQuery} from '@tanstack/react-query'
import {operations, type Report} from './operations'
import {pilots} from './trails'
import {snowSource} from './reportSources'
import {resorts, type Resort} from './resorts'
import type {Reports} from './weekend'

export type SnowData = {
  season: number | null
  base: [number, number] | null
  last24: number | null
  published: number | null
  checked: number
  source: string
  status: 'reported' | 'undated' | 'stale' | 'unavailable'
}

const hasReport = (key:string) => !!key && !['snow','ch2','ni'].includes(key)
function reportOptions<T>(key:string, type:'reports'|'snow') {
  return {
    queryKey:[type==='reports'?'operations':'resort-snow', key],
    enabled:hasReport(key),
    queryFn:async ({signal}:{signal:AbortSignal}):Promise<T>=>{
      const response=await fetch('/api/'+type+'/'+key,{signal})
      if (!response.ok) throw Error('Report unavailable')
      return response.json()
    },
    staleTime:600000, refetchInterval:600000, retry:1,
  }
}

export function useReport(key:string) {
  const q=useQuery(reportOptions<Report>(key,'reports'))
  return {data:q.isError?undefined:q.data,pending:hasReport(key)&&q.isPending,
    retry:q.isError?()=>q.refetch():undefined,retrying:q.isFetching}
}

export function useSnow(r:Resort) {
  const {key,report}=pilots[r.name] ?? {key:'',report:undefined}
  return {enabled:hasReport(key),report:report?snowSource(key,report):undefined,query:useQuery(reportOptions<SnowData>(key,'snow'))}
}

const keys=resorts.map(r=>pilots[r.name].key)
export function useTripReports(now:number) {
  const snow=useQueries({queries:keys.map(key=>reportOptions<SnowData>(key,'snow'))})
  const terrain=useQueries({queries:keys.map(key=>reportOptions<Report>(key,'reports'))})
  const reports:Record<string,Reports>={}
  let pending=false
  resorts.forEach((resort,i)=>{
    if (!hasReport(keys[i])) return
    pending ||= snow[i].isPending || terrain[i].isPending
    const data:SnowData|undefined=snow[i].isError ? undefined : snow[i].data
    const report=terrain[i].isError ? undefined : terrain[i].data
    const trails=operations(report,now).total
    const base=data?.status==='reported' && data.published && now-data.published<=48*3600000 &&
      now-data.checked<=1800000 ? data.base : null
    reports[resort.name]={trails,base,baseTime:base ? data?.published ?? undefined : undefined,
      trailTime:trails ? report?.published ?? undefined : undefined}
  })
  return {reports,pending}
}
