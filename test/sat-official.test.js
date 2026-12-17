import test from 'node:test';
import assert from 'node:assert/strict';
import {OFFICIAL,STAGES,nextStage,validSectionScore,officialSatRoutes} from '../sat-official.js';
test('Official catalog links and honest provenance',()=>{
 assert.equal(OFFICIAL.length,8);assert.equal(new Set(OFFICIAL.map(x=>x.id)).size,8);
 for (const x of OFFICIAL){assert.equal(x.exam_date,null);assert.equal(x.kind,'official-paper-practice');for(let key of ['pdf','scoring','explanations'])assert.equal(new URL(x[key]).host,'satsuite.collegeboard.org')}
 assert.equal(STAGES.reduce((sum,s)=>sum+s.minutes,0),174);assert.equal(nextStage(1,0).deadline,600000);assert.equal(nextStage(4,0).deadline,null);
 for(let v of [200,400,800])assert(validSectionScore(v));for(let v of [199,801,333,'400',null])assert(!validSectionScore(v));
});
test('Official timed practice persists, isolates users and records only manual score',async()=>{
 const rows=new Map(),routes=new Map(),app={};
 for (const v of ['get','post'])app[v]=(path,auth,fn)=>routes.set(v+' '+path,fn);
 const c={release(){},async query(sql,args){
  if(/^(BEGIN|COMMIT|ROLLBACK|SELECT telegram_id)/.test(sql))return {rows:[]};
  if(sql.startsWith('INSERT')){let [id,telegram_id,resource_id,deadline]=args;let row={id,telegram_id,resource_id,deadline,step:0,completed_at:null,rw:null,math:null,created_at:new Date()};rows.set(id,row);return {rows:[row]}}
  if(sql.startsWith('SELECT * FROM sat_official_attempts WHERE id'))return {rows:[...rows.values()].filter(x=>x.id===args[0]&&x.telegram_id===args[1])};
  if(sql.includes('resource_id=$2'))return {rows:[...rows.values()].filter(x=>x.telegram_id===args[0]&&x.resource_id===args[1]&&!x.completed_at)};
  if(sql.startsWith('SELECT id,resource_id'))return {rows:[...rows.values()].filter(x=>x.telegram_id===args[0]&&!x.completed_at)};
  if(sql.startsWith('SELECT *')&&sql.includes('completed_at IS NOT NULL'))return {rows:[...rows.values()].filter(x=>x.telegram_id===args[0]&&x.completed_at)};
  if(sql.startsWith('UPDATE')&&sql.includes('SET step')){let row=rows.get(args[2]);row.step=args[0];row.deadline=args[1];return {rows:[row]}}
  if(sql.startsWith('UPDATE')&&sql.includes('SET rw')){let row=rows.get(args[2]);row.rw=args[0];row.math=args[1];row.completed_at=new Date();return {rows:[row]}}
  throw Error(sql);
 }};
 officialSatRoutes({app,pool:{connect:async()=>c,query:c.query},requireUser:()=>{}});
 async function call(key,body={},id='',user=1){let out;await routes.get(key)({body,params:{id},tgUser:{id:user}},{json(v){out=v}});return out}
 const catalog=await call('get /api/sat/official');assert.equal(catalog.resources.length,8);
 let s=await call('post /api/sat/official/start',{resourceId:'official-4'});assert.equal(s.step,0);let id=s.id;
 assert.equal((await call('post /api/sat/official/start',{resourceId:'official-4'})).id,id);
 await assert.rejects(call('get /api/sat/official/:id',{},id,2),/topilmadi/);
 await assert.rejects(call('post /api/sat/official/:id/score',{rw:600,math:700},id),/yakunlang/);
 for(let step=0;step<5;step++)s=await call('post /api/sat/official/:id/next',{step},id);
 assert.equal(s.stage,null);
 await assert.rejects(call('post /api/sat/official/:id/score',{rw:333,math:700},id),/karrali/);
 s=await call('post /api/sat/official/:id/score',{rw:610,math:730},id);
 assert.equal(s.score,1340);assert.equal(s.score_source,'self-reported');assert(s.completed);
 let history=await call('get /api/sat/official/history');assert.equal(history.length,1);assert.equal(history[0].score,1340);
 assert.equal((await call('get /api/sat/official/history',{},'',2)).length,0);
});
