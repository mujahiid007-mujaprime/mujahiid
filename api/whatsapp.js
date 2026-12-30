import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'

function validate(value){
  const url=new URL(value)
  if(url.origin!=='https://chat.whatsapp.com'||url.username||url.password||!/^\/[a-zA-Z0-9_-]{10,64}\/?$/.test(url.pathname))throw Error()
  return url.origin+url.pathname.replace(/\/$/,'')
}

export default async function whatsapp(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0')
  res.setHeader('Referrer-Policy','no-referrer')
  if(!['GET','HEAD'].includes(req.method))return res.status(405).end()
  try{
    if(!getApps().length){
      const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
      if(key.project_id!=='akses-canva-full')throw Error()
      initializeApp({credential:cert(key),projectId:key.project_id})
    }
    const snap=await getFirestore().doc('admin_config/settings').get()
    let value=snap.get('waGroup')
    if(value===undefined){
      // Keep the existing group available only until the first admin save.
      const legacy=await fetch('https://mujahiid.pages.dev/grup-whatsapp',{redirect:'manual',signal:AbortSignal.timeout(4000)})
      value=legacy.headers.get('location')
    }
    const link=validate(value)
    if(req.query.open==='1'){
      res.setHeader('Location',link)
      return res.status(302).end()
    }
    return res.status(200).json({link})
  }catch{
    return res.status(503).send('Tautan grup belum tersedia. Silakan hubungi admin Mujahiid.')
  }
}
