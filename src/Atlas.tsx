import {useRef,useEffect,useState} from 'react'
import maplibre from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {resorts,type Resort} from './resorts'

export default function Atlas({list,open}:{list:Resort[];open:(r:Resort)=>void}){
  const root=useRef<HTMLDivElement>(null)
  const [error,fail]=useState(false)
  const [regional,focus]=useState(true)
  const names=JSON.stringify(list.map(r=>r.name))
  useEffect(()=>{
    const matches=resorts.filter(r=>JSON.parse(names).includes(r.name))
    const local=matches.filter(r=>r.lon>-82&&r.lon<-74)
    const places=regional&&local.length?local:matches
    if(!places.length)return
    let map:maplibre.Map|undefined
    fail(false)
    try{
      map=new maplibre.Map({container:root.current!,style:'https://tiles.openfreemap.org/styles/liberty',
        renderWorldCopies:false,scrollZoom:false})
      map.on('error',()=>fail(true))
      map.addControl(new maplibre.NavigationControl())
      const bounds=new maplibre.LngLatBounds()
      for(const r of places){
        const button=document.createElement('button')
        button.className='map-pin'
        button.textContent=places.length>7?'◆':r.name
        button.title=r.name
        button.setAttribute('aria-label','Open '+r.name)
        button.onclick=()=>open(r)
        new maplibre.Marker({element:button}).setLngLat([r.lon,r.lat]).addTo(map)
        bounds.extend([r.lon,r.lat])
      }
      map.fitBounds(bounds,{duration:0,maxZoom:11,padding:{top:55,bottom:55,left:70,right:70}})
    }catch{fail(true)}
    return ()=>map?.remove()
  },[names,regional,open])
  return <section>
    <div className="flex gap-2 my-3">
      <button className="location" aria-pressed={regional} onClick={()=>focus(true)}>Mid-Atlantic</button>
      <button className="location" aria-pressed={!regional} onClick={()=>focus(false)}>All results</button>
    </div>
    <div ref={root} className="atlas"/>
    {error&&<p>Map data unavailable. Select a resort from the cards below.</p>}
  </section>
}
