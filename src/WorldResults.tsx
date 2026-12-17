import {lazy, Suspense, useEffect, useState} from 'react'
import {useInfiniteQuery, useQueries} from '@tanstack/react-query'
import {ArrowUpRight, Check, MapPin, MountainSnow, Plus, RefreshCw} from 'lucide-react'
import {activeResorts, batches, toResort, type DirectoryState, type Page, type SearchProps} from './directory'
import {miles, type Resort} from './resorts'
import {pilots} from './trails'

const Atlas=lazy(()=>import('./Atlas'))

async function request(params:Record<string,string>, signal:AbortSignal):Promise<Page> {
  const response=await fetch('/api/resorts?'+new URLSearchParams(params),{
    signal:AbortSignal.any([signal,AbortSignal.timeout(12000)]),
  })
  if (!response.ok) throw Error('Search unavailable')
  const page:Page=await response.json()
  if (!Array.isArray(page?.items) || !Number.isInteger(page.total)) throw Error('Invalid directory')
  page.items.forEach(toResort)
  return page
}

export function useDirectory(additions:Resort[]):DirectoryState {
  const ids=additions.map(r=>r.id!)
  const pages=useQueries({queries:(ids.length ? batches(ids,50) : [[]]).map(group=>({
    queryKey:['directory',group],
    queryFn:({signal}:{signal:AbortSignal})=>request(group.length ? {ids:group.join(',')} : {},signal),
    staleTime:3600000,retry:1,
  }))})
  const first=pages[0].data
  const items=pages.flatMap(({data},i)=>data?.items.filter(item=>!item.featured || i===0)??[])
  return {active:activeResorts(items,additions),total:first?.total,source:first?.source,
    unavailable:pages.some(p=>p.isError)}
}

export function WorldResults({query,saved,open,toggle,point,clear}:SearchProps) {
  const [term,setTerm]=useState('')
  const [map,setMap]=useState(false)
  useEffect(()=>{
    const timer=setTimeout(()=>setTerm(query),280)
    return ()=>clearTimeout(timer)
  },[query])
  const valid=/[\p{L}\p{N}]/u.test(query)
  const results=useInfiniteQuery({
    queryKey:['directory-search',term],enabled:valid && !!term && term===query,
    initialPageParam:0, staleTime:300000,retry:1,
    queryFn:({signal,pageParam})=>request({q:term,offset:String(pageParam)},signal),
    getNextPageParam:(last,_all,offset)=>{
      const next=offset+last.items.length
      return last.items.length && next<last.matched ? next : undefined
    },
  })
  const page=results.data?.pages[0]
  const items=results.data?.pages.flatMap(p=>p.items)??[]
  const busy=term!==query || results.isPending
  return <section className="directory" aria-label="Worldwide ski areas">
    <div className="directory-heading">
      <div>
        <h2>Find a mountain</h2>
        <p role="status">{!valid ? 'Enter a resort, region or country.' : busy ? 'Searching worldwide…'
          : !page ? 'The directory is unavailable. You can still browse your saved mountains.'
          : !page.matched ? 'No matches. Try a shorter name, state or country.'
          : page.matched.toLocaleString()+' '+(page.matched===1?'match':'matches')+' · Select a name to preview'}</p>
        {page?.source==='snapshot' && <small>Using the bundled directory from {page.asOf}</small>}
      </div>
      <div className="flex gap-2 flex-wrap">
        {!busy && !!items.length && <button className="location" aria-pressed={map} onClick={()=>setMap(!map)}>
          <MapPin/>{map?'Hide map':'Map results'}</button>}
        <button className="location" onClick={clear}>Clear search</button>
      </div>
    </div>
    {valid && !busy && map && !!items.length && <Suspense fallback={<p role="status">Loading map…</p>}>
      <small>Showing {items.length} of {page?.matched} matches on the map</small>
      <Atlas list={items.map(toResort)} open={open}/>
    </Suspense>}
    {valid && !busy && items.map(item=>{
      const r=toResort(item)
      const added=saved.includes(r.name)
      return <div key={item.id} className="area-row">
        <button className="area-profile" onClick={()=>open(r)} aria-label={'View '+r.name}>
          <span className="area-icon"><MountainSnow/></span>
          <span><b>{r.name} <ArrowUpRight aria-hidden="true"/></b>
            <span>{r.region}{point && ' · '+miles(r,point).toLocaleString()+' mi away'}</span>
            <small>{item.elevation!=null && 'High point ~'+Math.round(item.elevation*3.28084).toLocaleString()+' ft · '}
              {pilots[r.name]?'Weather, radar & trail map':'Weather & radar'}</small>
          </span>
        </button>
        <button className="area-save" aria-pressed={added} aria-label={(added?'Remove ':'Add ')+r.name+(added?' from':' to')+' My Mountains'}
          onClick={()=>toggle(r)}>{added?<><Check/>Saved</>:<><Plus/>Add mountain</>}</button>
      </div>
    })}
    {valid && !busy && results.isError && <button className="location mt-4" onClick={()=>results.isFetchNextPageError?results.fetchNextPage():results.refetch()}>
      <RefreshCw/>Retry search</button>}
    {results.hasNextPage && !results.isError && !busy && <button className="location mx-auto mt-5"
      disabled={results.isFetchingNextPage} onClick={()=>results.fetchNextPage()}>
      {results.isFetchingNextPage?'Loading…':'Show more · '+items.length+' of '+page?.matched}</button>}
  </section>
}
