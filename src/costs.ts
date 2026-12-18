import {confirmedCount,type Lodging,type Poll} from './tripTools.ts'

// Rough planning estimates in USD for the 2025–26 season. Real prices swing a
// lot with the date, how far ahead you book, age and whether you hold a season
// pass, and live rental/lift pricing isn't available to pull in — so every
// figure here is only a starting point and is editable in the planner.
// lodging is a whole-group nightly rate for a cabin or vacation rental; lift
// and rental are per person, per day.
export interface CostEstimate {lodging: number; lift: number; rental: number}

export const defaultEstimate: CostEstimate = {lodging: 220, lift: 95, rental: 50}

const byResort: Record<string, CostEstimate> = {
  'Whistler Blackcomb': {lodging: 380, lift: 185, rental: 60},
  'Vail': {lodging: 400, lift: 200, rental: 60},
  'Niseko United': {lodging: 300, lift: 80, rental: 45},
  'Chamonix': {lodging: 240, lift: 80, rental: 40},
  'Wisp Resort': {lodging: 220, lift: 95, rental: 48},
  'Whitetail': {lodging: 200, lift: 100, rental: 50},
  'Liberty Mountain': {lodging: 190, lift: 90, rental: 48},
  'Snowshoe': {lodging: 260, lift: 110, rental: 55},
  'Seven Springs': {lodging: 220, lift: 95, rental: 50},
  'Timberline Mountain': {lodging: 200, lift: 89, rental: 48},
  'Wintergreen Resort': {lodging: 230, lift: 95, rental: 50},
}

export function estimateFor(name: string): CostEstimate {
  return byResort[name] ?? defaultEstimate
}

export interface CostInput {
  people: number; nights: number; days: number
  rental: boolean; lift: boolean
  lodging: number; liftRate: number; rentalRate: number; stayCents?:number
}
export interface CostBreakdown {
  lodgingTotal: number; lodgingPer: number
  rentalPer: number; liftPer: number
  perPerson: number; total: number
}

export function tripCost(input: CostInput): CostBreakdown {
  const people = Math.max(1, input.people)
  const nights = Math.max(0, input.nights)
  const days = Math.max(0, input.days)
  const lodgingTotal = input.stayCents===undefined ? input.lodging * nights : input.stayCents / 100
  const lodgingPer = lodgingTotal / people
  const rentalPer = input.rental ? input.rentalRate * days : 0
  const liftPer = input.lift ? input.liftRate * days : 0
  const perPerson = lodgingPer + rentalPer + liftPer
  return {lodgingTotal, lodgingPer, rentalPer, liftPer, perPerson, total: lodgingTotal + people * (rentalPer + liftPer)}
}

export type CostSettings = Pick<CostInput,'people'|'nights'|'days'|'rental'|'lift'>
export type PriceEdits = Record<string, Partial<CostEstimate>>

export type BudgetMode='actual'|'preview'

export function budgetSize(poll:Pick<Poll,'votes'|'lodging'>,preview?:number,requested:BudgetMode='actual'){
  const confirmed=confirmedCount(poll.votes)
  const mode=confirmed?requested:'preview'
  const people=mode==='actual'?confirmed:preview||confirmed||poll.lodging?.people||1
  return {confirmed,people,mode}
}

export function compareTripCosts(
  mountains: {id:string; name:string}[], settings: CostSettings, edits: PriceEdits, lodging: Lodging|null=null
) {
  // Keep the group size the same across columns, including alternative resorts.
  const {people}=settings
  const columns = mountains.map(({id,name}) => {
    const rates = {...estimateFor(name), ...edits[id]}
    const sharedStay=!!lodging&&(lodging.mountainId===null||lodging.mountainId===id)
    const cost = tripCost({...settings,stayCents:sharedStay?lodging.totalCents:undefined, lodging:rates.lodging, liftRate:rates.lift, rentalRate:rates.rental})
    return {id,name,rates,cost,sharedStay}
  })
  const lowest = Math.min(...columns.map(c => c.cost.total))
  return columns.map(c => ({...c, extraPerPerson:(c.cost.total-lowest)/Math.max(1,people)}))
}
