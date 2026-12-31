(() => {
 const root=document.documentElement
 const os=matchMedia('(prefers-reduced-motion: reduce)')
 const limited=navigator.deviceMemory<=2 || navigator.hardwareConcurrency<=2
 let light,glow,frame=0,breaths=[]
 function apply(){
  light=limited||!!navigator.connection?.saveData
  const off=os.matches||light
  root.toggleAttribute('data-light-motion',off)
  if(!glow)return
  glow.classList.remove('lit')
  cancelAnimationFrame(frame)
  frame=0
  breaths.forEach(a=>a.cancel())
  breaths=[]
  if(!os.matches){
   for(const [selector,y,duration] of [['.portrait img',-1.5,4100],['#joinBuddy .pose',-1,3900],['#waGuide .pose',-1,3900],['.quota-student .still,.quota-student .eyelids',-.65,3800],['.miHead',-2,4450]]){
    for(const node of document.querySelectorAll(selector)){
     breaths.push(node.animate([{translate:'0 0'},{translate:'0 '+y+'px'}],{duration:duration/2,direction:'alternate',iterations:Infinity,easing:'ease-in-out',composite:'add'}))
    }
   }
  }
  window.dispatchEvent(new Event('motionchange'))
 }
 apply()
 navigator.connection?.addEventListener?.('change',()=>{
  if(light!==(limited||!!navigator.connection.saveData))apply()
 })
 os.addEventListener('change',apply)
 document.addEventListener('DOMContentLoaded',()=>{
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
