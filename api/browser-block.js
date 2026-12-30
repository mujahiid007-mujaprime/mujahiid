import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {createHash} from 'node:crypto'

const duration=30*86400000
const limits=new Map()
export default async function browserBlock(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST')return res.status(405).end()
 if(req.headers.origin!=='https://'+req.headers.host||req.headers['content-type']?.split(';')[0]!=='application/json')return res.status(403).end()
 const {ticket,until}=req.body||{}
 const now=Date.now()
 if(typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket)||!Number.isSafeInteger(until)||until>now+duration+300000||until<=now-duration)return res.status(400).end()
 const ip=req.headers['x-real-ip']||req.socket?.remoteAddress
 if(limits.size>1000)for(const [k,v] of limits)if(v.end<=now)limits.delete(k)
 let bucket=limits.get(ip)
 if(!bucket||bucket.end<=now)limits.set(ip,bucket={n:0,end:now+60000})
 if(++bucket.n>20)return res.status(429).end()
 try{
  if(!getApps().length){
   const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
   if(key.project_id!=='akses-canva-full')throw Error()
   initializeApp({credential:cert(key),projectId:key.project_id})
  }
  const db=getFirestore()
  const id='web_'+createHash('sha256').update(ticket).digest('hex')
  const ref=db.collection('device_blocked').doc(id)
  const active=await db.runTransaction(async tx=>{
   const snap=await tx.get(ref)
   if(snap.exists)return !snap.get('released')&&snap.get('expiredAt')>now
   if(until<=now)return false
   const expiredAt=Math.min(until,now+duration)
   tx.create(ref,{blockedAt:expiredAt-duration,expiredAt,released:false,purgeAt:new Date(expiredAt)})
   return true
  })
  return res.status(200).json({active,reference:id.slice(4,16).toUpperCase()})
 }catch{return res.status(503).end()}
}
