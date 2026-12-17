import {useEffect,useRef} from 'react'
import type {Scene} from './weather'

export function Atmosphere({scene,wind,strength}:{scene:Scene;wind:number;strength:number}){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')
    if(!ctx||scene==='Dry'||scene==='Unknown')return
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    let id=0,previous=0,w=0,h=0
    const particles=Array.from({length:720},(_,i)=>{
      const rain=scene==='Rain'||(scene==='Mixed'&&i%2===0)
      const depth=0.28+Math.random()*.72
      return {x:Math.random(),y:Math.random(),rain,depth,phase:Math.random()*6.28}
    })
    function resize(){
      const ratio=Math.min(devicePixelRatio,2)
      w=canvas.clientWidth; h=canvas.clientHeight
      canvas.width=w*ratio;canvas.height=h*ratio
      ctx!.setTransform(ratio,0,0,ratio,0,0)
      restart()
    }
    function draw(now:number){
      const dt=Math.min((now-previous)/1000,.05)
      previous=now
      ctx!.clearRect(0,0,w,h)
      const drift=12+Math.min(40,wind)*3
      const count=Math.min(particles.length,strength*Math.max(85,w*h/1550))
      for(let i=0;i<count;i++){
        const p=particles[i],d=p.depth
        const dx=drift*d+(p.rain?0:Math.sin(now*.001+p.phase)*23)
        const dy=(p.rain?880:68+strength*22)*d
        p.x=(p.x+dx*dt/(w+40)+1)%1
        p.y=(p.y+dy*dt/(h+50))%1
        const x=p.x*(w+40)-20,y=p.y*(h+50)-25
        ctx!.globalAlpha=d*(p.rain?.58:.92)
        ctx!.beginPath()
        if(p.rain){
          ctx!.strokeStyle='#c8e8ff';ctx!.lineWidth=.65+d
          ctx!.moveTo(x,y);ctx!.lineTo(x+dx*.025,y+dy*.025);ctx!.stroke()
        }else{
          ctx!.fillStyle='white';ctx!.arc(x,y,(2.1+.45*strength)*d,0,Math.PI*2);ctx!.fill()
        }
      }
      if(!motion.matches&&!document.hidden)id=requestAnimationFrame(draw)
    }
    function restart(){
      cancelAnimationFrame(id)
      if(!document.hidden&&w&&h)draw(performance.now())
    }
    const observer=new ResizeObserver(resize)
    observer.observe(canvas)
    motion.addEventListener('change',restart)
    document.addEventListener('visibilitychange',restart)
    return ()=>{
      cancelAnimationFrame(id);observer.disconnect()
      motion.removeEventListener('change',restart)
      document.removeEventListener('visibilitychange',restart)
    }
  },[scene,wind,strength])
  return <canvas ref={ref} className="atmosphere" aria-hidden="true"/>
}
