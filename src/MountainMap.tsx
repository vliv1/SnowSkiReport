import { useEffect, useRef, useState } from 'react'
import maplibre from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Resort } from './resorts'
import * as Sample from './demo'

export default function ResortMap({ r }: { r: Resort }) {
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const mapRef = useRef<maplibre.Map | undefined>(undefined)
  useEffect(() => {
    let map: maplibre.Map | undefined
    try {
      const center: [number, number] = [r.lon, r.lat]
      map = new maplibre.Map({ container: ref.current!, style: 'https://tiles.openfreemap.org/styles/liberty', center, zoom: 12 })
      mapRef.current = map
      map.on('error', () => setFailed(true))
      new maplibre.Marker().setLngLat(center).addTo(map)
      map.addControl(new maplibre.NavigationControl())
    } catch { setFailed(true) }
    return () => { mapRef.current = undefined; map?.remove() }
  }, [r])
  return <>
    <div className="h-64 rounded-xl" ref={ref} />
    <div className="flex gap-4 mt-3 text-sm">
      {[['Region', 8], ['Mountain', 13]] .map(([title, zoom]) =>
        <button key={title} className="location" onClick={() => mapRef.current?.easeTo({
          center: [r.lon, r.lat], zoom: Number(zoom), pitch: 0, bearing: 0
        })}>{title}</button>)}
    </div>
    {failed && <Sample.ResortMap r={r} />}
  </>
}
