(() => {
 const root=document.documentElement
 const os=matchMedia('(prefers-reduced-motion: reduce)')
 const key='muja-light-motion'
 let light=navigator.deviceMemory<=2 || navigator.hardwareConcurrency<=2 || !!navigator.connection?.saveData
 try {
  const saved=localStorage.getItem(key)
  if(saved!==null)light=saved==='1'
 } catch {}
 let toggle,glow,frame=0,breaths=[]
 function apply(){
  const off=os.matches||light
  root.toggleAttribute('data-light-motion',off)
  if(!toggle)return
  const en=root.lang==='en'
  toggle.textContent=(en?'Low motion':'Hemat animasi')+' · '+(os.matches?(en?'System':'Sistem'):light?(en?'On':'Aktif'):(en?'Off':'Nonaktif'))
  toggle.disabled=os.matches
  toggle.setAttribute('aria-pressed',String(off))
  glow.classList.remove('lit')
  cancelAnimationFrame(frame)
  frame=0
  breaths.forEach(a=>a.cancel())
  breaths=[]
  if(!off){
   for(const [selector,y,duration] of [['.portrait img',-1.5,4100],['#joinBuddy .pose',-1,3900],['#waGuide .pose',-1,3900],['.quota-student .still,.quota-student .eyelids',-.65,3800],['.miHead',-2,4450]]){
    for(const node of document.querySelectorAll(selector)){
     breaths.push(node.animate([{translate:'0 0'},{translate:'0 '+y+'px'}],{duration:duration/2,direction:'alternate',iterations:Infinity,easing:'ease-in-out',composite:'add'}))
    }
   }
  }
  window.dispatchEvent(new Event('motionchange'))
 }
 apply()
 os.addEventListener('change',apply)
 document.addEventListener('DOMContentLoaded',()=>{
  toggle=document.createElement('button')
  toggle.type='button'
  toggle.className='motion-toggle'
  document.querySelector('footer').append(toggle)
  toggle.onclick=()=>{
   light=!light
   try{localStorage.setItem(key,light?'1':'0')}catch{}
   apply()
  }
  new MutationObserver(apply).observe(root,{attributes:true,attributeFilter:['lang']})
  glow=document.createElement('div')
  glow.className='touch-light'
  glow.setAttribute('aria-hidden','true')
  document.body.append(glow)
  apply()
  let x,y,tx,ty,timeout
  function follow(){
   x+=(tx-x)*.32
   y+=(ty-y)*.32
   glow.style.transform='translate3d('+x+'px,'+y+'px,0)'
   frame=Math.abs(x-tx)+Math.abs(y-ty)>.5?requestAnimationFrame(follow):0
  }
  function touch(e){
   if(os.matches||light||!e.isPrimary)return
   tx=e.clientX
   ty=e.clientY
   if(!glow.classList.contains('lit')||e.type==='pointerdown'){
    x=tx
    y=ty
    glow.classList.add('lit')
   }
   if(!frame)frame=requestAnimationFrame(follow)
   clearTimeout(timeout)
   timeout=setTimeout(()=>glow.classList.remove('lit'),520)
   if(e.type==='pointerdown'){
    const ring=document.createElement('i')
    ring.className='touch-ring'
    ring.setAttribute('aria-hidden','true')
    ring.style.left=x+'px'
    ring.style.top=y+'px'
    document.body.append(ring)
    setTimeout(()=>ring.remove(),540)
   }
  }
  for(const type of ['pointermove','pointerdown'])window.addEventListener(type,touch,{passive:true})
 })
})()
