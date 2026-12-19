const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const { randomBytes, createHash } = require('node:crypto')
const { id, name } = require('../application.json')
const host = process.env.BIND_HOST || '127.0.0.1'
const port = Number(process.env.PORT || (33900 + id))
const root = path.join(__dirname, '../frontend')
const file = process.env.DB_PATH || path.join(__dirname, '../database/app.sqlite')
fs.mkdirSync(path.dirname(file), {recursive:true})
const db = new DatabaseSync(file)
db.exec('PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS states(account TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload)), updated INTEGER NOT NULL)')
const get = db.prepare('SELECT rev,payload FROM states WHERE account=?')
const put = db.prepare('INSERT INTO states VALUES(?,?,?,?) ON CONFLICT(account) DO UPDATE SET rev=excluded.rev,payload=excluded.payload,updated=excluded.updated')
const domain = require('./domain.cjs')
put.run('sample',0,JSON.stringify(domain.seed()),Date.now())
const allowed = new Set(fs.readdirSync(root).filter(f=>/^[\w.-]+\.(?:css|js|html|png|svg|webp|ico|woff2)$/.test(f)))
const types = {'.js':'application/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'}
function fail(status,message){throw Object.assign(new Error(message),{status})}
async function read(req,limit){
 const chunks=[]
 let bytes=0
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  bytes+=chunk.length
  if(bytes>limit)fail(413,'请求过大')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks)
}
const server = http.createServer(async(req,res)=>{
 const send=(status,body)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(body))
 }
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
 try{
  const route=req.url.split('?')[0]
  if(route==='/api/health'&&req.method==='GET')return send(200,{ok:true,id})
  if(route==='/api/state'||(id===18&&route==='/store/dictate')){
   const origin=req.headers.origin
   if((req.headers['sec-fetch-site'] && !['none','same-origin'].includes(req.headers['sec-fetch-site'])) || (origin && !['https://'+req.headers.host,'http://'+req.headers.host].includes(origin)))fail(403,'请从本应用访问')
   const cookie='txj'+id
   let token=(req.headers.cookie||'').split(/;\s*/).find(s=>s.startsWith(cookie+'='))?.split('=')[1]
   if(!/^[0-9a-f]{64}$/.test(token||'')){
    if(req.method!=='GET')fail(401,'请刷新后重试')
    token=randomBytes(32).toString('hex')
    res.setHeader('Set-Cookie',cookie+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000'+(req.headers['x-forwarded-proto']==='https'?'; Secure':''))
   }
   const account=createHash('sha256').update(token).digest('hex')
   if(route==='/store/dictate'){
    if(req.method!=='POST'||req.headers['content-type']!=='application/octet-stream')fail(400,'录音格式错误')
    const audio=await read(req,1440000)
    if(audio.length<9600||audio.length%2)fail(400,'录音时长或编码错误')
    return send(200,await require('./dictation.js')(audio.toString('base64')))
   }
   if(req.method==='GET'){
    const row=get.get(account)||get.get('sample')
    return send(200,{rev:row.rev,data:JSON.parse(row.payload)})
   }
   if(req.method!=='PUT'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))fail(415,'请提交 JSON')
   const input=JSON.parse((await read(req,(id===20?40:3)*1024*1024)).toString())
   db.exec('BEGIN IMMEDIATE')
   try{
    const row=get.get(account)||get.get('sample')
    if(input?.rev!==row.rev)fail(409,'另一页面已经修改，请刷新后重试')
    const next=domain.update(input,JSON.parse(row.payload))
    if(!next)fail(422,'请检查输入和操作权限')
    put.run(account,row.rev+1,JSON.stringify(next),Date.now())
    db.exec('COMMIT')
    return send(200,{rev:row.rev+1,...(id===21?{data:next}:{})})
   }catch(e){db.exec('ROLLBACK');throw e}
  }
  const f=route==='/'?'index.html':route.slice(1)
  if(!allowed.has(f)||!['GET','HEAD'].includes(req.method))fail(404,'页面不存在')
  res.writeHead(200,{'Content-Type':types[path.extname(f)]})
  fs.createReadStream(path.join(root,f)).pipe(res)
 }catch(e){
  send(e.status || (e instanceof SyntaxError?400:500),{error:e.status?e.message:'无法处理请求，请核对后重试'})
 }
})
server.listen(port,host,()=>console.log(name+' http://'+host+':'+server.address().port+'/'))
