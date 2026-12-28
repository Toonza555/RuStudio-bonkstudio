import {createMcpRelay} from './relay.mjs'
import {timingSafeEqual} from 'node:crypto'
const enc=new TextEncoder()
export default {
  fetch(r,env){
    const u=new URL(r.url)
    if(!/^\/(?:__mcp(?:[\/_]|$)|\.well-known\/)/.test(u.pathname))return new Response('Rustudio MCP relay',{status:404})
    if(u.pathname==='/__mcp_ws'){
      if(r.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:426})
      const [protocol,key]= (r.headers.get('Sec-WebSocket-Protocol')||'').split(/,\s*/)
      if(!/^[a-f0-9]{64}$/.test(env.STUDIO_KEY||'') || protocol!=='rustudio' ||
        r.headers.get('Origin')!==env.STUDIO_ORIGIN || !/^[a-f0-9]{64}$/.test(key||'') ||
        !timingSafeEqual(enc.encode(key),enc.encode(env.STUDIO_KEY)))return new Response(null,{status:403})
    }
    return env.ROOM.get(env.ROOM.idFromName(u.origin)).fetch(r)
  }
}
export class Relay {
  constructor(ctx){
    this.sql=ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY, payload TEXT)')
    this.lastSweep=0
  }
  fetch(r){
    const u=new URL(r.url)
    this.core??=createMcpRelay({publicOrigin:u.origin,maxSessions:8,
      load:()=>this.sql.exec('SELECT payload FROM snapshot WHERE id=1').toArray()[0]?.payload,
      save:data=>this.sql.exec('INSERT OR REPLACE INTO snapshot VALUES(1,?)',data)})
    if(Date.now()-this.lastSweep>60000){this.lastSweep=Date.now();this.core.sweep()}
    const req={url:u.pathname+u.search,method:r.method,headers:Object.fromEntries(r.headers),
      socket:{remoteAddress:r.headers.get('cf-connecting-ip')||'unknown'},
      async *[Symbol.asyncIterator](){if(r.body)yield* r.body}}
    if(u.pathname==='/__mcp_ws'){
      const [client,ws]=Object.values(new WebSocketPair())
      ws.accept()
      const handlers=this.core.attach(req,{
        sendJson(data){try{ws.send(JSON.stringify(data));return true}catch{return false}},
        close(code,reason){ws.close(code,reason)}
      })
      if(handlers){
        const timer=setTimeout(()=>ws.close(1008,'Registration timed out'),15000)
        ws.addEventListener('message',e=>{
          try{
            const msg=JSON.parse(typeof e.data==='string'?e.data:new TextDecoder().decode(e.data))
            if(msg.type==='register')clearTimeout(timer)
            handlers.onMessage(msg)
          }catch{ws.close(1007,'Invalid message')}
        })
        const close=()=>{clearTimeout(timer);handlers.onClose()}
        ws.addEventListener('close',close)
        ws.addEventListener('error',close)
      }
      return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'rustudio'}})
    }
    return new Promise((resolve,reject)=>{
      let controller,cleanup
      const res={
        on(name,fn){if(name==='close')cleanup=fn},
        writeHead(status,values){
          const headers=new Headers(values)
          headers.delete('Content-Length')
          headers.delete('Connection')
          const stream=r.method==='HEAD'||[204,205,304].includes(status)?null:new ReadableStream({
            start(c){controller=c},cancel(){res.writableEnded=true;cleanup?.()}
          })
          this.headersSent=true
          resolve(new Response(stream,{status,headers}))
        },
        write(chunk){if(!this.writableEnded)controller?.enqueue(typeof chunk==='string'?enc.encode(chunk):chunk)},
        end(chunk){if(this.writableEnded)return;if(chunk)this.write(chunk);this.writableEnded=true;controller?.close();cleanup?.()},
        destroy(){controller?.error(new Error('Relay interrupted'));cleanup?.()}
      }
      this.core.serveHttp(req,res).catch(reject)
    })
  }
}
