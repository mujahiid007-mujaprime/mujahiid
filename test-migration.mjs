import {initializeApp} from 'firebase-admin/app'
import {getFirestore,FieldValue} from 'firebase-admin/firestore'
import assert from 'node:assert/strict'
import quota from './api/quota.js'
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8789'
const db=getFirestore(initializeApp({projectId:'demo-mujahiid'}))
const base='http://127.0.0.1:8789/v1/projects/demo-mujahiid/databases/(default)/documents/'
import {createHash} from 'node:crypto'
await db.doc('user_activations/open_'+createHash('sha256').update('a'.repeat(36)+'|https://www.canva.com/brand/join?token=test').digest('hex')).delete()
await db.doc('admin_config/settings').set({password:'ABC',maxUsers:1,inviteLink:'https://www.canva.com/brand/join?token=test'})
await db.doc('admin_config/quota_public').set({changedAt:FieldValue.serverTimestamp()})
for(const [path,method,status] of [['settings','GET',403],['quota_public','GET',200],['settings','PATCH',403],['quota_public','PATCH',403]]){
const r=await fetch(base+'admin_config/'+path,{method,body:method==='PATCH'?'{"fields":{}}':undefined})
console.log(path,method,r.status);assert.equal(r.status,status)}
async function call(action,code='ABC',id='a'.repeat(36)){
return quota({method:action?'POST':'GET',body:{action,code,id},headers:{host:'test',origin:'https://test','content-type':'application/json'}},{setHeader(){},status(n){this.n=n;return this},json(v){console.log(this.n,v.state??v.remaining??v.error);return v}})}
const publicInfo=await call()
assert.equal(publicInfo.remaining,1)
assert(!/password"|inviteLink|ABC/.test(JSON.stringify(publicInfo)))
assert.equal((await call('check','ZZZ')).state,'wrong')
assert.equal((await call('check')).state,'ok')
assert.deepEqual((await Promise.all([call('claim'),call('claim')])).map(x=>x.state).sort(),['claimed','repeat'])
assert.equal((await call()).remaining,0)
assert.equal((await call('claim','ABC','b'.repeat(36))).state,'full')
await db.terminate()
