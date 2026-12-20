import {useEffect,useId,useState,type CSSProperties} from 'react'
import {moonPhase,litDisc} from './lunarPhase'

function useMoon(){
  const [moon,update]=useState(()=>moonPhase(new Date()))
  useEffect(()=>{
    const refresh=()=>update(moonPhase(new Date()))
    const timer=setInterval(refresh,300000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  return moon
}

function Disc({moon}:{moon:ReturnType<typeof moonPhase>}){
  const id=useId()
  return <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id={id} cx="62%" cy="33%" r="70%">
        <stop stopColor="#fff"/><stop offset=".68" stopColor="#e2f3ff"/><stop offset="1" stopColor="#8db3dc"/>
      </radialGradient>
      <clipPath id={id+'lit'}><path d={litDisc(moon.fraction)} transform={moon.waxing?undefined:'translate(100 0) scale(-1 1)'}/></clipPath>
    </defs>
    <circle cx="50" cy="50" r="49" fill="#192c45" stroke="#9cbdda" strokeOpacity=".42"/>
    <g clipPath={'url(#'+id+'lit)'}>
      <circle cx="50" cy="50" r="49" fill={'url(#'+id+')'}/>
      <g fill="#6586a9" opacity=".14">
        <path d="M8 40Q17 14 33 22T45 44L32 47 27 63Q13 64 8 40M46 37Q55 28 61 36T75 40Q88 51 74 59L57 50Z"/>
        <circle cx="64" cy="21" r="9"/><circle cx="84" cy="32" r="5"/>
        <circle cx="59" cy="68" r="6"/><circle cx="44" cy="79" r="4"/>
      </g>
    </g>
  </svg>
}

export function MoonSummary(){
  const moon=useMoon()
  return <span className="moon-summary" title="Current lunar phase and illuminated fraction">
    <Disc moon={moon}/>{moon.name}<span>{moon.percent}% illuminated</span>
  </span>
}

export function Moonlight({clouds}:{clouds:number}){
  const moon=useMoon()
  const light=moon.fraction*(1-clouds*.007)
  return <div aria-hidden="true" className="moonlight" style={{'--light':light,'--clarity':1-clouds*.006} as CSSProperties}>
    <div className="night-stars"/>
    <div className="lunar-disc"><Disc moon={moon}/></div>
  </div>
}
