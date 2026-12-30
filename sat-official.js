import {sendResult} from './help.js';
import {randomUUID} from 'node:crypto';
const source='https://satsuite.collegeboard.org/media/pdf/';
export const OFFICIAL=Array.from({length:8},(_,i)=>{
 const number=i+4;
 return Object.freeze({id:'official-'+number,number,title:'College Board · Original Practice Test '+String(number).padStart(2,'0'),kind:'official-paper-practice',exam_date:null,verified_on:'2026-12-17',pdf:source+'sat-practice-test-'+number+'-digital.pdf',scoring:source+'scoring-sat-practice-test-'+number+'-digital.pdf',explanations:source+'sat-practice-test-'+number+'-answers-digital.pdf'});
});
export const BLUEBOOK='https://satsuite.collegeboard.org/practice/practice-tests/bluebook';
export const OFFICIAL_SOURCE='https://satsuite.collegeboard.org/practice/practice-tests/paper';
export const STAGES=[{name:'Reading & Writing · Module 1',minutes:39},{name:'Reading & Writing · Module 2',minutes:39},{name:'Tanaffus',minutes:10},{name:'Math · Module 1',minutes:43},{name:'Math · Module 2',minutes:43}];
function fail(status,message){let e=new Error(message);e.httpCode=status;throw e}
export function validSectionScore(x){return Number.isInteger(x)&&x>=200&&x<=800&&x%10===0}
export function nextStage(stage,now=Date.now()){let step=stage+1;return {step,deadline:step<STAGES.length?now+STAGES[step].minutes*60000:null}}
export async function upgradeOfficialSat(pool){await pool.query(`CREATE TABLE IF NOT EXISTS sat_official_attempts(
 id UUID PRIMARY KEY,telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),resource_id TEXT NOT NULL,step INTEGER NOT NULL DEFAULT 0,deadline TIMESTAMPTZ,
 rw INTEGER CHECK (rw BETWEEN 200 AND 800 AND rw%10=0),math INTEGER CHECK (math BETWEEN 200 AND 800 AND math%10=0),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),completed_at TIMESTAMPTZ
 );CREATE INDEX IF NOT EXISTS sat_official_user_idx ON sat_official_attempts(telegram_id,updated_at DESC)`)}
function view(row){
 let resource=OFFICIAL.find(x=>x.id===row.resource_id);
 if(!resource)fail(404,'Rasmiy mashq topilmadi');
 return {id:row.id,resource,step:row.step,deadline:row.deadline,stage:STAGES[row.step]||null,completed:!!row.completed_at,created_at:row.created_at,completed_at:row.completed_at,rw:row.rw,math:row.math,score:row.completed_at?row.rw+row.math:null,score_source:'self-reported'};
}
export function officialSatRoutes({app,pool,requireUser,getBot=()=>null}){
 app.get('/api/sat/official',requireUser,async(req,res)=>{
  const {rows}=await pool.query('SELECT id,resource_id FROM sat_official_attempts WHERE telegram_id=$1 AND completed_at IS NULL ORDER BY updated_at DESC',[req.tgUser.id]);
  res.json({resources:OFFICIAL.map(x=>({...x,resume:rows.find(r=>r.resource_id===x.id)?.id||null})),bluebook:BLUEBOOK,source:OFFICIAL_SOURCE,stages:STAGES});
 });
 app.get('/api/sat/official/history',requireUser,async(req,res)=>{
  const {rows}=await pool.query('SELECT * FROM sat_official_attempts WHERE telegram_id=$1 AND completed_at IS NOT NULL ORDER BY completed_at DESC LIMIT 100',[req.tgUser.id]);
  res.json(rows.map(row=>({...view(row),title:OFFICIAL.find(x=>x.id===row.resource_id).title,created_at:row.completed_at})));
 });
 app.post('/api/sat/official/start',requireUser,async(req,res)=>{
  const resource=OFFICIAL.find(x=>x.id===req.body?.resourceId);if(!resource)fail(404,'Rasmiy mashq topilmadi');
  const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE',[req.tgUser.id]);
  let {rows}=await c.query('SELECT * FROM sat_official_attempts WHERE telegram_id=$1 AND resource_id=$2 AND completed_at IS NULL ORDER BY updated_at DESC LIMIT 1',[req.tgUser.id,resource.id]);
  if(!rows.length)({rows}=await c.query('INSERT INTO sat_official_attempts(id,telegram_id,resource_id,deadline) VALUES($1,$2,$3,$4) RETURNING *',[randomUUID(),req.tgUser.id,resource.id,new Date(Date.now()+STAGES[0].minutes*60000)]));
  await c.query('COMMIT');res.json(view(rows[0]));}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 });
 async function handle(req,res,action){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.satAttemptId))fail(404,'Mashq topilmadi');
  const c=await pool.connect();try{await c.query('BEGIN');let {rows}=await c.query('SELECT * FROM sat_official_attempts WHERE id=$1 AND telegram_id=$2 FOR UPDATE',[req.params.satAttemptId,req.tgUser.id]);let row=rows[0];if(!row)fail(404,'Mashq topilmadi');
   if(action==='next'&&!row.completed_at&&row.step<STAGES.length){
    if(req.body?.step!==row.step)fail(409,'Bosqich o‘zgargan. Sahifani yangilang.');
    const n=nextStage(row.step);({rows}=await c.query('UPDATE sat_official_attempts SET step=$1,deadline=$2,updated_at=now() WHERE id=$3 RETURNING *',[n.step,n.deadline===null?null:new Date(n.deadline),row.id]));row=rows[0];
   }
   const scored=action==='score'&&!row.completed_at;
   if(scored){
    if(row.step!==STAGES.length)fail(409,'Avval mashqni yakunlang.');
    const rw=req.body?.rw,math=req.body?.math;if(!validSectionScore(rw)||!validSectionScore(math))fail(400,'Har bir ball 200–800 oralig‘ida, 10 ga karrali bo‘lishi kerak.');
    ({rows}=await c.query('UPDATE sat_official_attempts SET rw=$1,math=$2,completed_at=now(),updated_at=now() WHERE id=$3 RETURNING *',[rw,math,row.id]));row=rows[0];
   }
   await c.query('COMMIT');
   if(scored)sendResult(getBot(),req.tgUser.id,'paper',row.id,'SAT · '+row.resource_id+' · O‘zingiz kiritgan natija\n'+(row.rw+row.math)+'/1600 · R&W '+row.rw+' · Math '+row.math);
   res.json(view(row));
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
 }
 app.get('/api/sat/official/:satAttemptId',requireUser,(req,res)=>handle(req,res,'get'));
 app.post('/api/sat/official/:satAttemptId/next',requireUser,(req,res)=>handle(req,res,'next'));
 app.post('/api/sat/official/:satAttemptId/score',requireUser,(req,res)=>handle(req,res,'score'));
}
