import {useEffect,useRef,useState,type ReactNode} from 'react'

// Show the hint only when the actual table is wider than its container.
export function ComparisonScroll({label,children,className=''}:{
  label:string
  children:ReactNode
  className?:string
}){
  const ref=useRef<HTMLDivElement>(null)
  const [wide,setWide]=useState(false)
  useEffect(()=>{
    const region=ref.current!
    const observer=new ResizeObserver(()=>setWide(region.scrollWidth>region.clientWidth+1))
    observer.observe(region)
    const table=region.querySelector('table')
    if(table)observer.observe(table)
    return ()=>observer.disconnect()
  },[])
  return <>
    {wide&&<small className="compare-hint">↔ Scroll sideways to see all mountains</small>}
    <div ref={ref} className={'overflow-x-auto '+className} role="region" aria-label={label} tabIndex={wide?0:undefined}>
      {children}
    </div>
  </>
}
