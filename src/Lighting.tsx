import type {Light,SkyData} from './weather'

export function SlopeLights(){
  // Perspective rows are illustrative, independent of any trail status.
  return <svg aria-hidden="true" className="slope-lights" viewBox="0 0 600 310" preserveAspectRatio="none">
    <defs>
      <radialGradient id="lamp"><stop stopColor="#fffad8" stopOpacity=".95"/>
        <stop offset=".22" stopColor="#ffdc94" stopOpacity=".5"/>
        <stop offset="1" stopColor="#ffae51" stopOpacity="0"/></radialGradient>
      <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#fff4c8" stopOpacity=".6"/><stop offset="1" stopColor="#c0e8ff" stopOpacity="0"/>
      </linearGradient>
    </defs>
    {[0,1].map(row=>Array.from({length:10},(_,i)=>{
      const t=i/9
      const x=315+(row?64:-38)+Math.sin(t*6+row)*44+(row?120:-146)*t*t
      const y=135+row*19+142*t*t+20*t
      const scale=.22+t*t
      return <g key={row+'-'+i} transform={`translate(${x} ${y}) scale(${scale})`}>
        <path d="M0 0 L-23 42 Q0 50 39 38Z" fill="url(#beam)"/>
        <path d="M0 0 V33" stroke="#121c31" strokeWidth="1.5"/>
        <ellipse cy="33" rx="30" ry="5" fill="#b6dcff" opacity=".18"/>
        <circle r="24" fill="url(#lamp)"/><rect x="-3" y="-1" width="7" height="3" rx="1" fill="#fffde3"/>
      </g>
    }))}
  </svg>
}

export function Air({sky,light,wind,mode}:{sky?:SkyData;light:Light;wind:number;mode:string}){
  const storm=mode==='Snowstorm'
  const fog=mode==='Fog'||(mode==='Auto'&&sky?.fog)
  const clouds=storm?88:mode==='Clouds'?95:mode==='Auto'?sky?.clouds??0:40
  const duration=1450/(12+wind)
  return <>
    <div aria-hidden className={'light-layer '+light}/>
    {light==='Night'&&<SlopeLights/>}
    {mode!=='Off'&&<>
      <div className="cloud-bank" aria-hidden style={{opacity:clouds/125,animationDuration:duration+'s'}}/>
      <div className="cloud-bank high" aria-hidden style={{opacity:clouds/185,animationDuration:duration*1.7+'s'}}/>
      {(fog||storm)&&<div className="mist" aria-hidden style={{opacity:fog?.85:.32}}/>}
    </>}
  </>
}
