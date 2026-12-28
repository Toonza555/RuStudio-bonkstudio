import fs from 'node:fs'
import path from 'node:path'
import {gzipSync,brotliCompressSync} from 'node:zlib'
const [, ,root,target]=process.argv
if(!root||!target)throw Error('node patch.mjs ../rustudio-web https://rustudio-mcp.ACCOUNT.workers.dev')
const file=path.resolve(root,'dist','index.html')
let html=fs.readFileSync(file,'utf8')
if(!html.includes('<head>')||!html.includes('rustudio-web-'))throw Error('Unexpected index.html')
html=html.replace(/<!-- rustudio-worker-start -->[\s\S]*?<!-- rustudio-worker-end -->/,'')
function install(worker){
  const Native=window.WebSocket
  let key
  window.WebSocket=new Proxy(Native,{
    construct(ctor,args,newTarget){
      const url=new URL(args[0],location.href)
      if(url.pathname!=='/__mcp_ws'||url.host!==location.host)return Reflect.construct(ctor,args,newTarget)
      if(!key)key=prompt('Rustudio MCP • STUDIO_KEY for '+worker)?.trim()
      if(!/^[0-9a-f]{64}$/.test(key||'')){key=null;throw Error('Invalid Studio key')}
      const ws=Reflect.construct(ctor,[worker.replace(/^https:/,'wss:')+'/__mcp_ws',['rustudio',key]],newTarget)
      ws.addEventListener('message',event=>{
        try{
          const msg=JSON.parse(event.data)
          if(msg.type==='registered')console.info('MCP URL',msg.mcp_url)
        }catch{}
      })
      return ws
    }
  })
}
if(target!=='--undo'){
  const u=new URL(target)
  if(u.protocol!=='https:'||u.origin!==target.replace(/\/$/,'')||!u.hostname.endsWith('.workers.dev'))throw Error('Use the HTTPS workers.dev origin only')
  const tag='<!-- rustudio-worker-start --><script>('+install.toString()+')('+JSON.stringify(u.origin)+')</script><!-- rustudio-worker-end -->'
  html=html.replace('<head>',()=>'<head>'+tag)
}
for(const [name,data] of [[file,html],[file+'.gz',gzipSync(html)],[file+'.br',brotliCompressSync(Buffer.from(html))]]){
  fs.writeFileSync(name+'.tmp',data)
  fs.renameSync(name+'.tmp',name)
}
console.log('Updated',file,'and gzip/Brotli variants')
