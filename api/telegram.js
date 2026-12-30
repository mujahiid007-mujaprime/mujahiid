import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'

function telegramUrl(value){
  const u=new URL(value)
  if(u.origin!=='https://t.me'||u.username||u.password||!/^\/(?:[a-zA-Z][a-zA-Z0-9_]{2,31}|(?:\+|joinchat\/)[a-zA-Z0-9_-]{5,})\/?$/.test(u.pathname)||/^\/yourgroup\/?$/i.test(u.pathname))throw Error()
  return u.origin+u.pathname.replace(/\/$/,'')
}

export default async function telegram(req,res){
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
    const value=snap.get('tgGroup')
    if(!value || /^https:\/\/t\.me\/yourgroup\/?$/i.test(value)){
      if(req.query.open==='1')return res.status(404).send('Tautan Telegram belum ditambahkan oleh admin Mujahiid.')
      return res.status(200).json({link:''})
    }
    const link=telegramUrl(value)
    if(req.query.open==='1'){
      res.setHeader('Location',link)
      return res.status(302).end()
    }
    return res.status(200).json({link})
  }catch{
    return res.status(503).send('Tautan grup belum tersedia. Silakan hubungi admin Mujahiid.')
  }
}
