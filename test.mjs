import WS from 'ws'
import {once} from 'node:events'
import {randomBytes,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const host='http://127.0.0.1:8787',origin='http://127.0.0.1:8088',url=host.replace('http','ws')+'/__mcp_ws'
const session=randomBytes(12).toString('hex'),token=randomBytes(32).toString('hex')
const bad=new WS(url,['rustudio','1'.repeat(64)],{origin})
assert.match((await once(bad,'error'))[0].message,/403/)
const ws=new WS(url,['rustudio','0'.repeat(64)],{origin})
await once(ws,'open')
const send=m=>ws.send(JSON.stringify(m))
send({type:'register',session,token})
const endpoint=JSON.parse((await once(ws,'message'))[0]).mcp_url
assert.equal(endpoint,host+'/__mcp/'+session)
assert.equal((await fetch(endpoint)).status,401)
ws.on('message',raw=>{
  const m=JSON.parse(raw)
  if(m.type==='request')setTimeout(()=>send({type:'response',id:m.id,response:{id:m.message.id,jsonrpc:'2.0',result:{tools:[]}}}),m.message.method==='tools/call'?1700:0)
})
const rpc=(method,key)=>fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+key,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:{}})})
assert.deepEqual((await (await rpc('tools/list',token)).json()).result,{tools:[]})
const meta=await (await fetch(host+'/.well-known/oauth-authorization-server')).json()
assert.equal(meta.issuer,host)
const redirect_uri='https://example.com/callback'
const {client_id}=await (await fetch(meta.registration_endpoint,{method:'POST',body:JSON.stringify({redirect_uris:[redirect_uri]})})).json()
assert.ok(client_id)
const code_verifier=randomBytes(40).toString('hex')
const auth=await fetch(meta.authorization_endpoint+'?'+new URLSearchParams({client_id,redirect_uri,resource:endpoint,response_type:'code',code_challenge_method:'S256',code_challenge:createHash('sha256').update(code_verifier).digest('base64url')}))
const html=await auth.text()
const auth_id=html.match(/name="auth_id" value="([^"]+)"/)?.[1]
assert.ok(auth_id,html.slice(0,250))
const result=await fetch(meta.authorization_endpoint,{method:'POST',redirect:'manual',body:new URLSearchParams({action:'allow',auth_id,token,session_id:session})})
assert.equal(result.status,302)
const code=new URL(result.headers.get('location')).searchParams.get('code')
const {access_token}=await (await fetch(meta.token_endpoint,{method:'POST',body:new URLSearchParams({client_id,redirect_uri,code_verifier,grant_type:'authorization_code',code})})).json()
assert.ok(access_token)
const sse=await (await rpc('tools/call',access_token)).text()
assert.match(sse,/keepalive[\s\S]*event: message[\s\S]*"tools"/)
ws.close()
console.log('PASS WebSocket, invalid key, Bearer, OAuth PKCE, tools/list, tools/call SSE')
