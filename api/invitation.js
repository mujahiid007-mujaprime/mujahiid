import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {pbkdf2,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(pbkdf2)
const attempts=new Map()
export default async function invitation(req,res){
 res.setHeader('Cache-Control','private, no-store')
 if(req.method!=='POST')return res.status(405).end()
 if(req.headers.origin!=='https://'+req.headers.host||req.headers['content-type']?.split(';')[0]!=='application/json')return res.status(403).end()
 const code=req.body?.code
 if(typeof code!=='string'||!/^MJ-[A-Z0-9]{8}$/.test(code))return res.status(400).end()
 const ip=req.headers['x-real-ip']||req.socket?.remoteAddress
 const now=Date.now()
 if(attempts.size>5000)for(const [key,v] of attempts)if(v.until<=now)attempts.delete(key)
 const window=attempts.get(ip)
 const bucket=window?.until>now?window:{n:0,until:now+60000}
 attempts.set(ip,bucket)
 if(++bucket.n>8)return res.status(429).end()
 try{
  if(!getApps().length){
   const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
   if(key.project_id!=='akses-canva-full')throw Error()
   initializeApp({credential:cert(key),projectId:key.project_id})
  }
  const special=(await getFirestore().doc('admin_config/settings').get()).get('specialAccess')
  if(!special)return res.status(409).end()
  const hash=await derive(code,special.salt,600000,32,'sha256')
  if(!timingSafeEqual(hash,Buffer.from(special.hash,'hex')))return res.status(401).end()
  const u=new URL(special.link)
  const token=u.searchParams.get('token')
  if(u.origin!=='https://www.canva.com'||u.username||u.password||u.pathname!=='/brand/join'||!token?.trim())throw Error()
  return res.status(200).json({link:'https://www.canva.com/brand/join?token='+encodeURIComponent(token)})
 }catch{return res.status(503).end()}
}
