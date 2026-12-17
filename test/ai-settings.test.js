import test from 'node:test';
import assert from 'node:assert/strict';
import {encryptConfig,decryptConfig,freeSubscriptions,askFree,transcribeFree,aiSettingsRoutes} from '../ai-settings.js';
const c={account:'a'.repeat(32),token:'t'.repeat(40)};
process.env.SESSION_SECRET='test-only-not-production-secret-12345678';
const free={success:true,result:[]};
const freeRow={state:'Provisioned',price:0,rate_plan:{id:'workers_free',public_name:'Workers Free'}};
test('encryption randomized, authenticated, and never plaintext',()=>{
 const v=encryptConfig(c);assert.deepEqual(decryptConfig(v),c);assert.notEqual(v,encryptConfig(c));assert.ok(!v.includes(c.token));
 const parts=v.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);assert.throws(()=>decryptConfig(parts.join('.')));
});
test('only clearly free subscriptions pass',()=>{
 assert.equal(freeSubscriptions(free),true);
 assert.equal(freeSubscriptions({success:true,result:[freeRow]}),true);
 for(const result of [[{...freeRow,price:5}],[{...freeRow,rate_plan:{id:'workers_paid'}}],[{...freeRow,state:'Trial'}],[{}],[{...freeRow,rate_plan:{id:'unknown'}}]])assert.equal(freeSubscriptions({success:true,result}),false);
 assert.equal(freeSubscriptions({success:true,result:[],result_info:{total_pages:2}}),false);
});
test('paid plan cannot call model',async()=>{
 let n=0;await assert.rejects(askFree(c,{input:[]},async()=>{n++;return {ok:true,json:async()=>({success:true,result:[{...freeRow,price:5}]})};}),/Pullik/);assert.equal(n,1);
});
test('free chat passes verified account, fixed endpoint and text',async()=>{
 const calls=[];
 const answer=await askFree(c,{instructions:'Tutor',input:[{content:[{type:'input_text',text:'Hello'}]}],max_output_tokens:100},async(url,o)=>{calls.push([url,o]);return {ok:true,json:async()=>url.endsWith('/subscriptions')?free:{choices:[{message:{content:'OK'}}]}};});
 assert.equal(answer,'OK');assert.equal(calls.length,2);assert.match(calls[1][0],/api.cloudflare.com/);assert.equal(JSON.parse(calls[1][1].body).model,'@cf/openai/gpt-oss-20b');
});
test('audio transcription uses actual base64 and verified plan',async()=>{
 const text=await transcribeFree(c,'data:audio/wav;base64,AAAA',async(url,o)=>({ok:true,json:async()=>url.endsWith('/subscriptions')?free:(assert.equal(JSON.parse(o.body).audio,'AAAA'),{result:{text:'This is a long enough sample of spoken English today.'}})}));
 assert.match(text,/spoken English/);
});
test('admin routes protected and key never returned',async()=>{
 const a=()=>{},b=()=>{},routes={};const app={get:(p,...f)=>routes['GET '+p]=f,post:(p,...f)=>routes['POST '+p]=f,delete:(p,...f)=>routes['DELETE '+p]=f};
 const encrypted=encryptConfig(c);aiSettingsRoutes({app,pool:{query:async()=>({rows:[{encrypted_config:encrypted}]})},requireUser:a,requireAdmin:b});
 for(const f of Object.values(routes)){assert.equal(f[0],a);assert.equal(f[1],b);}
 let result;await routes['GET /api/admin/ai-settings'][2]({}, {set(){return this},json(x){result=x;}});
 assert.equal(result.configured,true);assert.ok(!JSON.stringify(result).includes(c.token));assert.ok(!JSON.stringify(result).includes(encrypted));
});
