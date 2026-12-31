import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore,FieldValue,FieldPath} from 'firebase-admin/firestore'
import {createHash} from 'node:crypto'
import push from 'web-push'

const hash=value=>createHash('sha256').update(value).digest('hex')
const services=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']
function parseSubscription(s){
 try{
  const url=new URL(s.endpoint)
  const host=url.hostname
  if(!services.includes(host)&&!host.endsWith('.notify.windows.com')&&!host.endsWith('.push.apple.com'))return
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||url.pathname==='/'||s.endpoint.length>4096)return
  const {auth,p256dh}=s.keys
  if(!/^[\w-]{22}$/.test(auth)||!/^[\w-]{87}$/.test(p256dh))return
  return {endpoint:url.href,keys:{auth,p256dh}}
 }catch{return}
}
async function vapid(db){
 const ref=db.doc('quota_push_private/vapid')
 const existing=await ref.get()
 if(existing.exists)return existing.data()
 const keys=push.generateVAPIDKeys()
 try{await ref.create(keys);return keys}
 catch(e){if(e.code!==6)throw e;return (await ref.get()).data()}
}
async function available(db,tx){
 const settings=db.doc('admin_config/settings')
 const count=db.collection('user_activations').orderBy('joinedAt','desc').count()
 const max=(await tx.get(settings)).get('maxUsers')
 if(!Number.isSafeInteger(max)||max<0)throw Error('quota')
 return max>(await tx.get(count)).data().count
}
async function deliver(doc,keys){
 const {sub,leaseUntil=0}=doc.data()
 if(leaseUntil>Date.now())return 'pending'
 try{
  // Only one tab may send this reminder. Never remove a newer registration.
  const lock=await doc.ref.update({leaseUntil:Date.now()+60000},{lastUpdateTime:doc.updateTime})
  const guard={lastUpdateTime:lock.writeTime}
  let result='sent'
  try{
   if(!parseSubscription(sub))result='expired'
   else await push.sendNotification(sub,JSON.stringify({type:'quota-open'}),{
    TTL:300,urgency:'high',timeout:7000,topic:'mujahiid-quota',
    vapidDetails:{subject:'https://www.mjhd.my.id/',...keys}
   })
  }catch(e){
   if(![404,410].includes(e.statusCode)){
    await doc.ref.update({leaseUntil:0},guard)
    return 'pending'
   }
   result='expired'
  }
  await doc.ref.delete(guard)
  return result
 }catch(e){return e.code===9||e.code===5?'skipped':'pending'}
}
export default async function alerts(req,res){
 res.setHeader('Cache-Control','private, no-store')
 const reply=(status,data)=>res.status(status).json(data)
 if(!['GET','POST'].includes(req.method))return reply(405,{})
 if(req.method==='POST'&&(req.headers.origin!=='https://'+req.headers.host||req.headers['content-type']?.split(';')[0]!=='application/json'))return reply(403,{})
 try{
  if(!getApps().length){
   const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
   if(key.project_id!=='akses-canva-full')throw Error()
   initializeApp({credential:cert(key),projectId:key.project_id})
  }
  const db=getFirestore()
  const queue=db.collection('quota_push_waiting')
  if(req.method==='GET')return reply(200,{publicKey:(await vapid(db)).publicKey})
  const {action,subscription,after}=req.body||{}
  if(action==='dispatch'){
   const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
   const user=token&&await getAuth().verifyIdToken(token).catch(()=>null)
   if(!user?.email_verified||user.firebase?.sign_in_provider!=='google.com'||!(await db.collection('mujahiid_admins').doc(user.uid).get()).exists)return reply(403,{})
   if(after&&!/^[a-f0-9]{64}$/.test(after))return reply(400,{})
   if(!await db.runTransaction(tx=>available(db,tx)))return reply(200,{open:false})
   let query=queue.orderBy(FieldPath.documentId())
   if(after)query=query.startAfter(after)
   const {docs}=await query.limit(31).get()
   const keys=docs.length?await vapid(db):null
   const results=await Promise.all(docs.slice(0,30).map(doc=>deliver(doc,keys)))
   return reply(200,{open:true,sent:results.filter(v=>v==='sent').length,pending:results.includes('pending'),next:docs.length>30?docs[29].id:null})
  }
  const sub=parseSubscription(subscription)
  if(!sub)return reply(400,{})
  const ref=queue.doc(hash(sub.endpoint+'|'+sub.keys.auth))
  if(action==='cancel'){await ref.delete();return reply(200,{active:false})}
  if(action==='status')return reply(200,{active:(await ref.get()).exists})
  if(action!=='subscribe')return reply(400,{})
  const active=await db.runTransaction(async tx=>{
   if(await available(db,tx))return false
   if(!(await tx.get(ref)).exists)tx.create(ref,{sub,created:FieldValue.serverTimestamp()})
   return true
  })
  return reply(200,{active})
 }catch(e){
  console.error('quota-alert',Number(e.code)||0)
  return reply(503,{})
 }
}
