self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>{
 if(event.data?.json()?.type!=="quota-open")return
 event.waitUntil(self.registration.showNotification('Kuota Mujahiid sudah dibuka!',{
  body:'Ketuk untuk melihat sisa kuota dan memulai verifikasi. Tempat bisa terisi kembali.',
  tag:'mujahiid-quota',icon:'/logo-mujahiid.png'
 }))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const target=new URL('/verifikasi-canva/',self.location.origin)
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
  const tab=windows.find(w=>['/verifikasi-canva',target.pathname].includes(new URL(w.url).pathname))
  if(!tab)return self.clients.openWindow(target.href)
  tab.postMessage('quota-refresh')
  return tab.focus()
 })())
})
