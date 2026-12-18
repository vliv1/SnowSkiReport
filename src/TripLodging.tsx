import {useState} from 'react'
import {ExternalLink,House} from 'lucide-react'
import {rentalUrl,type Lodging,type Poll} from './tripTools'
import './tripLodging.css'

const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
type Mountain={id:string;name:string}
type StayDraft={total:string;people?:number;mountainId:string;url:string}
export type SaveStay=(lodging:Lodging|null)=>Promise<void>

export function stayDraft(stay?:Lodging|null):StayDraft{
  return {total:stay?(stay.totalCents/100).toFixed(2):'',people:stay?.people,mountainId:stay?.mountainId??'',url:stay?.url??''}
}

export function readStay({total,people,mountainId,url}:StayDraft):Lodging|null{
  if(!/^\d+(?:\.\d{1,2})?$/.test(total))return null
  const totalCents=Math.round(Number(total)*100)
  if(totalCents<1||totalCents>100000000)return null
  const link=rentalUrl(url.trim())
  if(url.trim()&&!link)return null
  return {totalCents,people,mountainId:mountainId||null,url:link??undefined}
}

type SplitProps={people:number;preview:boolean}

function Split({stay,people,preview}:SplitProps & {stay:Lodging}){
  const {totalCents}=stay
  if(!people)return <div className="stay-split">
    <span>{usd.format(totalCents/100)} total</span>
    <span>The split starts with the first Yes.</span>
  </div>
  return <div className="stay-split" aria-live="polite">
    <span>{preview&&'Preview · '}{usd.format(totalCents/100)} total ÷ {people} {preview?(people===1?'guest':'guests'):'confirmed'}</span>
    <strong>{totalCents%people!==0?'≈ ':''}{usd.format(totalCents/100/people)} per person</strong>
  </div>
}

export function StayFields({mountains,draft,change,split}:{
  mountains:Mountain[];draft:StayDraft;change:(d:StayDraft)=>void;split?:SplitProps
}){
  const stay=readStay(draft)
  const invalidUrl=!!draft.url.trim()&&!rentalUrl(draft.url.trim())
  return <>
    <p>Enter the full price for all nights, including taxes and fees. Only Yes RSVPs share the cost. Everyone with the invite can see the price and listing.</p>
    <div className="hub-line">
      <label>Stay total (USD)<input type="number" required inputMode="decimal" min="0.01" step="0.01" max="1000000"
        placeholder="1200.00" value={draft.total} onChange={e=>change({...draft,total:e.target.value})}/></label>
      {mountains.length>1&&<label>Use this stay for<select value={draft.mountainId} onChange={e=>change({...draft,mountainId:e.target.value})}>
        <option value="">All selected resorts</option>
        {mountains.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      </select></label>}
    </div>
    <label>Rental link (optional)
      <input type="url" maxLength={2048} placeholder="https://example.com/rentals/…" value={draft.url}
        aria-invalid={invalidUrl} onChange={e=>change({...draft,url:e.target.value})}/>
      {invalidUrl?<small role="alert">Use a valid HTTPS listing link without login details.</small>:
        <small>Share the public listing. Keep private reservation details out of the link.</small>}
    </label>
    {stay?<Split stay={stay} people={split?.people??0} preview={split?.preview??false}/>:!invalidUrl&&<small>Use a total of $0.01 to $1,000,000.</small>}
  </>
}

export function TripLodging({poll,save,...split}:SplitProps & {poll:Poll;save?:SaveStay}){
  const [draft,edit]=useState<StayDraft|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const stay=poll.lodging
  const link=rentalUrl(stay?.url)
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
    <div className="stay-title"><House size={18}/> {stay?'Rental · full stay':'Already found a rental?'}</div>
    {draft&&save?<form onSubmit={e=>{e.preventDefault();if(next)void submit(next)}}>
      <fieldset disabled={busy}>
        <StayFields mountains={poll.mountains} draft={draft} change={edit} split={split}/>
        <div className="hub-line">
          <button className="primary" disabled={!next}>{busy?'Saving…':'Save rental for everyone'}</button>
          <button type="button" className="location" onClick={()=>{edit(null);setError('')}}>Discard</button>
        </div>
      </fieldset>
    </form>:<>
      {stay&&<>
        <p>Shared by {poll.organizer||'the organizer'} · {resort?.name??'All selected resorts'}. The full price replaces the nightly estimate.</p>
        {link&&<a className="stay-link" href={link} target="_blank" rel="noopener noreferrer">
          View rental · {new URL(link).hostname} <ExternalLink aria-hidden="true" size={16}/>
        </a>}
        <Split stay={stay} {...split}/>
      </>}
      {save&&<div className="hub-line">
        <button className="location" disabled={busy} onClick={()=>{setError('');edit(stayDraft(stay))}}>{stay?'Edit shared rental':'Add rental cost'}</button>
        {stay&&<button className="location" disabled={busy} onClick={()=>{
          if(window.confirm('Remove the shared rental cost for everyone and return to nightly estimates?'))void submit(null)
        }}>Remove rental</button>}
      </div>}
    </>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
