import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {Car, LocateFixed, MapPin, Search, X} from 'lucide-react'
import {deviceOrigin, searchCities, type Origin} from './drives'

interface Props {
  point?:GeolocationCoordinates
  nearby:()=>void
  origin?:Origin
  choose:(origin?:Origin)=>void
}

export function TravelOrigin({point,nearby,origin,choose}:Props) {
  const [text,setText]=useState('')
  const [search,setSearch]=useState('')
  const results=useQuery({
    queryKey:['trip-city',search],enabled:!!search && !origin,
    queryFn:({signal})=>searchCities(search,signal),retry:false,
    staleTime:Infinity,gcTime:0,refetchOnWindowFocus:false,refetchOnReconnect:false,
  })
  function from(place?:Origin) {
    setSearch('')
    setText('')
    choose(place)
  }
  return <section className="trip-origin" aria-label="Driving origin">
    {origin ? <div className="trip-inline">
      <Car aria-hidden="true"/><span>Driving from <b>{origin.name}</b></span>
      <button className="location" onClick={()=>from()}><X/>Clear origin</button>
    </div> : <>
      <form className="trip-inline" onSubmit={e=>{
        e.preventDefault()
        if (text.trim().length>=2) setSearch(text.trim())
      }}>
        <label><MapPin aria-hidden="true"/>Start from
          <input type="search" placeholder="City or ZIP code" autoComplete="off" maxLength={85}
            value={text} onChange={e=>{setSearch('');setText(e.target.value)}}/>
        </label>
        <button className="location" disabled={text.trim().length<2 || results.isFetching}>
          <Search/>{results.isFetching?'Searching…':'Find city'}
        </button>
        {point ? <button type="button" className="primary" onClick={()=>from(deviceOrigin(point))}>
          <Car/>Calculate drives from my location
        </button> : <button type="button" className="location" onClick={nearby}><LocateFixed/>Use my location</button>}
      </form>
      {search && !results.isFetching && <div className="trip-results" role="group" aria-label="Choose your starting city">
        {results.isError ? <p role="status">City search failed. <button onClick={()=>results.refetch()}>Retry search</button></p>
          : !results.data?.length ? <p role="status">No matches. Try a city name without a state, or a ZIP code.</p>
          : <><p>Choose a starting point to calculate drives</p>
            {results.data.map((place,i)=><button key={i} className="location" onClick={()=>from(place)}>
              <Car/>{place.name}</button>)}</>}
      </div>}
      <small>Find city sends your search to <a href="https://open-meteo.com/en/docs/geocoding-api" target="_blank" rel="noreferrer">Open-Meteo · GeoNames</a>.
        Choosing a city or calculating drives sends its center or your location rounded to 0.01° to
        {' '}<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS</a>, which logs routes.</small>
    </>}
    {origin && <small>Estimated drives to resort map points without live traffic. Allow extra time for traffic, winter roads and parking.
      {' '}<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">OSRM · FOSSGIS</a> ·
      {' '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> ·
      {' '}<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Fix the map</a></small>}
  </section>
}
