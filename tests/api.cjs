const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const path=require('node:path')
const fs=require('node:fs')
const {id}=require('../application.json')
const work=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'txj'+id+'-'))
const DB_PATH=path.join(work,'test.sqlite')
let app,root
async function start(){
 app=spawn(process.execPath,[path.join(__dirname,'../backend/server.cjs')],{env:{...process.env,BIND_HOST:'127.0.0.1',PORT:'0',DB_PATH},windowsHide:true})
 app.stderr.pipe(process.stderr)
 const [line]=await once(app.stdout,'data')
 root=line.toString().match(/http:.+/)[0].trim()
}
async function stop(){if(app?.exitCode===null){app.kill();await once(app,'exit')}}
const get=cookie=>fetch(root+'api/state',{headers:{cookie}})
const put=(cookie,payload)=>fetch(root+'api/state',{method:'PUT',headers:{cookie,'content-type':'application/json'},body:JSON.stringify(payload)})
;(async()=>{
 await start()
 const res=await get('')
 const cookie=res.headers.get('set-cookie').split(';')[0]
 const sample=await res.json()
 assert.equal(sample.rev,0)
 const data=structuredClone(sample.data)
 assert.equal((await put('',{})).status,401)
 assert.equal((await fetch(root+'database/app.sqlite')).status,404)
 assert.equal((await fetch(root+'backend/server.cjs')).status,404)
 assert.equal((await get('')).status,200)
 assert.equal((await put(cookie,{rev:0,data:42})).status,422)
 let change
 if(id===18){
  assert.equal(data.length,210)
  data[0].a=2
  assert.equal((await put(cookie,{rev:0,data})).status,422)
  data[0].q=8;data[0].a=176
  change={rev:0,data}
 }else if(id===19){
  assert.equal(data.length,50)
  data[0].sent='谢谢您反馈，我们会核对配餐。'
  assert.equal((await put(cookie,{rev:0,data})).status,422)
  data[0].sent='请联系 139 1234 5678'
  assert.equal((await put(cookie,{rev:0,data,confirmed:0})).status,422)
  data[0].sent='谢谢您反馈，我们会核对配餐。'
  change={rev:0,data,confirmed:0}
 }else{
  assert.equal(data.length,5)
  assert.equal((await put(cookie,{rev:0,n:'老街坊',action:'remind',c:'短信'})).status,422)
  change={rev:0,n:'面面',action:'checkout',coupon:'b',amount:2200}
 }
 const updated=await put(cookie,change)
 assert.equal(updated.status,200)
 assert.equal((await put(cookie,change)).status,409)
 assert.deepEqual(await (await get('')).json(),sample)
 await stop()
 await start()
 const session=await(await get(cookie)).json()
 assert.equal(session.rev,1)
 assert.notDeepEqual(session.data,sample.data)
 if(id===21){
  assert.equal(session.data[0].p,132)
  assert.equal((await put(cookie,{...change,rev:1})).status,422)
  const bill=await (await put(cookie,{...change,rev:1,coupon:'p'})).json()
  assert.equal(bill.data[0].p,49)
  assert.equal((await put(cookie,{rev:2,n:'面面',action:'subscribe',c:'不订阅'})).status,200)
  assert.equal((await put(cookie,{rev:3,n:'面面',action:'remind',c:'站内信'})).status,422)
 }
 console.log(id,'PASS validation, storage, session isolation, conflicts, restart, business rules')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await stop();if(fs.existsSync(DB_PATH))fs.unlinkSync(DB_PATH);fs.rmdirSync(work)})
