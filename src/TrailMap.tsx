import {useRef,useEffect,useState} from 'react'
import maplibre from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {useQuery} from '@tanstack/react-query'
import type {MapProps} from './trails'
import type {FeatureCollection,MultiLineString} from 'geojson'

type Lines=FeatureCollection<MultiLineString,{id:string;name:string;state?:string}>
export default function TrailMap({area,visible,selected,select}:MapProps){
  const node=useRef<HTMLDivElement>(null)
  const [map,ready]=useState<maplibre.Map>()
  const [failed,fail]=useState(false)
  const q=useQuery({queryKey:['lines',area],queryFn:async():Promise<Lines>=>{
    const res=await fetch('/trails/'+area+'.geojson')
    if(!res.ok)throw Error('Routes unavailable')
    return res.json()
  },staleTime:Infinity})
  useEffect(()=>{
    let m:maplibre.Map|undefined
    try{
      m=new maplibre.Map({container:node.current!,style:'https://tiles.openfreemap.org/styles/liberty',scrollZoom:false})
      m.addControl(new maplibre.NavigationControl())
      m.on('error',()=>fail(true))
      m.on('load',()=>{
        if(!m)return
        m.addSource('runs',{type:'geojson',data:{type:'FeatureCollection',features:[]},attribution:'© OpenStreetMap contributors'})
        m.addLayer({id:'halo',source:'runs',type:'line',paint:{'line-width':7,'line-color':'#0a1934'}})
        m.addLayer({id:'lines',source:'runs',type:'line',paint:{'line-width':4,
          'line-color':['match',['get','state'],'Open','#29e7a5','Closed','#ff646e','#92b5e5']}})
        m.addLayer({id:'hit',source:'runs',type:'line',paint:{'line-width':15,'line-opacity':0}})
        m.on('click','hit',e=>{const id=e.features?.[0].properties.id;if(id)select(id)})
        m.on('mouseenter','hit',()=>{if(m)m.getCanvas().style.cursor='pointer'})
        m.on('mouseleave','hit',()=>{if(m)m.getCanvas().style.cursor=''})
        ready(m)
      })
    }catch{fail(true)}
    return ()=>m?.remove()
  },[select])
  const key=JSON.stringify(visible)
  const fit=(id?:string)=>{
    if(!q.data||!map)return
    const b=new maplibre.LngLatBounds()
    for(const line of q.data.features)if(!id||line.properties.id===id)
      for(const part of line.geometry.coordinates)for(const [x,y] of part)b.extend([x,y])
    if(!b.isEmpty())map.fitBounds(b,{padding:38,duration:0,maxZoom:16})
  }
  useEffect(()=>{
    if(!map||!q.data)return
    const status=new Map(visible.map(t=>[t.id,t.state]))
    const features=q.data.features.filter(f=>status.has(f.properties.id)).map(f=>({
      ...f,properties:{...f.properties,state:status.get(f.properties.id)}
    }))
    map.getSource<maplibre.GeoJSONSource>('runs')?.setData({...q.data,features})
    map.setPaintProperty('halo','line-color',['case',['==',['get','id'],selected??''],'#ffe26f','#0a1934'])
    map.setPaintProperty('halo','line-width',['case',['==',['get','id'],selected??''],11,7])
  },[map,q.data,key,selected])
  useEffect(()=>{fit()},[map,q.data])
  return <>
    <div className="run-map" ref={node}/>
    {(failed||q.isError)&&<p>Map data may be incomplete. Check the official resort map.</p>}
    <div className="flex gap-3 my-3 flex-wrap">
      <button className="location" onClick={()=>fit()}>All terrain</button>
      <button className="location" disabled={!selected} onClick={()=>fit(selected)}>Zoom to trail</button>
    </div>
  </>
}
