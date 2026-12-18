import {useState} from 'react'
import {House} from 'lucide-react'
import type {Lodging,Poll} from './tripTools'
import './tripLodging.css'

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
type Mountain={id:string;name:string}
type StayDraft={total:string;people:string;mountainId:string}
export type SaveStay=(lodging:Lodging|null)=>Promise<void>

export function stayDraft(stay?:Lodging|null):StayDraft{
  return {total:stay?(stay.totalCents/100).toFixed(2):'',people:stay?String(stay.people):'',mountainId:stay?.mountainId??''}
}

export function readStay({total,people,mountainId}:StayDraft):Lodging|null{
  if(!/^\d+(?:\.\d{1,2})?$/.test(total)||!/^\d+$/.test(people))return null
  const totalCents=Math.round(Number(total)*100)
  if(totalCents<1||totalCents>100000000||Number(people)<1||Number(people)>100)return null
  return {totalCents,people:Number(people),mountainId:mountainId||null}
}

function Split({stay}:{stay:Lodging}){
  const {totalCents,people}=stay
  return <div className="stay-split" aria-live="polite">
    <span>{usd.format(totalCents/100)} total ÷ {people} {people===1?'person':'people'}</span>
    <strong>{totalCents%people!==0?'≈ ':''}{usd.format(totalCents/100/people)} per person</strong>
  </div>
}

export function StayFields({mountains,draft,change}:{
  mountains:Mountain[];draft:StayDraft;change:(d:StayDraft)=>void
}){
  const stay=readStay(draft)
  return <>
    <p>Enter the full price for all nights, including taxes and fees. Everyone with the invite will see the split.</p>
    <div className="hub-line">
      <label>Stay total (USD)<input type="number" required inputMode="decimal" min="0.01" step="0.01" max="1000000"
        placeholder="1200.00" value={draft.total} onChange={e=>change({...draft,total:e.target.value})}/></label>
      <label>People sharing<input type="number" required inputMode="numeric" min="1" max="100" step="1"
        placeholder="4" value={draft.people} onChange={e=>change({...draft,people:e.target.value})}/></label>
      {mountains.length>1&&<label>Use this stay for<select value={draft.mountainId} onChange={e=>change({...draft,mountainId:e.target.value})}>
        <option value="">All selected resorts</option>
        {mountains.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select></label>}
    </div>
    {stay?<Split stay={stay}/>:<small>Use a total of $0.01 to $1,000,000 and a group of 1 to 100 people.</small>}
  </>
}

export function TripLodging({poll,save}:{poll:Poll;save?:SaveStay}){
  const [draft,edit]=useState<StayDraft|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const stay=poll.lodging
  if(!stay&&!save)return null
  const next=draft&&readStay(draft)
  async function submit(value:Lodging|null){
    if(!save)return
    setBusy(true)
    setError('')
    try{await save(value);edit(null)}
    catch(e){setError((e as Error).message)}
    finally{setBusy(false)}
  }
  const resort=poll.mountains.find(m=>m.id===stay?.mountainId)
  return <section className="trip-stay" aria-label="Shared lodging">
    <div className="stay-title"><House size={18}/> {stay?'Airbnb · full stay':'Already found an Airbnb?'}</div>
    {draft&&save?<form onSubmit={e=>{e.preventDefault();if(next)void submit(next)}}>
      <fieldset disabled={busy}>
        <StayFields mountains={poll.mountains} draft={draft} change={edit}/>
        <div className="hub-line">
          <button className="primary" disabled={!next}>{busy?'Saving…':'Save lodging'}</button>
          <button type="button" className="location" onClick={()=>{edit(null);setError('')}}>Discard</button>
        </div>
      </fieldset>
    </form>:<>
      {stay&&<>
        <p>Shared by {poll.organizer||'the organizer'} · {resort?.name??'All selected resorts'}. The full price replaces the nightly estimate.</p>
        <Split stay={stay}/>
      </>}
      {save&&<div className="hub-line">
        <button className="location" disabled={busy} onClick={()=>{setError('');edit(stayDraft(stay))}}>{stay?'Edit lodging':'Add Airbnb cost'}</button>
        {stay&&<button className="location" disabled={busy} onClick={()=>{
          if(window.confirm('Remove the shared Airbnb cost for everyone and return to nightly estimates?'))void submit(null)
        }}>Remove lodging</button>}
      </div>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
