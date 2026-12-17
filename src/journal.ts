import type {Sent} from './storms'
export interface Frame { at:number; snow:number; temp:number; wind:number }
export interface Snapshot extends Frame { name:string; day:string }
export interface Rule { past?:number; upcoming?:number; snow:number; wind:number; quiet:boolean }
export interface EventItem { name:string; at:number; text:string; alert:boolean }
export interface Journal { powder?:Sent; latest:Record<string,Snapshot>; events:EventItem[]; rules:Record<string,Rule>; read:number }
export const empty:Journal={latest:{},events:[],rules:{},read:0}

export function record(book:Journal, samples:Snapshot[], hour:number){
  let next=book
  for(const s of samples){
    const prev=next.latest[s.name]
    if(prev && s.at<=prev.at) continue
    const changes:string[]=[]
    const fresh=prev?.day!==s.day
    if(fresh) changes.push(s.day+' forecast '+s.snow+'″')
    else if(prev.snow!==s.snow) changes.push('Snow forecast '+prev.snow+'″ → '+s.snow+'″')
    if(!prev || prev.temp!==s.temp) changes.push(s.temp+'°F')
    if(!prev || prev.wind!==s.wind) changes.push('Wind '+s.wind+' mph')
    const rule=next.rules[s.name]
    const hits:string[]=[]
    if(rule && !(rule.quiet && (hour>=22 || hour<7))){
      if(rule.snow && s.snow>=rule.snow && (fresh || prev.snow<rule.snow)) hits.push('Snow goal reached')
      if(rule.wind && s.wind>=rule.wind && (!prev || prev.wind<rule.wind)) hits.push('High wind')
    }
    const event={name:s.name,at:s.at,alert:!!hits.length,text:[...hits,...changes].join(' · ')}
    next={...next,latest:{...next.latest,[s.name]:s},
      events:event.text?[event,...next.events].sort((a,b)=>b.at-a.at).slice(0,150):next.events}
  }
  return next
}

interface Hourly {time:number[]; temperature_2m:number[]; wind_speed_10m:number[]; snowfall:number[]}
export function validHours(h:Hourly,now:number,hours:number){
  if(!Array.isArray(h?.time)) throw Error('Missing hours')
  return h.time.flatMap((time,i)=>{
    const at=time*1000, temp=h.temperature_2m?.[i], wind=h.wind_speed_10m?.[i], cm=h.snowfall?.[i]
    if(![time,temp,wind,cm].every(Number.isFinite)||time%3600!==0||at>now||at<=now-hours*3600000||cm<0||wind<0)return []
    return [{seconds:time,temp,wind,cm}]
  })
}
export function frames(h:Hourly,now:number):Frame[]{
  const result=validHours(h,now,24).map(({seconds,temp,wind,cm})=>({
    at:seconds*1000,temp:Math.round(temp),wind:Math.round(wind),snow:+(cm/2.54).toFixed(2)
  }))
  if(!result.length) throw Error('No recent hours')
  return result
}
