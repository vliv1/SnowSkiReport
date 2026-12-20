import { useState, useMemo, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, BedDouble, Snowflake, Thermometer, Wind, Waypoints, Radar, Bookmark, Compass, LocateFixed, ArrowUpRight, Search, MapPin, Globe2, Plus, X, ChevronLeft, ChevronRight } from 'lucide-react'
import {miles, resorts as featuredResorts, type Resort} from './resorts'
import {ActiveResorts} from './ActiveResorts'
import {restoreAdditions, type DirectoryState} from './directory'
import { Provider, useReport, Stats, legend, Forecast, ResortMap, DiscoveryMap, PlanningWeather, RadarPanel, SnowReport, BaseDepth, SurfaceChip, useDirectory, WorldResults, useDetailWeather } from './features'
import { Scenery, Credits, Sky, Caption, type LightingMode, type Reading } from './Scenery'
import { evaluate, type Conditions, type Preferences } from './scoring'
import { operations } from './operations'
import { loadPrefs } from './Planner'
import { Shortcuts, Trails, useStars } from './TrailExplorer'
import { pilots } from './trails'
import { Planner } from './Planner'
import { Stays } from './Stays'
import { Pulse, usePulse } from './MountainPulse'
import {MoonSummary} from './Moon'
import './style.css'
import './directory.css'
import './midnight.css'
import {MotionProvider,MotionSetting,useReducedMotion,useHeaderLight} from './AtmosphericTheme'
import {Boundary} from './Boundary'
import './atmospheric.css'

const demo = legend.startsWith('Sample')
const addedKey = 'slopesync.added.v1'

function DirectoryCredit(){
  return <small className="directory-credit">
    Data from <a href="https://openskidata.org/">OpenSkiData</a> / <a href="https://openskimap.org/">OpenSkiMap.org</a>,{' '}
    <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> (<a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>),{' '}
    <a href="https://skimap.org/">Skimap.org</a>, <a href="https://whosonfirst.org/">Who's On First</a>,{' '}
    <a href="https://mapterhorn.com/">© Mapterhorn</a> · <a href="/ski-areas.json" download>Directory data</a>
  </small>
}

function Details({ r, close, stars, initial, bookmark }: {
  bookmark:React.ReactNode
  r: Resort; close: () => void; stars: ReturnType<typeof useStars>; initial?: string
}) {
  const reading=useDetailWeather(r)
  const [lighting,setLighting]=useState<LightingMode>('Auto')
  const [mode,setMode]=useState("Auto")
  const [panel, setPanel] = useState<'weather'|'radar'|'trails'|'stays'>(initial === undefined ? 'weather' : 'trails')
  const night=lighting==='Night'||(lighting==='Auto'&&reading?.sky.light==='Night')
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => ref.current?.showModal(), [])
  return <dialog className="profile" ref={ref} onClose={close} aria-label={r.name}>
    <div className="profile-tools">{bookmark}<button className="pin" aria-label="Close" onClick={close}><X /></button></div>
    <section className="hero relative">
      <Scenery r={r} night={night}/><Sky reading={reading} mode={mode} lighting={lighting}/>
      <div className="relative">
        <Caption reading={reading} mode={mode} lighting={lighting}/>
        <h1 className={r.name.length>24?'long-name':''}>{r.name}</h1><p>{r.region}</p><Stats r={r}/>
      </div>
    </section>
    <div className="profile-body">
    <SnowReport r={r}/>
    <div className="flex justify-between items-center flex-wrap gap-3">
      <Credits r={r}/>
      <MoonSummary/>
      {reading?.sky.rise&&reading.sky.set&&<small>Sunrise {reading.sky.rise} · Sunset {reading.sky.set} · {reading.sky.clouds}% cloud cover</small>}
    </div>
    <div className="scene-controls">
      <label>Lighting <select value={lighting} onChange={e=>setLighting(e.target.value as LightingMode)}>
        <option>Auto</option><option>Sunrise</option><option>Day</option><option>Sunset</option><option>Night</option>
      </select></label>
      <label>Weather effects <select value={mode} onChange={e=>setMode(e.target.value)}>
        <option>Auto</option><option value="Snow">Preview snow</option>
        <option value="Rain">Preview rain</option><option value="Mixed">Preview mixed</option><option value="Clouds">Preview clouds</option><option value="Fog">Preview fog</option>
        <option value="Snowstorm">Preview snowstorm</option><option>Off</option>
      </select></label>
      <button className="location" onClick={()=>{setLighting('Night');setMode('Snowstorm')}}>Night snowstorm</button>
      <button className="location" onClick={()=>{setLighting('Auto');setMode('Auto')}}>Reset to auto</button>
    </div>
    {night&&<small>Moon position, auroras and shooting stars are illustrated.</small>}
    <div className="flex flex-wrap gap-2 my-4">
      <button className="location" aria-pressed={panel==='weather'} onClick={()=>setPanel('weather')}>Weather & map</button>
      {!legend.startsWith('Sample') && <button className="location" aria-pressed={panel==='radar'} onClick={()=>setPanel('radar')}><Radar/>Snow radar</button>}
      {pilots[r.name] && <button className="location" aria-pressed={panel==='trails'} onClick={()=>setPanel('trails')}>Trails & live</button>}
      {!legend.startsWith('Sample') && <button className="location" aria-pressed={panel==='stays'} onClick={()=>setPanel('stays')}><BedDouble/>Stays nearby</button>}
    </div>
    {panel==='radar' && <RadarPanel r={r}/>}
    {panel==='stays' && <Stays places={[r]} heading={'Stays near '+r.name}/>}
    {panel==='trails' && <Trails name={r.name} stars={stars} initial={initial ?? ''} />}
    {panel==='weather' && <PlanningWeather r={r}/>}
    {panel==='weather' && <div className="profile-grid"><section><Forecast r={r}/></section>
      <section><h3>Resort location</h3><ResortMap r={r}/></section></div>}
    {r.id && <DirectoryCredit/>}
    </div>
  </dialog>
}
function HomeLanding({pool,index,setIndex,reading,prefs,point,explore,go,myMountains,discover}:{
  pool:Resort[]
  index:number
  setIndex:(next:(index:number)=>number)=>void
  reading:(r:Resort)=>(Conditions & Reading)|undefined
  prefs:Preferences
  point?:GeolocationCoordinates
  explore:(r:Resort)=>void
  go:(p:'planner'|'pulse')=>void
  myMountains:()=>void
  discover:(term:string)=>void
}){
  const [term,setTerm]=useState('')
  const list=pool
  const reduced=useReducedMotion()
  useEffect(()=>{
    if(reduced||list.length<2) return
    const timer=setInterval(()=>setIndex(i=>i+1),300000) // rotate every 5 minutes
    return ()=>clearInterval(timer)
  },[list.length,reduced,setIndex])
  const featured=list.length?list[index%list.length]:undefined
  const report=useReport(featured?pilots[featured.name]?.key??'':'')
  if(!featured) return null
  const data=reading(featured)
  const score=data?evaluate(data,prefs,point?miles(featured,point):undefined):undefined
  const trails=operations(report.data).total
  const max=Math.max(1,...(score?.days.map(d=>d.inches)??[1]))
  return <section className="homepage">
    <div className="home-bar">
      <form role="search" onSubmit={e=>{e.preventDefault();discover(term.trim())}}>
        <Search size={19}/><input aria-label="Find a mountain" type="search" maxLength={90} placeholder="Search resorts or regions" value={term} onChange={e=>setTerm(e.target.value)}/>
        <button type="submit" aria-label="Search mountains"><ArrowUpRight size={18}/></button>
      </form>
      <MoonSummary/>
    </div>
    <section className="hero relative">
      <Scenery r={featured} key={featured.name} night={data?.sky.light==='Night'}/>
      <Sky reading={data} mode="Auto"/>
      <div className="relative">
        <div className="tag spotlight-label">Mountain spotlight{demo?' · Sample':''}</div>
        <p className="flex items-center gap-2"><MapPin size={16}/>{featured.region}{point&&' · '+miles(featured,point)+' mi'}</p>
        <h1 className={featured.name.length>24?'long-name':''}>{featured.name}</h1>
        <SurfaceChip r={featured}/>
        <div className="flex gap-3 mt-6"><button className="primary" onClick={()=>explore(featured)}>Explore mountain <ArrowUpRight /></button></div>
      </div>
      <div className="home-readings relative">
        <div className="home-pulse">
          <div><Snowflake aria-hidden="true"/><b>{score?score.snow+'″':'—'}</b><small>Snow · next {prefs.days} {prefs.days===1?'day':'days'}</small></div>
          <div><Thermometer aria-hidden="true"/><b>{data?Math.round(data.temp)+'°F':'—'}</b><small>Temperature</small></div>
          <div><Wind aria-hidden="true"/><b>{data?Math.round(data.wind)+' mph':'—'}</b><small>Wind</small></div>
          <div><Waypoints aria-hidden="true"/><b>{trails?trails.open+' / '+trails.total:'—'}</b><small>Trails open</small></div>
        </div>
        {score&&<div className="home-forecast" aria-label="Snow forecast by day">
          {score.days.map(d=><div className="day" key={d.day}>{d.inches}″
            <div style={{height:Math.max(2,d.inches/max*42),opacity:d.inches?1:0.25}}/><small>{d.day}</small></div>)}
        </div>}
      </div>
      <BaseDepth r={featured}/>
      {list.length>1&&<div className="slides flex items-center gap-2">
        <span className="mr-2">{index%list.length+1} / {list.length}</span>
        {[-1,1].map(d=><button key={d} aria-label={d<0?'Previous mountain':'Next mountain'}
          onClick={()=>setIndex(i=>(i+d+list.length)%list.length)}>{d<0?<ChevronLeft/>:<ChevronRight/>}</button>)}
      </div>}
    </section>
    <div className="home-nav">
      <button onClick={myMountains}><Bookmark/><span><b>My Mountains</b><small>Your saved resorts & conditions</small></span><ArrowUpRight size={16}/></button>
      <button onClick={()=>go('planner')}><Radar/><span><b>Trip planner</b><small>Weekend picks, group trips & costs</small></span><ArrowUpRight size={16}/></button>
      <button onClick={()=>go('pulse')}><Activity/><span><b>Pulse</b><small>Storms, snow radar & alerts</small></span><ArrowUpRight size={16}/></button>
    </div>
  </section>
}

function App() {
  const [additions,setAdditions] = useState<Resort[]>(()=>{
    try {return demo?[]:restoreAdditions(localStorage.getItem(addedKey))} catch {return []}
  })
  const directory=useDirectory(additions)
  return <ActiveResorts.Provider value={directory.active}>
    <Home directory={directory} setAdditions={setAdditions}/>
  </ActiveResorts.Provider>
}

function Home({directory,setAdditions}:{directory:DirectoryState;setAdditions:(next:Resort[])=>void}){
  const resorts=directory.active
  const [originals,save] = useState<string[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem('mountains') || '[]')
      return Array.isArray(value) ? [...new Set<string>(value)].filter(name=>featuredResorts.some(r=>r.name===name)) : []
    } catch {return []}
  })
  const additions=useMemo(()=>resorts.filter(r=>r.id),[resorts])
  const saved=useMemo(()=>[...originals,...additions.map(r=>r.name)],[originals,additions])
  const field=useRef<HTMLInputElement>(null)
  const initialPulse = new URLSearchParams(location.search).get('pulse')
  const [page, setPage] = useState<'home'|'discover'|'planner'|'pulse'>(!demo && location.hash.startsWith('#trip=')?'planner':initialPulse!==null?'pulse':'home')
  function navigate(next:typeof page){
    setPage(next)
    window.scrollTo({top:0, left:0, behavior:'instant'})
  }
  const [inviteVersion,reopen]=useState(0)
  useEffect(()=>{
    function onInvite(){
      if(!demo&&location.hash.startsWith('#trip=')){
        navigate('planner')
        reopen(v=>v+1)
      }
    }
    window.addEventListener('hashchange',onInvite)
    return ()=>window.removeEventListener('hashchange',onInvite)
  },[])
  const pulse = usePulse(saved)
  const [mine, filter] = useState(false)
  const [query, search] = useState('')
  const worldwide=!demo && !mine && !!query.trim()
  const emptyWatchlist=!demo && mine && !saved.length && !query
  const [index, select] = useState(0)
  const stars = useStars()
  const [initial, setInitial] = useState<string>()
  const [detail, show] = useState<Resort>()
  const [point, locate] = useState<GeolocationCoordinates>()
  const [notice, message] = useState('')
  const list = resorts.filter(r => (!mine || saved.includes(r.name)) &&
    (r.name + ' ' + r.region).toLowerCase().includes(query.trim().toLowerCase()))
  if (point) list.sort((a, b) => miles(a, point) - miles(b, point))
  const [map,setMap]=useState(false)
  const prefs=loadPrefs()
  const reading=(r:Resort)=>pulse.forecasts[resorts.indexOf(r)]?.data
  const picks=list.flatMap(r=>{
    const data=reading(r)
    const score=data&&evaluate(data,prefs,point?miles(r,point):undefined)
    return score?[{r,score}]:[]
  }).sort((a,b)=>(b.score.trip??b.score.match)-(a.score.trip??a.score.match))
  const best=picks[0]
  const featured = list.length ? list[index % list.length] : undefined
  const pool=resorts.filter(r=>!r.id)
  const [homeIndex,setHomeIndex]=useState(()=>Math.floor(Math.random()*pool.length))
  const spotlight=page==='home'?pool[homeIndex%pool.length]:page==='discover'&&!worldwide?featured:undefined
  const headerLight=useHeaderLight(spotlight?reading(spotlight)?.sky.light:undefined)
  function toggle(r:Resort) {
    const active=saved.includes(r.name)
    function persist(key:string,next:string[]|Resort[]){
      try {localStorage.setItem(key,JSON.stringify(next))}
      catch {message('Storage unavailable. Changes will last until reload.')}
    }
    if (r.id) {
      const next=active ? additions.filter(item=>item.id!==r.id) : [...additions,r]
      setAdditions(next)
      persist(addedKey,next)
    } else {
      const next=active ? originals.filter(name=>name!==r.name) : [...originals,r.name]
      save(next)
      persist('mountains',next)
    }
  }
  function pin(r:Resort) {
    const active=saved.includes(r.name)
    return <button className="pin" aria-label={(active ? 'Remove ' : 'Save ') + r.name}
      aria-pressed={active} onClick={()=>toggle(r)}><Bookmark fill={active?'currentColor':'none'}/></button>
  }
  function findMountain(){
    filter(false)
    setMap(false)
    search('')
    select(0)
    requestAnimationFrame(()=>{field.current?.focus();field.current?.scrollIntoView({block:'center'})})
  }
  function nearby() {
    if (point) { locate(undefined); select(0); return }
    if (!navigator.geolocation) return message('Location unavailable. Search by region instead.')
    message('Finding your location…')
    navigator.geolocation.getCurrentPosition(p => { locate(p.coords); select(0); message('') },
      () => message('Location unavailable. Try searching by state or country.'), { timeout: 10000 })
  }
  return <>
    <header data-light={headerLight}><div className="wrap flex items-center justify-between gap-4 flex-wrap">
      <button className="brand flex items-center gap-2" aria-label="Carvebound home" aria-current={page==='home'?'page':undefined} onClick={()=>navigate('home')}><img src="/carvebound.svg" width="39" height="36" alt=""/>Carvebound</button>
      <nav className="flex gap-6">{['Discover', 'My Mountains'].map((label, i) =>
        <button key={label} aria-pressed={page==='discover' && mine === !!i} onClick={() => { navigate('discover'); filter(!!i); setMap(false); select(0); search('') }}>
          {i ? <Bookmark /> : <Compass />}{label}{i > 0 && <small>{saved.length}</small>}</button>)}
        <button aria-pressed={page==='planner'} onClick={()=>navigate('planner')}><Radar/>Trip planner</button>
        <button aria-pressed={page==='pulse'} onClick={()=>navigate('pulse')}><Activity/>Pulse
          {!!pulse.unread.length&&<small role="status" className="badge">{pulse.unread.length}</small>}
        </button>
      </nav>
      <button className="location" onClick={nearby}><LocateFixed />{point ? 'Clear location' : 'Use location'}</button>
    </div></header>
    <main className="wrap" key={page+(page==='discover'&&mine?'-saved':'')}>
      <p role="status">{notice}</p>
      {page==='home'?<HomeLanding pool={pool} index={homeIndex} setIndex={setHomeIndex} reading={reading} prefs={prefs} point={point}
        discover={term=>{navigate('discover');findMountain();search(term)}} explore={r=>show(r)} go={navigate} myMountains={()=>{navigate('discover');filter(true);setMap(false);select(0);search('')}}/>
      : page==='pulse'?<Pulse store={pulse} saved={saved} open={show} initial={initialPulse}
        add={name=>{const r=resorts.find(item=>item.name===name); if (r && !saved.includes(name)) toggle(r)}}/> : page==='planner' ? <Planner key={inviteVersion} point={point} nearby={nearby} open={show} saved={saved}/> : <>
      {!demo && <div className="directory-bar">
        <div className="directory-label">
          {mine?<Bookmark/>:<Globe2/>}
          <div><b>{mine?'My Mountains':'Search worldwide'}</b>
            <small>{mine?saved.length+' saved on this device':directory.unavailable?'Directory offline · Showing local mountains':
              directory.total?directory.total.toLocaleString()+' ski areas'+(directory.source==='snapshot'?' · Bundled directory':''):'Find a ski area'}</small>
          </div>
        </div>
        {!emptyWatchlist&&<label className="directory-field"><Search size={18}/>
          <input ref={field} type="search" maxLength={90} aria-label={mine?'Filter saved mountains':'Search resorts or regions'}
            placeholder={mine?'Filter saved mountains':'Resort, state or country'} value={query}
            onChange={e=>{search(e.target.value);select(0)}}/>
        </label>}
        {mine && <button className="location" onClick={findMountain}><Plus/>Add a mountain</button>}
      </div>}
      {worldwide?<WorldResults query={query.trim()} {...{saved,point,toggle}} open={show} clear={findMountain}/>:<>
      {featured && <>
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <div className="tag">✦ &nbsp; {point ? 'Nearest first' : 'Mountain spotlight'}</div>
        <small>{legend} · Photos & illustrations</small></div>
      <section className="hero relative">
        <Scenery r={featured} key={featured.name} night={reading(featured)?.sky.light==='Night'}/>
        {!detail&&<Sky reading={reading(featured)} mode="Auto"/>}
        <div className="relative">
          <p className="flex items-center gap-2"><MapPin size={16} />{featured.region}{point && ' · ' + miles(featured, point) + ' mi'}</p>
          <h1 className={featured.name.length>24?'long-name':''}>{featured.name}</h1><Caption reading={reading(featured)} mode="Auto"/>
          <Stats r={featured} />
          <MoonSummary/>
          <SurfaceChip r={featured}/>
          <div className="flex gap-3 mt-8"><button className="primary" onClick={() => show(featured)}>Explore mountain <ArrowUpRight /></button>{pin(featured)}</div>
        </div>
        <BaseDepth r={featured}/>
        {list.length > 1 && <div className="slides flex items-center gap-2">
          <span className="mr-2">{index % list.length + 1} / {list.length}</span>
          {[-1, 1].map(d => <button key={d} aria-label={d < 0 ? 'Previous mountain' : 'Next mountain'} onClick={() => select((index + d + list.length) % list.length)}>{d < 0 ? <ChevronLeft /> : <ChevronRight />}</button>)}</div>}
      </section>
      </>}
      {best&&<section className="recommend">
        <div><div className="tag">{point?'Top nearby weather match':'Top weather match'} · {best.score.trip??best.score.match}/100</div>
        <h3>{best.r.name}</h3>
        <p>{best.score.snow}″ forecast over {prefs.days} {prefs.days===1?'day':'days'} · {prefs.ideal}°F preferred · {point?miles(best.r,point)+' mi straight-line':'Based on your trip preferences'}</p></div>
        <button className="location" onClick={()=>show(best.r)}>View profile <ArrowUpRight/></button>
        <button className="location" onClick={()=>navigate('planner')}>{legend.startsWith('Sample')?'Edit preferences':'Plan my weekend'}</button>
      </section>}
      <Shortcuts stars={stars} mine={mine} open={(r,id)=>{setInitial(id ?? '');show(r)}} />
      {!emptyWatchlist&&<div className="flex items-center justify-between mt-9 mb-5 flex-wrap gap-4">
        <h2>{mine ? 'My Mountains' : point ? 'Mountains near you' : 'Explore mountains'}</h2>
        {list.length>0 && <button className="location" aria-pressed={map} onClick={()=>setMap(!map)}><MapPin/>{map?'Hide map':'Explore map'}</button>}
        {demo && <label className="flex items-center gap-3"><Search size={18} /><input ref={field} type="search" aria-label="Search resorts or regions" placeholder="Search resorts or regions" value={query} onChange={e => { search(e.target.value); select(0) }} /></label>}</div>}
      {map&&list.length>0&&<DiscoveryMap list={list} open={show}/> }
      {emptyWatchlist?<section className="watchlist-empty">
        <Bookmark aria-hidden="true"/>
        <div><h2>Save your first mountain</h2>
          <p>Choose “Add a mountain” to search worldwide, or use the bookmark on a resort in Discover.</p></div>
      </section>:!list.length && <p>{mine && !saved.length ? 'Bookmark a resort in Discover to track it here.' : 'No matches. Try another mountain or region.'}</p>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {list.map(r => <article key={r.name} className="relative mountain-card">
          <button className="block w-full text-left" onClick={() => show(r)}>
            <div className="relative card-photo overflow-hidden"><Scenery r={r} card/>
              <div className="absolute bottom-4 left-5"><b>{r.name}</b><p>{r.region}{point && ' · ' + miles(r, point) + ' mi'}</p></div>
              <BaseDepth r={r}/>
            </div>
            <SurfaceChip r={r}/>
            <Stats r={r} /></button>{pin(r)}</article>)}
      </div>
      {list.length>0&&<details className="mt-6"><summary>Photography credits</summary>
        {list.map(r=><p key={r.name}>{r.name} · <Credits r={r}/></p>)}
      </details>}</>}</>}
      {!demo && <DirectoryCredit/>}
      <footer className="experience-settings"><MotionSetting/></footer>
    </main>
    {detail && <Details bookmark={pin(detail)} r={detail} stars={stars} initial={initial} close={() => {setInitial(undefined); show(undefined)}} />}</>
}
createRoot(document.getElementById('root')!).render(<Provider><MotionProvider><Boundary><App /></Boundary></MotionProvider></Provider>)
