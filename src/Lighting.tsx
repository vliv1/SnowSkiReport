import {clearNight} from './skyEffects'
import type {Light,SkyData} from './weather'

import {Moonlight} from './Moon'

export function Air({sky,light,wind,mode,scene}:{scene:string;sky?:SkyData;light:Light;wind:number;mode:string}){
  const storm=mode==='Snowstorm'
  const fog=mode==='Fog'||(mode==='Auto'&&sky?.fog)
  const clouds=storm?88:mode==='Clouds'?95:mode==='Off'?0:mode==='Auto'?sky?.clouds??0:40
  const duration=1450/(12+wind)
  return <>
    <div aria-hidden className={'light-layer '+light}/>
    {clearNight(light,mode,sky?.clouds,fog,scene)&&<div className="polar-sky" aria-hidden="true">
      <div className="aurora"/><i/><i/>
    </div>}
    {light==='Night' &&<Moonlight clouds={fog?95:clouds}/>}
    {mode!=='Off'&&<>
      <div className="cloud-bank" aria-hidden style={{opacity:clouds/125,animationDuration:duration+'s'}}/>
      <div className="cloud-bank high" aria-hidden style={{opacity:clouds/185,animationDuration:duration*1.7+'s'}}/>
      {(fog||storm)&&<div className="mist" aria-hidden style={{opacity:fog?.85:.32}}/>}
    </>}
  </>
}
