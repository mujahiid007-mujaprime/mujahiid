import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'

function tutorialURL(value){
  const u=new URL(value)
  if(u.protocol!=='https:'||u.port||u.username||u.password)throw Error()
  const host=u.hostname.replace(/^(www|m|music)\./,'')
  const [,type,key]=u.pathname.split('/')
  const id=host==='youtu.be'?type:host==='youtube.com'?(type==='watch'?u.searchParams.get('v'):['shorts','live','embed'].includes(type)?key:null):null
  if(host==='canva.com'&&u.pathname.startsWith('/designschool/'))return u.href
  if(!id||!/^[-_a-zA-Z0-9]{11}$/.test(id))throw Error()
  return u.href
}

export default async function tutorial(req,res){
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
    const value=snap.get('verificationTutorialUrl')
    let link='https://www.canva.com/designschool/'
    if(value)link=tutorialURL(value)
    else try{link=tutorialURL(snap.get('passwordLink'))}catch{}
    if(req.query.open==='1'){
      res.setHeader('Location',link)
      return res.status(302).end()
    }
    return res.status(200).json({link,custom:Boolean(value)})
  }catch{
    return res.status(503).send('Tautan tutorial belum tersedia. Silakan hubungi admin Mujahiid.')
  }
}
