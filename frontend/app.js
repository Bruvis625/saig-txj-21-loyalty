const $=id=>document.getElementById(id),esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let timer
function say(v){$('note').textContent=v;clearTimeout(timer);timer=setTimeout(()=>$('note').textContent='',4500)}

let data=[],revision=0,saving=0,dirty=false,queue=Promise.resolve()
function fail(e){
 dirty=true
 $('state').textContent='未保存 · '+e.message
 $('state').classList.add('warn')
 say('请保留当前输入，刷新后重试。')
}
async function init(){
 try{
  const r=await fetch('api/state')
  if(!r.ok)throw Error('读取失败')
  const result=await r.json()
  data=result.data;revision=result.rev
  render()
  document.querySelector('main').inert=false
  $('state').textContent='独立演示 · '+(revision?'已保存':'模拟数据')
 }catch(e){fail(e)}
}
async function put(payload){
 const r=await fetch('api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({rev:revision,...payload})})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'保存失败')
 revision=result.rev
 $('state').textContent='独立演示 · 已保存'
 return result
}
window.addEventListener('beforeunload',e=>{if(saving||dirty){e.preventDefault();e.returnValue=true}})
const [year,month]=new Date(Date.now()+28800000).toISOString().slice(0,7).split('-').map(Number)
$('month').innerHTML='<option value="0">不提供</option>'+Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' 月</option>').join('')
let current=0

async function act(payload){
 if(saving||dirty)return
 saving=1
 document.querySelector('main').inert=true
 try{
  const result=await put(payload)
  data=result.data
  if(['join','reset'].includes(payload.action)){
   $('lookupMember').value='';$('nick').value=''
   $('segment').selectedIndex=$('month').selectedIndex=$('channel').selectedIndex=current=0
  }
  const msg=data[current].log[0]
  render()
  say(payload.action==='reset'?'已恢复模拟会员':msg)
 }catch(e){fail(e)}
 finally{saving=0;document.querySelector('main').inert=false}
}
function resetDemo(){if(confirm('清除当前改动，恢复模拟会员？'))act({action:'reset'})}
function join(){
 const n=$('nick').value.trim()
 if(!/^[\p{L}\p{N}_-]{1,12}$/u.test(n)||/\d{5,}/.test(n.normalize('NFKC'))||data.some(x=>x.n===n))return say('请输入未使用的模拟昵称，只填文字、短数字、下划线或连字符')
 act({action:'join',n,m:+$('month').value,c:$('channel').value})
}
function eligible(x){return x.m===month&&x.used!==year}
function settlement(){
 const x=data[current],k=$('coupon').value,raw=$('amount').value
 if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(raw)||Number(raw)<=0)return {error:'金额应大于 0，最多两位小数'}
 const amount=Math.round(Number(raw)*100)
 if(k==='b'&&(!eligible(x)||amount<2000)||k==='p'&&(x.p<100||amount<1000))return {error:'未达到核销条件'}
 const discount=k==='b'?1000:k==='p'?500:0
 const due=amount-discount,earned=Math.floor(due/100)
 return {k,discount:discount/100,due:(due/100).toFixed(2),earned,balance:x.p+earned-(k==='p'?100:0)}
}
function previewBill(){
 const v=settlement()
 $('billPreview').textContent=v.error||'减 ¥'+v.discount+'　实付 ¥'+v.due+'　新增 '+v.earned+' 分　结余 '+v.balance+' 分'
 $('applyBill').disabled=!!v.error
}
function order(){
 const x=data[current],v=settlement()
 if(v.error)return say(v.error)

 act({action:'checkout',n:x.n,coupon:v.k,amount:Math.round(100*Number($('amount').value))})
}
function remind(){
 const {n,c}=data[current]
 if(c==='不订阅')return say('未获同意')
 if(confirm('已获'+c+'订阅同意，确认模拟发送提醒？'))act({action:'remind',n,c})
}
function change(c){act({action:'subscribe',n:data[current].n,c})}
function showDetail(){if(matchMedia('(max-width:760px)').matches)$('detail').scrollIntoView({block:'start'})}
function showReturn(rows){
 const single=rows.filter(x=>x.t===1),opted=single.filter(x=>x.c!=='不订阅')
 $('returnFilter').textContent='首购未复购 '+single.length+' 人 · 已同意提醒 '+opted.length+' 人　查看 →'
}
function segmentMembers(){

 const rows=data;showReturn(rows)
 let count=0
 document.querySelectorAll('#people button').forEach((el,i)=>{
  const x=rows[i]
  const show=x.n.includes($('lookupMember').value.trim())&&[true,!x.t,x.t===1,x.t>=2,eligible(x),x.p>=100,x.c!=='不订阅',x.c==='不订阅',x.t===1&&x.c!=='不订阅'][$('segment').selectedIndex]
  el.hidden=!show;if(show)count++
 })
 $('memberCount').textContent=count+' / '+rows.length+' 位'
 {
  const list=Array.from($('people').children)
  $('detail').hidden=!count
  if(count&&list[current]?.hidden){current=list.findIndex(el=>!el.hidden);render()}
 }
}
function render(){current=Math.min(data.length-1,current)
let b=data.filter(x=>x.t>0).length,r=data.filter(x=>x.t>1).length,x=data[current]
$('stats').innerHTML='<div>会员<b class="number">'+data.length+'</b></div><div>累计购买 ≥ 2 次 / 有消费<b class="number">'+r+' / '+b+'</b></div><div>累计复购率<b class="number">'+(b?(100*r/b).toFixed(1)+'%':'—')+'</b></div>'
$('people').innerHTML=data.map((v,i)=>'<button class="row '+(current===i?'selected':'')+'" onclick="current='+i+';render();showDetail()">'+esc(v.n)+'<small>'+v.t+' 单 · '+v.c+'</small></button>').join('')
$('detail').innerHTML='<section><div class="row"><h2>'+esc(x.n)+'</h2><b>'+x.p+' 积分</b></div><p>生日券 · '+(eligible(x)?'本月可用，满 20 减 10':x.used===year?'今年已用':x.m?x.m+' 月可用':'未提供月份')+'</p><div class="stack"><input id="amount" type="number" step=".01" oninput="previewBill()" aria-label="原价（元）" value="22"><select id="coupon" onchange="previewBill()" aria-label="优惠"><option value="">不使用优惠</option><option value="b" '+(eligible(x)?'':'disabled')+'>生日券 · 满 20 减 10</option><option value="p" '+(x.p>=100?'':'disabled')+'>100 分 · 满 10 减 5</option></select><output id="billPreview" style="font-weight:600;color:var(--accent)"></output><button id="applyBill" class="primary" onclick="order()">模拟结账并核销</button><small>每实付 1 元积 1 分，优惠互斥，每年生日月可用一张生日券。</small></div></section><section><h2>到店提醒 · '+x.c+'</h2>'+(x.c==='不订阅'?'<button onclick="change(\'站内信\')">同意站内信提醒</button> <button onclick="change(\'短信\')">同意短信提醒</button>':'<button onclick="remind()">模拟发送'+x.c+'</button> <button onclick="change(\'不订阅\')">一键退订</button>')+'<hr><b>操作记录</b>'+x.log.map(s=>'<p>'+esc(s)+'</p>').join('')+'</section>';previewBill();segmentMembers()}


init()
