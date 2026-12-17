export interface Conditions {
  temp:number
  wind:number
  days:{day:string; inches:number}[]
}
export const defaults = { target:6, ideal:25, windLimit:15, radius:150, days:3 }
export type Preferences = typeof defaults

export function evaluate(data:Conditions, prefs:Preferences, distance?:number) {
  const days=data.days.slice(0,prefs.days)
  if(days.length!==prefs.days || days.some(d=>!Number.isFinite(d.inches)||d.inches<0) ||
    !Number.isFinite(data.temp)||!Number.isFinite(data.wind)) return
  const snow=Math.round(days.reduce((sum,d)=>sum+d.inches,0)*10)/10
  const powder=Math.min(1,snow/prefs.target)
  const comfort=Math.max(0,1-Math.abs(data.temp-prefs.ideal)/20)
  const calm=Math.max(0,1-Math.max(0,data.wind-prefs.windLimit)/20)
  const match=Math.round(55*powder+25*comfort+20*calm)
  const trip=distance===undefined ? undefined :
    Math.round(match*Math.max(0,1-0.5*distance/prefs.radius))
  return {snow,match,trip,days}
}
