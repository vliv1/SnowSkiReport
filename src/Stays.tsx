import {TripDateInput} from './TripDateInput'
import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {BedDouble, ExternalLink, MapPin} from 'lucide-react'
import {today} from './tripTools'
import './trip.css'
import './stays.css'

export type StayPlace={id?:string;name:string;region:string;lat:number;lon:number}
type Stay={id:string;name:string;kind:string;miles:number;lat:number;lon:number;address:string|null;website:string|null;stars:number|null}
type StayResult={stays:Stay[];truncated:boolean;checked:number}

const radii=[5,10,15,20,30,50]
const day=/^\d{4}-\d\d-\d\d$/

async function fetchStays(place:StayPlace,miles:number,signal:AbortSignal):Promise<StayResult>{
  const params=new URLSearchParams({lat:place.lat.toFixed(4),lon:place.lon.toFixed(4),miles:String(miles)})
  const res=await fetch('/api/stays?'+params,{signal})
  if(!res.ok) throw Error(res.status===429?'Too many lodging searches. Try again in a minute.':'Lodging search is unavailable right now.')
  return res.json()
}

// Prefilled searches on each booking site. These open the provider's own site and share the area, dates and guests with it.
export function availabilityLinks(place:StayPlace,start:string,end:string,guests:number){
  const where=place.name+', '+place.region
  const dated=day.test(start)&&day.test(end)&&start<end
  const adults=String(Math.max(1,Math.min(16,Math.round(guests)||1)))
  const airbnb=new URLSearchParams({query:where,adults,...(dated?{checkin:start,checkout:end}:{})})
  const vrbo=new URLSearchParams({destination:where,adults,...(dated?{startDate:start,endDate:end}:{})})
  const booking=new URLSearchParams({ss:where,group_adults:adults,no_rooms:'1',...(dated?{checkin:start,checkout:end}:{})})
  return [
    {label:'Airbnb',href:'https://www.airbnb.com/s/homes?'+airbnb},
    {label:'Vrbo',href:'https://www.vrbo.com/search?'+vrbo},
    {label:'Booking.com',href:'https://www.booking.com/searchresults.html?'+booking},
  ]
}

function bookingFor(stay:Stay,place:StayPlace,start:string,end:string,guests:number){
  const dated=day.test(start)&&day.test(end)&&start<end
  return 'https://www.booking.com/searchresults.html?'+new URLSearchParams({
    ss:stay.name+', '+(stay.address??place.region),group_adults:String(guests),no_rooms:'1',...(dated?{checkin:start,checkout:end}:{})})
}

export function Stays({places,start:initialStart,end:initialEnd,guests:initialGuests=2,heading='Stays near the mountain'}:{
  places:StayPlace[];start?:string;end?:string;guests?:number;heading?:string
}){
  const [placeIndex,choose]=useState(0)
  const place=places[Math.min(placeIndex,places.length-1)]
  const [miles,setMiles]=useState(10)
  const [kind,setKind]=useState('')
  const [start,setStart]=useState(initialStart??today(1))
  const [end,setEnd]=useState(()=>{
    if(initialEnd&&initialEnd>(initialStart??'')) return initialEnd
    const from=initialStart??today(1)
    return new Date(Date.parse(from)+2*86400000).toISOString().slice(0,10)
  })
  const [guests,setGuests]=useState(Math.max(1,initialGuests))
  const result=useQuery({
    queryKey:['stays',place?.lat,place?.lon,miles],enabled:!!place,
    queryFn:({signal})=>fetchStays(place,miles,signal),staleTime:3600000,retry:1,
  })
  if(!place) return null
  const validDates=day.test(start)&&day.test(end)&&start<end
  const stays=result.data?.stays??[]
  const types=[...new Set(stays.map(s=>s.kind))].sort()
  const shown=stays.filter(s=>!kind||s.kind===kind)
  const nights=validDates?Math.round((Date.parse(end)-Date.parse(start))/86400000):0
  return <section className="hub-panel stays">
    <div className="tag"><BedDouble size={14}/> Lodging</div>
    <h2>{heading}</h2>
    {places.length>1&&<label>Mountain<select value={placeIndex} onChange={e=>{choose(+e.target.value);setKind('')}}>
      {places.map((p,i)=><option key={p.id??p.name} value={i}>{p.name}</option>)}</select></label>}

    <h3>Check availability{places.length<2&&' · '+place.name}</h3>
    <div className="field-row">
      <label>Check-in<TripDateInput min={today()} value={start} onChange={e=>{
        setStart(e.target.value)
        if(e.target.value>=end) setEnd(new Date(Date.parse(e.target.value)+86400000).toISOString().slice(0,10))
      }}/></label>
      <label>Check-out<TripDateInput min={start||today()} value={end} onChange={e=>setEnd(e.target.value)}/></label>
      <label>Guests<select value={guests} onChange={e=>setGuests(+e.target.value)}>
        {Array.from({length:16},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
    </div>
    {!validDates&&<p role="alert">Check-out must be after check-in. Links below open without dates.</p>}
    <div className="stay-providers">{availabilityLinks(place,start,end,guests).map(l=>
      <a key={l.label} className="location" href={l.href} target="_blank" rel="noopener noreferrer">{l.label} <ExternalLink size={15}/></a>)}</div>
    <small>{validDates?`${nights} ${nights===1?'night':'nights'} · `:''}Opens each site’s own search for the {place.name} area. Prices and availability come from that site.</small>

    <h3>Places to stay nearby</h3>
    <div className="hub-options stay-radius" role="group" aria-label="Distance from the resort">
      {radii.map(r=><button key={r} aria-pressed={miles===r} onClick={()=>{setMiles(r);setKind('')}}>Within {r} mi</button>)}
    </div>
    {types.length>1&&<label className="stay-kind">Type<select value={kind} onChange={e=>setKind(e.target.value)}>
      <option value="">All types · {stays.length}</option>
      {types.map(t=><option key={t} value={t}>{t} · {stays.filter(s=>s.kind===t).length}</option>)}
    </select></label>}

    {result.isPending?<p role="status">Searching OpenStreetMap within {miles} miles… This can take up to a minute.</p>
    :result.isError?<p role="alert">{result.error.message} <button className="underline" onClick={()=>result.refetch()}>Retry</button></p>
    :!shown.length?<p>No mapped lodging within {miles} miles. Try a wider radius or the booking sites above.</p>
    :<>
      <p role="status">{shown.length} {shown.length===1?'place':'places'} within {miles} miles, nearest first{result.data.truncated&&' · Busy area: showing part of the map data. Try a smaller radius.'}</p>
      <ul className="stay-list">{shown.map(s=><li key={s.id} className="hub-row">
        <div className="stay-head"><strong>{s.name}</strong><span className="stay-miles">{s.miles} mi</span></div>
        <p>{s.kind}{s.stars?' · '+s.stars+'★':''}{s.address?' · '+s.address:''}</p>
        <div className="stay-actions">
          <a href={bookingFor(s,place,start,end,guests)} target="_blank" rel="noopener noreferrer">Check dates on Booking.com <ExternalLink size={13}/></a>
          {s.website&&<a href={s.website} target="_blank" rel="noopener noreferrer nofollow">Website <ExternalLink size={13}/></a>}
          <a href={`https://www.openstreetmap.org/${s.id}`} target="_blank" rel="noopener noreferrer"><MapPin size={13}/> Map</a>
        </div>
      </li>)}</ul>
    </>}
    <small className="stay-credit">Straight-line miles from the resort’s map point. Listings from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> (ODbL) and may be incomplete. Not every place appears on every booking site.</small>
  </section>
}
