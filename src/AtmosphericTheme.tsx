import {createContext,useContext,useEffect,useState,type ReactNode} from 'react'
import type {Light} from './weather'

const Motion=createContext({reduced:false,system:false,toggle:()=>{}})
const key='carvebound.reduceMotion'

export function MotionProvider({children}:{children:ReactNode}){
  const [media]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)'))
  const [system,setSystem]=useState(media.matches)
  const [saved,setSaved]=useState(()=>{
    try{return localStorage.getItem(key)==='true'}catch{return false}
  })
  useEffect(()=>{
    const sync=()=>setSystem(media.matches)
    media.addEventListener('change',sync)
    return ()=>media.removeEventListener('change',sync)
  },[media])
  const reduced=system||saved
  function toggle(){
    setSaved(!saved)
    try{localStorage.setItem(key,String(!saved))}catch{/* Session only */}
  }
  return <Motion.Provider value={{reduced,system,toggle}}>
    <div data-motion={reduced?'reduced':'standard'}>{children}</div>
  </Motion.Provider>
}
export const useReducedMotion=()=>useContext(Motion).reduced

export function MotionSetting(){
  const {reduced,system,toggle}=useContext(Motion)
  return <label className="motion-setting"><input type="checkbox" checked={reduced} disabled={system} onChange={toggle}/>
    Reduce motion{system?' · device setting':''}</label>
}

function localLight():Light{
  const hour=new Date().getHours()
  if(hour===6)return 'Sunrise'
  if(hour===18)return 'Sunset'
  return hour>6&&hour<18?'Day':'Night'
}

export function useHeaderLight(light?:Light){
  const [local,update]=useState(localLight)
  useEffect(()=>{
    const timer=setInterval(()=>update(localLight()),60000)
    return ()=>clearInterval(timer)
  },[])
  return light&&light!=='Unknown'?light:local
}

export function MountainLoading({label}:{label:string}){
  return <div className="mountain-loading" role="status"><span aria-hidden="true"/>{label}…</div>
}
