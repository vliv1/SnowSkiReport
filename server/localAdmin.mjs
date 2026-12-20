// Registered only by the Vite development server, never by the deployed Node app.
import {neon} from '@neondatabase/serverless'
import {allowLogin,authorized,grant,revoke,verifyPassword} from './access.mjs'

export function localRequest(req){
  const host=req.headers.host
  return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
    && req.headers.origin==='http://'+host && !req.headers['x-forwarded-for']
    && req.headers['content-type']==='application/json'
}

export function localAdmin(hash){
  return async (req,res,next)=>{
    if(req.url!=='/api/local-admin')return next()
    const reply=(status,value=null)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(value))
    if(!hash||req.method!=='POST'||!localRequest(req))return reply(403)
    let body
    try{
      let data=''
      req.setEncoding('utf8')
      for await(const part of req){
        data+=part
        if(data.length>2048)return reply(413)
      }
      body=JSON.parse(data)
    }catch{return reply(400)}
    const {action,username,password,code}=body??{}
    const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    try{
      if(action==='login'){
        if(!allowLogin('admin'))return reply(429)
        if(!await verifyPassword(password,hash)||username!=='admin')return reply(403)
        return reply(200,grant('admin',15))
      }
      if(!authorized(token,'admin'))return reply(401)
      if(action==='logout'){
        revoke(token,'admin')
        return reply(200,{})
      }
      const sql=neon(process.env.DATABASE_URL)
      if(action==='list'){
        return reply(200,await sql`SELECT code,title,organizer_name,cancelled,end_date,expires_at<=now() AS expired
          FROM trip_polls ORDER BY expires_at DESC`)
      }
      if(typeof code!=='string'||!(/^[A-F0-9]{12}$/).test(code)||!['cancel','reopen','delete'].includes(action))return reply(400)
      const rows=action==='delete'
        ?await sql`DELETE FROM trip_polls WHERE code=${code} RETURNING code`
        :await sql`UPDATE trip_polls SET cancelled=${action==='cancel'} WHERE code=${code} AND expires_at>now() RETURNING code`
      return rows.length?reply(200,{code}):reply(404)
    }catch{return reply(503)}
  }
}
