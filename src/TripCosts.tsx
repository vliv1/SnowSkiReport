import {useState,type CSSProperties} from 'react'
import {RotateCcw} from 'lucide-react'
import {budgetSize,compareTripCosts, type CostEstimate, type PriceEdits} from './costs'
import type {Poll} from './tripTools'
import {TripLodging,type SaveStay} from './TripLodging'
import './tripCosts.css'

const usd = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const money = (value:number) => usd.format(value).replace(/\.00$/, '')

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

export function TripCosts({poll,saveStay}:{poll:Poll;saveStay?:SaveStay}){
  const [preview,setPreview]=useState<number>()
  const {lodging}=poll
  const {confirmed,people}=budgetSize(poll,preview)
  const fixedStay=lodging&&(!lodging.mountainId||poll.mountains.length===1)
  const [nights,setNights]=useState(()=>(Date.parse(poll.end)-Date.parse(poll.start))/86400000)
  const [days,setDays]=useState(poll.days.length)
  const [rental,setRental]=useState(true)
  const [lift,setLift]=useState(true)
  const [edits,setEdits]=useState<PriceEdits>({})
  const columns=compareTripCosts(poll.mountains,{people,nights,days,rental,lift},edits,lodging)
  const hasDifference=columns.some(c=>c.extraPerPerson>0)
  const active=items.filter(item=>item.key==='lodging'||(item.key==='rental'?rental:lift))
  function changeRate(id:string,key:keyof CostEstimate,value:number){
    setEdits(current=>({...current,[id]:{...current[id],[key]:value}}))
  }

  return <section className="hub-panel trip-costs" aria-label="Trip cost comparison">
    <div className="tag">Group budget · USD · {confirmed?confirmed+' confirmed':'Preview'}</div>
    <h2>{columns.length>1?'Compare trip costs':'Trip cost estimate'}</h2>
    <TripLodging poll={poll} save={saveStay} confirmed={confirmed}/>
    <p role="status">{confirmed
      ?confirmed+' confirmed '+(confirmed===1?'guest covers':'guests share')+' the lodging cost. Prices update as people change their RSVP.'
      :'No one has confirmed yet. Preview the costs for any group size until the first Yes.'}</p>
    <div className="budget-settings">
      {confirmed?<label>Confirmed<input type="number" readOnly value={people}/></label>:
        <label>Preview size<Amount label="Preview size" min={1} max={100} value={people} change={setPreview}/></label>}
      <label>Nights<Amount label="Nights" max={365} value={nights} change={setNights}/></label>
      <label>Ski days<Amount label="Ski days" max={30} value={days} change={setDays}/></label>
      <div className="budget-includes">
        <label><input type="checkbox" checked={rental} onChange={e=>setRental(e.target.checked)}/>Ski or snowboard rentals</label>
        <label><input type="checkbox" checked={lift} onChange={e=>setLift(e.target.checked)}/>Lift passes</label>
      </div>
    </div>
    <div className="budget-caption">
      <p>Editable rates are 2025–26 estimates. Adjust them to match your quotes.</p>
      <button className="location" disabled={!Object.keys(edits).length} onClick={()=>setEdits({})}><RotateCcw size={14}/>Reset estimates</button>
    </div>
    <div className="budget-scroll" tabIndex={0} role="region" aria-label="Resort costs, scroll horizontally for more mountains">
      <table aria-label="Estimated costs by resort" style={{'--count':columns.length} as CSSProperties}>
        <thead><tr><th scope="col">Mountain<small>{columns.length} selected</small></th>
          {columns.map(c=><th scope="col" key={c.id}>{c.name}</th>)}
        </tr></thead>
        <tbody>
          <tr className="budget-person"><th scope="row">Per person{!confirmed&&<small>Preview</small>}</th>
            {columns.map(c=><td key={c.id} className={hasDifference&&!c.extraPerPerson?'budget-best':''}>
              <strong>{money(c.cost.perPerson)}</strong>
              {hasDifference&&<small>{c.extraPerPerson?'+'+money(c.extraPerPerson)+' per person':'Lowest cost'}</small>}
            </td>)}
          </tr>
          <tr className="budget-total"><th scope="row">Group total</th>
            {columns.map(c=><td key={c.id}>{money(c.cost.total)}</td>)}
          </tr>
          {active.map(({key,title,unit,max,subtotal})=><tr key={key}>
            <th scope="row">{title}<small>{key==='lodging'&&lodging?'Group stay':unit}</small></th>
            {columns.map(c=><td key={c.id}>
              {key==='lodging'&&c.sharedStay?<div className="stay-price">
                <strong>{money(c.cost.lodgingPer)}</strong>
                <small>per person</small>
                <small>Airbnb · {money(c.cost.lodgingTotal)} total</small>
              </div>:<>
                {key==='lodging'&&lodging&&<small>Group / night</small>}
                <div className="budget-rate"><span aria-hidden="true">$</span>
                  <Amount label={c.name+' '+title+' · '+unit} max={max} value={c.rates[key]}
                    change={value=>changeRate(c.id,key,value)}/>
                </div>
                <small>{money(c.cost[subtotal])} per person</small>
              </>}
            </td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
    <p>Food, travel and parking are excluded. Only the organizer’s saved lodging is shared. Other calculator changes reset when you leave.</p>
  </section>
}
