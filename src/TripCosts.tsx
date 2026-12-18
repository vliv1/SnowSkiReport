import {useState,type CSSProperties} from 'react'
import {RotateCcw} from 'lucide-react'
import {compareTripCosts, type CostEstimate, type PriceEdits} from './costs'
import type {Poll} from './tripTools'
import './tripCosts.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:0,maximumFractionDigits:2})
const money = (value:number) => usd.format(value)

type FieldProps = {label:string; value:number; min?:number; max:number; change:(value:number)=>void}
function Amount({label,value,min=0,max,change}:FieldProps){
  const [draft,setDraft]=useState<string>()
  return <input type="number" aria-label={label} inputMode="numeric" min={min} max={max}
    value={draft??value} onBlur={()=>setDraft(undefined)}
    onChange={e=>{
      const next=e.target.value
      setDraft(next)
      if(next!=='') change(Math.min(max,Math.max(min,Math.round(Number(next)))))
    }}/>
}

const items = [
  {key:'lodging',title:'Lodging',unit:'Group / night',max:5000,subtotal:'lodgingPer'},
  {key:'rental',title:'Gear rental',unit:'Person / day',max:500,subtotal:'rentalPer'},
  {key:'lift',title:'Lift pass',unit:'Person / day',max:1000,subtotal:'liftPer'},
] as const

export function TripCosts({poll}:{poll:Poll}){
  const [override,setPeople]=useState<number>()
  const people=override??Math.max(1,poll.votes.length)
  const [nights,setNights]=useState(()=>(Date.parse(poll.end)-Date.parse(poll.start))/86400000)
  const [days,setDays]=useState(poll.days.length)
  const [rental,setRental]=useState(true)
  const [lift,setLift]=useState(true)
  const [edits,setEdits]=useState<PriceEdits>({})
  const columns=compareTripCosts(poll.mountains,{people,nights,days,rental,lift},edits)
  const hasDifference=columns.some(c=>c.extraPerPerson>0)
  const active=items.filter(item=>item.key==='lodging'||(item.key==='rental'?rental:lift))
  function changeRate(id:string,key:keyof CostEstimate,value:number){
    setEdits(current=>({...current,[id]:{...current[id],[key]:value}}))
  }

  return <section className="hub-panel trip-costs" aria-label="Trip cost comparison">
    <div className="tag">Group budget · USD</div>
    <h2>{columns.length>1?'Compare trip costs':'Trip cost estimate'}</h2>
    <p>Set your group size and what everyone needs. Lodging is split evenly across the group.</p>
    <div className="budget-settings">
      <label>People<Amount label="People" min={1} max={100} value={people} change={setPeople}/></label>
      <label>Nights<Amount label="Nights" max={365} value={nights} change={setNights}/></label>
      <label>Ski days<Amount label="Ski days" max={30} value={days} change={setDays}/></label>
      <div className="budget-includes">
        <label><input type="checkbox" checked={rental} onChange={e=>setRental(e.target.checked)}/>Ski or snowboard rentals</label>
        <label><input type="checkbox" checked={lift} onChange={e=>setLift(e.target.checked)}/>Lift passes</label>
      </div>
    </div>
    <div className="budget-caption">
      <p>Estimated prices for 2025–26. Edit the rates below to match your quotes.</p>
      <button className="location" disabled={!Object.keys(edits).length} onClick={()=>setEdits({})}><RotateCcw size={14}/>Reset prices</button>
    </div>
    <div className="budget-scroll" tabIndex={0} role="region" aria-label="Resort costs, scroll horizontally for more mountains">
      <table aria-label="Estimated costs by resort" style={{'--count':columns.length} as CSSProperties}>
        <thead><tr><th scope="col">Mountain<small>{columns.length} selected</small></th>
          {columns.map(c=><th scope="col" key={c.id}>{c.name}</th>)}
        </tr></thead>
        <tbody>
          <tr className="budget-person"><th scope="row">Per person</th>
            {columns.map(c=><td key={c.id} className={hasDifference&&!c.extraPerPerson?'budget-best':''}>
              <strong>{money(c.cost.perPerson)}</strong>
              {hasDifference&&<small>{c.extraPerPerson?'+'+money(c.extraPerPerson)+' per person':'Lowest cost'}</small>}
            </td>)}
          </tr>
          <tr className="budget-total"><th scope="row">Group total</th>
            {columns.map(c=><td key={c.id}>{money(c.cost.total)}</td>)}
          </tr>
          {active.map(({key,title,unit,max,subtotal})=><tr key={key}>
            <th scope="row">{title}<small>{unit}</small></th>
            {columns.map(c=><td key={c.id}>
              <div className="budget-rate"><span aria-hidden="true">$</span>
                <Amount label={c.name+' '+title+' · '+unit} max={max} value={c.rates[key]}
                  change={value=>changeRate(c.id,key,value)}/>
              </div>
              <small>{money(c.cost[subtotal])} per person</small>
            </td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
    <p>Food, travel and parking are excluded. Your edits are private and reset when you leave the trip.</p>
  </section>
}
