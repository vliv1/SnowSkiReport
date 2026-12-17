import {useEffect, useRef, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {LocateFixed, Pause, Play, Radar, RefreshCw} from 'lucide-react'
import maplibre from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type {Resort} from './resorts'
import {coverage, fetchRadar, type RadarFrame} from './radar'

const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, {hour:'numeric', minute:'2-digit'})
const stamp = (at: number) => new Date(at).toLocaleString(undefined, {
  month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short',
})
const regionalZoom = 6.4

// Only restyle the basemap. Preserve the provider's precipitation colors.
function styleTerrain(map: maplibre.Map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', '#14253b')
    if (layer.type === 'fill') {
      const color = layer.id === 'water' ? '#081627' :
        /wood|park/.test(layer.id) ? '#20394a' : '#1c3046'
      map.setPaintProperty(layer.id, 'fill-color', color)
    }
    if (layer.type === 'line') {
      const boundary = layer.id.startsWith('boundary')
      map.setPaintProperty(layer.id, 'line-color', boundary ? '#899dbb' : '#344762')
    }
    if (layer.type === 'symbol' && layer.layout?.['text-field']) {
      map.setPaintProperty(layer.id, 'text-color', layer.id.startsWith('place') ? '#e2ecff' : '#afc9df')
      map.setPaintProperty(layer.id, 'text-halo-color', '#091727')
      map.setPaintProperty(layer.id, 'text-halo-width', 1.4)
    }
  }
}

function RadarMap({r, frames}: {r: Resort; frames: RadarFrame[]}) {
  const root = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibre.Map>()
  const [failed, fail] = useState(false)
  const [maskFailed, setMaskFailed] = useState(false)
  const [loaded, setLoaded] = useState<string>()
  const [selected, select] = useState<number>()
  const [playing, play] = useState(false)
  const [attempt, retry] = useState(0)
  const last = frames.length - 1
  const index = frames.findIndex(f => f.at === selected)
  const i = index < 0 ? last : index
  const frame = frames[i]
  const ready = loaded === frame.tiles && !failed

  useEffect(() => {
    const center: [number, number] = [r.lon, r.lat]
    let instance: maplibre.Map | undefined
    const timeout = setTimeout(() => fail(true), 25000)
    try {
      const m = new maplibre.Map({
        container: root.current!, style:'https://tiles.openfreemap.org/styles/dark',
        center, zoom: regionalZoom, minZoom: 3, maxZoom: 10,
        renderWorldCopies: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0,
      })
      instance = m
      const marker = document.createElement('div')
      marker.className = 'radar-marker'
      marker.dataset.name = r.name
      marker.setAttribute('aria-label', r.name)
      new maplibre.Marker({element: marker}).setLngLat(center).addTo(m)
      m.addControl(new maplibre.NavigationControl({showCompass: false}))
      m.addControl(new maplibre.ScaleControl({unit: 'imperial'}))
      m.on('error', e => {
        const id = 'sourceId' in e ? e.sourceId : undefined
        if (id === 'coverage') setMaskFailed(true)
        else if (id === 'radar' || !m.getStyle()?.layers?.length) fail(true)
      })
      m.once('load', () => {
        clearTimeout(timeout)
        styleTerrain(m)
        m.addSource('coverage', {type: 'raster', tiles: [coverage], tileSize: 512, maxzoom: 7})
        m.addLayer({id: 'coverage', type:'raster', source:'coverage', paint:{'raster-opacity':.87}})
        setMap(m)
      })
    } catch {
      fail(true)
    }
    return () => {
      clearTimeout(timeout)
      instance?.remove()
    }
  }, [r, attempt])

  useEffect(() => {
    if (!map || failed) return
    setLoaded(undefined)
    const timeout = setTimeout(() => fail(true), 20000)
    function readyToShow() {
      if (!map?.isSourceLoaded('radar')) return
      clearTimeout(timeout)
      setLoaded(frame.tiles)
      map.off('idle', readyToShow)
    }
    const source = map.getSource<maplibre.RasterTileSource>('radar')
    if (source) source.setTiles([frame.tiles])
    else {
      map.addSource('radar', {type:'raster', tiles:[frame.tiles], tileSize:512, maxzoom:7})
      const before = map.getStyle().layers.find(layer => layer.id.startsWith('place_'))?.id
      map.addLayer({id:'radar', type:'raster', source:'radar',
        paint:{'raster-opacity':.91, 'raster-fade-duration':0}}, before)
    }
    map.on('idle', readyToShow)
    return () => {
      clearTimeout(timeout)
      map.off('idle', readyToShow)
    }
  }, [map, frame.tiles, failed])

  useEffect(() => {
    if (!playing || !ready) return
    if (i === last) {play(false); return}
    const timer = setTimeout(() => select(frames[i+1].at), 850)
    return () => clearTimeout(timer)
  }, [ready, playing, i, last, frames])

  function seek(position: number) {
    play(false)
    select(position === last ? undefined : frames[position].at)
  }
  return <>
    <div className="radar-stage">
      <div ref={root} className="radar-canvas" aria-label={'Radar around ' + r.name}/>
      {failed ? <div className="radar-failure" role="alert">
        <p>Couldn’t load the radar map.</p>
        <button className="location" onClick={() => {
          play(false); setMap(undefined); setLoaded(undefined); setMaskFailed(false); fail(false); retry(n => n+1)
        }}>Reload map</button>
      </div> : <div className="radar-stamp">
        <span>{!ready ? 'Loading radar…' : i === last ? 'Latest frame' : 'Earlier frame'}</span>
        {stamp(frame.at)}
      </div>}
    </div>
    <div className="radar-transport">
      <button className="location" aria-label={playing ? 'Pause radar' : 'Play radar'}
        disabled={last < 1 || failed || (!playing && !ready)}
        onClick={() => {if (i === last) select(frames[0].at); play(!playing)}}>
        {playing ? <Pause/> : <Play/>}
      </button>
      <div>
        <input aria-label="Radar time" type="range" min={0} max={last} value={i} disabled={failed}
          aria-valuetext={stamp(frame.at)} onChange={event => seek(Number(event.target.value))}/>
        <div className="flex justify-between"><small>{clock(frames[0].at)}</small><small>{clock(frames[last].at)}</small></div>
      </div>
      <button className="location" aria-pressed={i === last} onClick={() => seek(last)}>Latest</button>
      <button className="location" title="Recenter resort" aria-label="Recenter resort" disabled={!map || failed}
        onClick={() => map?.easeTo({center:[r.lon, r.lat], zoom:regionalZoom, bearing:0})}><LocateFixed/></button>
    </div>
    <div className="radar-key">
      <span><i className="snow-scale"/>Likely snow</span>
      <span><i className="rain-scale"/>Rain</span>
      {maskFailed ? <span>Coverage mask unavailable</span> : <span><i className="no-coverage"/>No coverage</span>}
    </div>
  </>
}

export default function SnowRadar({r}: {r: Resort}) {
  const feed = useQuery({
    queryKey:['rainviewer','radar'], queryFn: ({signal}) => fetchRadar(signal),
    staleTime:300000, refetchInterval:300000, retry:1,
  })
  const latest = feed.data?.at(-1)
  return <section className="snow-radar">
    <div className="flex items-center justify-between gap-3 mb-4">
      <div>
        <span className="tag flex items-center gap-2"><Radar size={17}/>Snow radar</span>
        <h3>{r.name}</h3>
      </div>
      <button className="location" disabled={feed.isFetching} onClick={() => feed.refetch()}>
        <RefreshCw/>{feed.isFetching ? 'Checking…' : 'Refresh'}
      </button>
    </div>
    {feed.isPending && <p role="status">Checking radar coverage…</p>}
    {feed.isError && !feed.data && <p role="alert">Radar is unavailable. Try refreshing or check RainViewer below.</p>}
    {latest && (feed.isError || Date.now() - latest.at > 1800000) &&
      <p role="alert" className="text-amber-200">Delayed radar · Last frame {stamp(latest.at)}</p>}
    {feed.data && <RadarMap r={r} frames={feed.data}/>}
    <small>Radar by <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer ↗</a> ·
      Up to two hours of radar in your time zone. Snow type is estimated. Blank areas can reflect coverage gaps.</small>
  </section>
}
