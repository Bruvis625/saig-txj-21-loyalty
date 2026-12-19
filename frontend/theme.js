;(()=>{
 const doc=document.documentElement
 const system=matchMedia('(prefers-color-scheme:dark)')
 const key='txj-theme'
 function apply(choice){
  doc.dataset.theme=choice||(system.matches?'dark':'light')
  const button=document.getElementById('themeToggle')
  if(button){
   button.textContent=doc.dataset.theme==='dark'?'浅色模式':'深色模式'
   button.onclick=()=>{
    const next=doc.dataset.theme==='dark'?'light':'dark'
    apply(next)
    try{localStorage.setItem(key,next)}catch{}
   }
  }
 }
 function read(){let value;try{value=localStorage.getItem(key)}catch{}apply(value)}
 read()
 document.addEventListener('DOMContentLoaded',read)
 system.addEventListener('change',read)
})()
