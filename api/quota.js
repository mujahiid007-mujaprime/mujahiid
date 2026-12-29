const base='https://firestore.googleapis.com/v1/projects/akses-canva-pro-terbatas/databases/(default)/documents'
const query={"structuredAggregationQuery":{"structuredQuery":{"from":[{"collectionId":"user_activations"}],"orderBy":[{"field":{"fieldPath":"joinedAt"},"direction":"DESCENDING"}]},"aggregations":[{"alias":"used","count":{}}]}}


// Share only aggregate availability across waiting visitors.
export default async function quota(req,res){
 res.setHeader('Cache-Control','no-store')
 if(req.method!=='GET')return res.status(405).end()
 try{
  const signal=AbortSignal.timeout(4300)
  const [config,count]=await Promise.all([
   fetch(base+'/admin_config/settings?mask.fieldPaths=maxUsers',{signal}),
   fetch(base+':runAggregationQuery',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(query)})
  ])
  if(config.status===429||count.status===429){
   res.setHeader('Retry-After','300')
   return res.status(429).json({error:'Batas baca sementara'})
  }
  if(!config.ok||!count.ok)throw Error()
  const max=Number((await config.json()).fields?.maxUsers?.integerValue)
  const used=Number((await count.json())[0]?.result?.aggregateFields?.used?.integerValue)
  if(![max,used].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error()
  res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=45')
  return res.status(200).json({max,remaining:Math.max(0,max-used)})
 }catch{
  return res.status(503).json({error:'Kuota tidak tersedia'})
 }
}
