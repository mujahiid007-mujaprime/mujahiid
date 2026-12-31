import {cert,getApps,initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'

const validId=id=>typeof id==='string' && /^[A-Za-z0-9]{20}$/.test(id)
function validDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||date<'0001-01-01')return false
  const day=Date.parse(date)
  return Number.isFinite(day)&&new Date(day).toISOString().slice(0,10)===date&&day<=Date.now()+7*3600000
}
function validLink(link){
  if(typeof link!=='string'||link.length>8192)return false
  try{
    const u=new URL(link)
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
      (u.hostname==='canva.com'||u.hostname.endsWith('.canva.com'))
  }catch{return false}
}

export default async function accessLinks(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const fail=(status,message)=>res.status(status).json({message})
  if(!['GET','POST'].includes(req.method))return fail(405,'Metode tidak tersedia.')
  const token=req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1]
  if(!token)return fail(401,'Masuk sebagai admin.')
  let stage="memeriksa akses admin"
  try{
    if(!getApps().length){
      const key=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
      if(key.project_id!=='akses-canva-full')throw Error()
      initializeApp({credential:cert(key),projectId:key.project_id})
    }
    const user=await getAuth().verifyIdToken(token).catch(()=>null)
    const db=getFirestore()
    if(!user?.email_verified||user.firebase?.sign_in_provider!=='google.com'||
      !(await db.collection('mujahiid_admins').doc(user.uid).get()).exists)
      return fail(403,'Masuk kembali dengan akun Google admin.')
    const links=db.collection('admin_access_links')
    if(req.method==='GET'){
      stage="memuat daftar link"
      const after=req.query?.after
      let query=links.orderBy('created','desc')
      if(after){
        if(!validId(after))return fail(400,'Halaman tidak valid.')
        const last=await links.doc(after).get()
        if(!last.exists)return fail(409,'Daftar berubah. Tekan Perbarui.')
        query=query.startAfter(last)
      }
      const {docs}=await query.limit(31).get()
      const items=docs.slice(0,30).map(d=>({id:d.id,...d.data()}))
      return res.json({items,next:docs.length>30?items.at(-1).id:null})
    }
    stage="menyimpan perubahan link"
    const {action,id,name,link,date}=req.body||{}
    if(!['add','edit','delete'].includes(action)||(action!=='add'&&!validId(id)))return fail(400,'Permintaan tidak valid.')
    if(action==='delete'){
      await links.doc(id).delete()
    }else{
      if(typeof name!=='string'||!name.trim()||name.length>120)return fail(400,'Isi nama link hingga 120 karakter.')
      if(!validLink(link))return fail(400,'Gunakan link HTTPS dari canva.com.')
      if(!validDate(date))return fail(400,'Pilih tanggal yang valid hingga hari ini (WIB).')
      const data={name:name.trim(),link,date}
      if(action==='add'){
        const ref=await links.add({...data,created:Date.now()})
        return res.json({ok:true,item:{id:ref.id,...data}})
      }
      else await links.doc(id).update(data)
    }
    return res.json({ok:true})
  }catch(error){
    const code=Number(error.code)||0
    console.error('access-links',stage,code)
    const reason={7:'Izin Firebase ditolak.',8:'Kuota Firebase habis atau terlalu banyak permintaan.',9:'Periksa indeks Firestore.',14:'Firebase sementara tidak tersedia.'}
    return fail(503,'Gagal '+stage+'. '+(reason[code]||'Periksa koneksi Firebase.')+' Tekan Perbarui.')
  }
}
