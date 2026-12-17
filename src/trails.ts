import {catalog} from './catalog'
import sources from './sources.json'
export const states=['Open','Closed','Unknown']
const ratings:Record<string,string>={novice:'Novice',easy:'Easy',intermediate:'Intermediate',advanced:'Advanced',expert:'Expert',freeride:'Freeride'}
export const levels=[...Object.values(ratings),'Unrated']
type Pilot={key:string;report:string;cams?:string;map?:string;trails:{name:string;id:string;level:string}[]}
export const pilots:Record<string,Pilot>=Object.fromEntries(Object.entries(sources).map(([name,[key,report]])=>{
  const pa=key==='wt'||key==='lm'
  return [name,{key,report,
    cams:pa?report.replace('lift-and-terrain-status','mountain-cams'):undefined,
    map:pa?report.replace('mountain-conditions/lift-and-terrain-status','about-the-mountain/trail-map'):undefined,
    trails:catalog[key].map(([id,name,rating])=>({id,name,level:ratings[rating]??'Unrated'}))}]
}))
export type MapProps={area:string;visible:{id:string;state:string}[];selected?:string;select:(id:string)=>void}
