import {getMoonIllumination} from 'suncalc'

const phases=['New moon','Waxing crescent','First quarter','Waxing gibbous',
  'Full moon','Waning gibbous','Last quarter','Waning crescent']

export function moonPhase(date:Date){
  const {phase,fraction}=getMoonIllumination(date)
  // Give each primary phase a roughly one-day window around the exact event.
  const quarter=Math.round(phase*4)
  const index=Math.abs(phase-quarter/4)<1/60?(quarter*2)%8:Math.floor(phase*4)*2+1
  return {name:phases[index],fraction,percent:Math.round(fraction*100),waxing:phase<.5}
}

// The projected terminator is half an ellipse. Mirror the result for waning phases.
export function litDisc(fraction:number){
  const width=49*Math.abs(1-2*fraction)
  return 'M50 1A49 49 0 0 1 50 99A'+width+' 49 0 0 '+(fraction>.5?1:0)+' 50 1Z'
}
