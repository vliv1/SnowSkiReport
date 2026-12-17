import {useEffect, useRef, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import maplibre from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {roadLine, type Origin} from './drives'
import type {Resort} from './resorts'

export default function DriveMap({origin,resort}:{origin:Origin;resort:Resort}) {
  const root=useRef<HTMLDivElement>(null)
  const [failed,fail]=useState(false)
  const {data,isError,isPending,refetch}=useQuery({
    queryKey:['road',origin.latitude,origin.longitude,resort.name],
    queryFn:({signal})=>roadLine(origin,resort,signal),
    retry:false,gcTime:0,staleTime:Infinity,refetchOnReconnect:false,refetchOnWindowFocus:false,
  })
  useEffect(()=>{
    if (!root.current || !data) return
    let map:maplibre.Map | undefined
    try {
      const bounds=new maplibre.LngLatBounds()
      for (const p of data) bounds.extend(p)
      const view=map=new maplibre.Map({container:root.current,style:'https://tiles.openfreemap.org/styles/liberty',
        bounds,fitBoundsOptions:{padding:48,maxZoom:13},scrollZoom:false})
      view.addControl(new maplibre.NavigationControl(),'bottom-right')
      view.on('error',()=>fail(true))
      view.on('load',()=>{
        view.addSource('drive',{type:'geojson',data:{type:'Feature',properties:{},
          geometry:{type:'LineString',coordinates:data}}})
        view.addLayer({id:'casing',source:'drive',type:'line',paint:{'line-color':'#111d48','line-width':8}})
        view.addLayer({id:'route',source:'drive',type:'line',paint:{'line-color':'#15bdff','line-width':4}})
        for (const [i,point] of [data[0],data[data.length-1]].entries()) {
          const marker=new maplibre.Marker({color:i ? '#8140cb' : '#00769c'}).setLngLat(point).addTo(view)
          marker.getElement().setAttribute('aria-label',i ? resort.name : origin.name)
        }
      })
    } catch { fail(true) }
    return ()=>{map?.remove()}
  },[data,origin,resort])
  return <div className="drive-map">
    {isPending && <p role="status">Tracing your route…</p>}
    {isError && <p role="alert">Route unavailable. <button className="underline" onClick={()=>refetch()}>Retry map</button></p>}
    {failed && <p>Some map layers are unavailable. Use the directions link to review the route.</p>}
    {data && <div className="trip-map" aria-label={'Driving route from '+origin.name+' to '+resort.name} ref={root}/>}
  </div>
}
