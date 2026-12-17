import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptApiKey,decryptApiKey,validApiKey,verifyAiKey,getAiKey,aiSettingsRoutes} from '../ai-settings.js';
const fake='sk-'+ 'x'.repeat(48);
process.env.SESSION_SECRET='test-only-secret-not-production-123456789';
test('encrypted keys round-trip with randomized cipher and reject tampering',()=>{
 const encrypted=encryptApiKey(fake);
 assert.equal(decryptApiKey(encrypted),fake);
 assert.notEqual(encrypted,encryptApiKey(fake));assert.ok(!encrypted.includes(fake));
 const fields=encrypted.split('.');fields[2]=(fields[2][0]==='A'?'B':'A')+fields[2].slice(1);
 assert.throws(()=>decryptApiKey(fields.join('.')));
 assert.equal(validApiKey('bad key'),false);
});
test('key lookup decrypts stored value and prioritizes environment',async()=>{
 const env=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY;
 try {
 const pool={query:async()=>({rows:[{encrypted_key:encryptApiKey(fake)}]})};
 assert.equal(await getAiKey(pool),fake);
 process.env.OPENAI_API_KEY='test-env';assert.equal(await getAiKey(pool),'test-env');
 }finally{if(env===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=env;}
});
test('provider test distinguishes invalid key and quota without exposing credentials',async()=>{
 for(const status of [200,401,429]){
  const result=await verifyAiKey(fake,'test-model',async(url,options)=>{
   assert.equal(options.headers.Authorization,'Bearer '+fake);
   assert.equal(JSON.parse(options.body).store,false);
   return {ok:status===200,status};
  });
  assert.equal(result.ok,status===200);assert.equal(Boolean(result.invalid),status===401);
  assert.ok(!JSON.stringify(result).includes(fake));
 }
});
test('admin status route demands both authorization middlewares and never returns encrypted or raw key',async()=>{
 const a=()=>{},b=()=>{},routes={};
 const app={get:(p,...f)=>routes['GET '+p]=f,post:(p,...f)=>routes['POST '+p]=f,delete:(p,...f)=>routes['DELETE '+p]=f};
 const encrypted=encryptApiKey(fake);
 aiSettingsRoutes({app,pool:{query:async()=>({rows:[{encrypted_key:encrypted,updated_at:'test'}]})},requireUser:a,requireAdmin:b,textModel:()=>''});
 for(const f of Object.values(routes)){assert.equal(f[0],a);assert.equal(f[1],b);}
 let result;
 await routes['GET /api/admin/ai-settings'][2]({}, {set(){return this},json(x){result=x;}});
 assert.equal(result.configured,true);assert.ok(!JSON.stringify(result).includes(encrypted));assert.ok(!JSON.stringify(result).includes(fake));
});
