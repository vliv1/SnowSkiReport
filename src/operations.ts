export interface Report {
  checked:number;published:number|null;entries:{name:string;open:boolean}[]
  summary?:{open:number;total:number}
}
const normalize=(name:string)=>name.toLowerCase().replace(/[’'\s.]/g,'')
export function operations(report?:Report,now=Date.now()){
  const fresh=!!report?.published && report.published<=now+300000 && now-report.published<=43200000 &&
    now-report.checked<=1800000 && report.checked<=now+300000
  const entries=report?.entries??[]
  const open=entries.filter(t=>t.open).length
  const total=report?.summary??(entries.length?{open,total:entries.length}:undefined)
  const conflict=!!entries.length&&!!total&&(open>total.open||open<total.open&&entries.length===total.total||total.open===total.total&&open<entries.length)
  const byName=new Map<string,string>()
  if(fresh&&!conflict)for(const entry of entries){
    const name=normalize(entry.name)
    byName.set(name,byName.has(name)?'Unknown':entry.open?'Open':'Closed')
  }
  return {fresh:fresh&&!conflict,total:fresh&&!conflict?total:undefined,
    status:(name:string)=>byName.get(normalize(name))??'Unknown'}
}
