import {cert,initializeApp,getApps} from 'firebase-admin/app'
import {getFirestore,FieldValue} from 'firebase-admin/firestore'
import {createHash} from 'node:crypto'

const projectId='akses-canva-full'
function database(){
 if(!getApps().length){
  const emulator=process.env.FIRESTORE_EMULATOR_HOST && !process.env.VERCEL
  if(emulator)initializeApp({projectId:'demo-mujahiid'})
  else{
   const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON||'{}')
   if(key.project_id!==projectId)throw Error('Missing credentials')
   initializeApp({projectId,credential:cert(key)})
  }
 }
 return getFirestore()
}
function invitation(value){
 try{
  const u=new URL(value)
  const token=u.searchParams.get('token')
  if(u.origin==='https://www.canva.com'&&u.pathname==='/brand/join'&&!u.username&&!u.password&&token?.trim())
   return 'https://www.canva.com/brand/join?token='+encodeURIComponent(token)
 }catch{}
 return ''
}
function published(config,used){
 const max=config.maxUsers
 if(!Number.isSafeInteger(max)||max<0)throw Error('Missing quota')
 const fields={maxUsers:{integerValue:String(max)}}
 for(const k of ['tgGroup','verificationLink','youtubeLink','passwordLink']){
  try{
   const u=new URL(config[k])
   const allowed=k==='tgGroup'?['t.me']:['youtube.com','www.youtube.com','m.youtube.com','youtu.be','music.youtube.com']
   if(u.protocol==='https:'&&allowed.includes(u.hostname)&&!u.port&&!u.username&&!u.password)
    fields[k]={stringValue:u.href}
  }catch{}
 }
 return {fields,max,remaining:Math.max(0,max-used)}
}
const hash=s=>createHash('sha256').update(s).digest('hex')
export default async function quota(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method==='GET' && req.query?.web==='1')
  return res.status(200).json({apiKey:/^AIza[A-Za-z0-9_-]{35}$/.test(process.env.FIREBASE_WEB_API_KEY)?process.env.FIREBASE_WEB_API_KEY:''})
 if(!['GET','POST'].includes(req.method))return res.status(405).end()
 try{
  const db=database()
  const settings=db.doc('admin_config/settings')
  const signal=db.doc('admin_config/quota_public')
  const users=db.collection('user_activations')
  const count=users.orderBy('joinedAt','desc').count()
  if(req.method==='GET'){
   const [s,n]=await Promise.all([settings.get(),count.get()])
   if(!s.exists)return res.status(503).json({error:'Pengaturan belum diisi'})
   if(req.query?.fresh!=='1')res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=30')
   return res.status(200).json(published(s.data(),n.data().count))
  }
  if(req.headers['content-type']?.split(';')[0]!=='application/json'||req.headers.origin!=='https://'+req.headers.host)return res.status(403).end()
  const {action,code,id}=req.body||{}
  if(!['check','claim'].includes(action)||typeof code!=='string'||!/^[A-Z]{3}$/.test(code)||typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id))return res.status(400).end()
  const result=await db.runTransaction(async tx=>{
   const s=await tx.get(settings)
   const f=s.data()||{}
   if(f.password?.trim().toUpperCase()!==code)return {state:'wrong'}
   const link=invitation(f.inviteLink)
   if(!link)return {state:'missing'}
   const entry=users.doc('open_'+hash(id+'|'+link))
   let repeat=false
   if(action==='claim'){
    await tx.get(signal)
    repeat=(await tx.get(entry)).exists
   }
   const used=(await tx.get(count)).data().count
   const max=f.maxUsers
   if(!Number.isSafeInteger(max)||max<0||!Number.isSafeInteger(used))throw Error('Quota unavailable')
   if(repeat)return {state:'repeat',link,max,remaining:Math.max(0,max-used)}
   if(used>=max)return {state:'full',max,remaining:0}
   if(action==='check')return {state:'ok'}
   tx.create(entry,{kind:'invite_open',joinedAt:Date.now()})
   tx.set(signal,{changedAt:FieldValue.serverTimestamp()})
   return {state:'claimed',link,max,remaining:max-used-1}
  })
  return res.status(200).json(result)
 }catch(err){
  return res.status(err.code===8?429:503).json({error:'Layanan kuota belum tersedia'})
 }
}
