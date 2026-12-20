import {startCollector} from './collector.mjs'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {reports} from './reports.mjs'
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.svg':'image/svg+xml','.geojson':'application/geo+json','.json':'application/json'}
const server = createServer((req,res)=>reports(req,res,async()=>{
  const file=req.url.split('?')[0]||'/'
  const path=file==='/'?'/index.html':file
  const type=mime[extname(path)]
  if(!type||!/^\/(?:index\.html|carvebound\.svg|ski-areas\.json|powder-sw\.js|(?:assets|photos|trails)\/[\w.-]+)$/.test(path))return res.writeHead(404).end()
  try{
    const body=await readFile(new URL('../dist'+path,import.meta.url))
    res.writeHead(200,{'Content-Type':type}).end(body)
  }catch{res.writeHead(404).end()}
}))
startCollector(server)
server.listen(Number(process.env.PORT||3000))
