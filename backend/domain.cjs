const channels=['不订阅','站内信','短信']
const dateParts=()=>new Date(Date.now()+28800000).toISOString().slice(0,7).split('-').map(Number)
exports.seed=()=>['面面','老街坊','阿橙','小满','小竹'].map((n,i)=>({
 n,m:i?i:dateParts()[1],c:['站内信','不订阅','短信'][i%3],p:120-i*20,t:[4,1,2,0,1][i],log:[i%3===1?'模拟入会 · 未订阅':'模拟入会 · 已同意'+(i%3===0?'站内信':'短信')]
}))
exports.update=({action,n,m,c,amount,coupon},rows)=>{
 if(action==='reset')return exports.seed()
 if(typeof n!=='string'||!/^[\p{L}\p{N}_-]{1,12}$/u.test(n)||/\d{5,}/.test(n.normalize('NFKC')))return null
 const x=rows.find(x=>x.n===n)
 if(action==='join'){
  if(x||rows.length>=1000||!Number.isInteger(m)||m<0||m>12||!channels.includes(c))return null
  rows.unshift({n,m,c,p:0,t:0,log:['自愿入会 · '+(c==='不订阅'?c:'已同意'+c)]})
  return rows
 }
 if(!x)return null
 let msg
 if(action==='subscribe'){
  if(!channels.includes(c))return null
  x.c=c
  msg=c==='不订阅'?'已退订':'已同意'+c+'提醒'
 }else if(action==='remind'){
  if(x.c==='不订阅'||x.c!==c)return null
  msg='模拟'+c+' · 陶仙居今天也开火啦，路过欢迎进来吃碗面。'
 }else if(action==='checkout'){
  if(!Number.isInteger(amount)||amount<1||amount>999999||!['','p','b'].includes(coupon))return null
  const [year,month]=dateParts()
  if(coupon==='b'&&(x.used===year||x.m!==month||amount<2000))return null
  if(coupon==='p'&&(x.p<100||amount<1000))return null
  const due=amount-(coupon==='b'?1000:coupon==='p'?500:0)
  if(coupon==='b')x.used=year
  if(coupon==='p')x.p-=100
  const earned=Math.floor(due/100)
  x.p+=earned
  x.t++
  msg=(coupon==='b'?'生日券抵 10 元':coupon==='p'?'扣 100 分抵 5 元':'原价')+'，实付 ¥'+(due/100).toFixed(2)+'，增加 '+earned+' 分，结余 '+x.p+' 分'
 }else return null
 x.log.unshift(new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})+' · '+msg)
 return rows
}
