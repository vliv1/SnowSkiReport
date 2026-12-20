import type {Light} from './weather'

// Decorative only. Missing observations should never imply a clear sky.
export function clearNight(light:Light,mode:string,clouds?:number,fog?:boolean,scene?:string){
  return light==='Night' && (mode==='Off' ||
    (mode==='Auto' && !fog && scene==='Dry' && clouds!==undefined && clouds<=30))
}
