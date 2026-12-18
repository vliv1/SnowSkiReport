import {useState,type CSSProperties} from 'react'
import {RotateCcw} from 'lucide-react'
import {budgetSize,compareTripCosts,type BudgetMode,type CostEstimate,type CostSettings,type PriceEdits} from './costs'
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

type Calculator=Omit<CostSettings,'people'>&{edits:PriceEdits}

export function TripCosts({poll,saveStay}:{poll:Poll;saveStay?:SaveStay}){
  const {lodging}=poll
  const [requested,setMode]=useState<BudgetMode>('actual')
  const [atEnd,setAtEnd]=useState(false)
  const [actual,setActual]=useState<Calculator>(()=>({
    nights:(Date.parse(poll.end)-Date.parse(poll.start))/86400000,
    days:poll.days.length,rental:true,lift:true,edits:{}
  }))
  const [preview,setPreview]=useState<Calculator & {people:number}>()
  const {confirmed,people,mode}=budgetSize(poll,preview?.people,requested)
  const previewing=mode==='preview'
  const settings=previewing&&preview?preview:actual
  const {nights,days,rental,lift,edits}=settings
  function update(changes:Partial<Calculator>){
    if(previewing)setPreview({...settings,people,...changes})
    else setActual({...actual,...changes})
  }
  function showPreview(){
    // Freeze the starting headcount even if another guest responds while previewing.
    if(!preview)setPreview({...actual,people})
    setMode('preview')
  }
  const columns=compareTripCosts(poll.mountains,{people,nights,days,rental,lift},edits,lodging)
  const hasDifference=columns.some(c=>c.extraPerPerson>0)
  const active=items.filter(item=>item.key==='lodging'||(item.key==='rental'?rental:lift))
  function changeRate(id:string,key:keyof CostEstimate,value:number){
    update({edits:{...edits,[id]:{...edits[id],[key]:value}}})
  }

  return <section className="hub-panel trip-costs" aria-label="Trip cost comparison">
    <div className="tag">Group budget · USD · {confirmed} confirmed</div>
    <div className="budget-heading">
      <h2>{columns.length>1?'Compare trip costs':'Trip cost estimate'}</h2>
      <div className="budget-mode" role="group" aria-label="Cost mode">
        <button type="button" aria-pressed={!previewing} disabled={!confirmed} onClick={()=>setMode('actual')}>Actual cost</button>
        <button type="button" aria-pressed={previewing} onClick={showPreview}>Preview cost</button>
      </div>
    </div>
    <p role="status">{!confirmed?'Actual cost becomes available after the first Yes. Preview any group size below.':
      previewing?'Try a different group size or rates. Your preview is private and leaves RSVPs unchanged.':
      'The split follows confirmed RSVPs. Gear, passes and unsaved lodging rates are estimates.'}</p>
    <TripLodging poll={poll} save={saveStay} people={people} preview={previewing}/>
    <div className="budget-settings">
      {previewing?<label>Preview size<Amount label="Preview size" min={1} max={100} value={people}
        change={size=>setPreview({...settings,people:size})}/></label>:
        <label>Confirmed<input type="number" readOnly value={people}/></label>}
      <label>Nights<Amount label="Nights" max={365} value={nights} change={nights=>update({nights})}/></label>
      <label>Ski days<Amount label="Ski days" max={30} value={days} change={days=>update({days})}/></label>
      <div className="budget-includes">
        <label><input type="checkbox" checked={rental} onChange={e=>update({rental:e.target.checked})}/>Ski or snowboard rentals</label>
        <label><input type="checkbox" checked={lift} onChange={e=>update({lift:e.target.checked})}/>Lift passes</label>
      </div>
    </div>
    <div className="budget-caption">
      <p>Editable rates are 2025–26 estimates. Adjust them to match your quotes.</p>
      <button className="location" disabled={!Object.keys(edits).length} onClick={()=>update({edits:{}})}><RotateCcw size={14}/>Reset estimates</button>
    </div>
    <div className={'budget-scroll-wrap'+(columns.length>2&&!atEnd?' is-scrollable':'')}>
    <div className="budget-scroll" tabIndex={0} role="region" aria-label="Resort costs, scroll horizontally for more mountains"
      onScroll={e=>{const el=e.currentTarget;setAtEnd(el.scrollLeft+el.clientWidth>=el.scrollWidth-4)}}>
      <table aria-label="Estimated costs by resort" style={{'--count':columns.length} as CSSProperties}>
        <thead><tr><th scope="col">Mountain<small>{columns.length} selected</small></th>
          {columns.map(c=><th scope="col" key={c.id}>{c.name}</th>)}
        </tr></thead>
        <tbody>
          <tr className="budget-person"><th scope="row">Per person<small>{previewing?'Preview':'Actual'} · {people}</small></th>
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
                <small>Rental · {money(c.cost.lodgingTotal)} total</small>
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
    </div>
    <p>Food, travel and parking are excluded. Only the organizer’s saved lodging is shared. Other calculator changes reset when you leave.</p>
  </section>
}
