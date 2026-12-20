import {useState} from 'react'
import {Range} from './Range'
import {photos} from './photos'
import {legend} from './features'
import type {Resort} from './resorts'
import {Air} from './Lighting'
import type {Scene,Light,SkyData} from './weather'
import {Atmosphere} from './Atmosphere'

export function Scenery({r,card=false,night=false}:{r:Resort;card?:boolean;night?:boolean}){
  const photo=photos[r.name]
  const [failed,setFailed]=useState('')
  if(!photo || failed===r.name || location.protocol==='file:')return <Range seed={r.hue} night={night}/>
  return <img className="landscape" alt="" loading={card?'lazy':'eager'} src={photo.src}
    onError={()=>setFailed(r.name)}/>
}

export function Credits({r}:{r:Resort}){
  const photo=photos[r.name]
  if(!photo||location.protocol==='file:')return <small>Illustrated terrain</small>
  return <small>Resort photo · <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a> · {photo.license?
    <a target="_blank" rel="noreferrer" href={'https://creativecommons.org/licenses/'+photo.license+'/'}>
      CC {photo.license.replace('/',' ').toUpperCase()}</a>:'Public domain'} · Resized and cropped for display</small>
}

export type Reading={scene:Scene;wind:number;sky:SkyData}
export type LightingMode='Auto'|Exclude<Light,'Unknown'>
type Props={reading?:Reading;mode:string;lighting?:LightingMode}
export function Sky({reading,mode,lighting='Auto'}:Props){
  const light=lighting==='Auto'?reading?.sky.light??'Unknown':lighting
  const scene=mode==='Auto'?reading?.scene??'Unknown':mode==='Snowstorm'?'Snow':mode
  const wind=mode==='Snowstorm'?28:reading?.wind??8
  const strength=mode==='Auto'?reading?.sky.strength??1:mode==='Snowstorm'?2.4:1
  return <>
    <Air scene={scene} sky={reading?.sky} light={light} wind={wind} mode={mode}/>
    {(scene==='Snow'||scene==='Rain'||scene==='Mixed')&&
      <Atmosphere key={scene} scene={scene} wind={wind} strength={strength}/>}
  </>
}

export function Caption({reading,mode,lighting='Auto'}:Props){
  const scene=reading?.scene??'Unknown'
  const sky=reading?.sky
  const label=scene==='Unknown'?'Precipitation unavailable':sky?.fog?'Fog':scene==='Dry'?'No precipitation':scene==='Mixed'?'Rain and snow':scene
  const preview=[lighting,mode].filter(v=>v!=='Auto'&&v!=='Off')
  return <div className="scene-caption">
    <span className="conditions">{legend.startsWith('Sample')?'Sample':'Modeled now'} · {label}
      {sky&&sky.light!=='Unknown'&&' · '+sky.light}
      {sky?.local&&' · '+sky.local+' local'}</span>
    {!!preview.length&&<span className="conditions preview">{preview.join(' · ')} preview</span>}
  </div>
}
