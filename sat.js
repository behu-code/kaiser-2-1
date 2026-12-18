import {sendResult} from './help.js';
import {randomUUID} from 'node:crypto';
import {MOCKS,bank,correct,route,scale} from './sat-bank.js';
const minutes=[32,32,35,35];
const names=['Reading & Writing · Module 1','Reading & Writing · Module 2','Math · Module 1','Math · Module 2'];
export async function upgradeSat(pool){
 await pool.query("CREATE TABLE IF NOT EXISTS sat_attempts(id UUID PRIMARY KEY, telegram_id BIGINT NOT NULL REFERENCES users(telegram_id), mock_id TEXT NOT NULL, state JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()); CREATE INDEX IF NOT EXISTS sat_user_idx ON sat_attempts(telegram_id,updated_at DESC)");
}
function moduleKey(s){return ['rw1','rw'+s.rwRoute,'m1','m'+s.mathRoute][s.step]}
function questions(s){return s.bank[moduleKey(s)]}
function view(row){const s=row.state,base={id:row.id,mockId:row.mock_id,title:MOCKS.find(x=>x.id===row.mock_id)?.title||row.mock_id,step:s.step,phase:s.phase,created_at:row.created_at,updated_at:row.updated_at};if(s.phase==='done')return {...base,result:s.result};if(s.phase==='break')return {...base,deadline:s.deadline};return {...base,name:names[s.step],deadline:s.deadline,answers:s.answers,questions:questions(s).map(({prompt,options,topic})=>({prompt,options,topic}))}}
function clean(qs,input){const out={};for(let i=0;i<qs.length;i++){let v=input?.[i];if(typeof v==='string'&&v.length<=300&&(qs[i].options?qs[i].options.includes(v):true))out[i]=v}return out}
function advance(s){const qs=questions(s);let review=qs.map((q,i)=>({number:i+1,prompt:q.prompt,topic:q.topic,chosen:s.answers[i]??null,correct:q.answer,ok:correct(q,s.answers[i]),explanation:q.explanation}));let count=review.filter(x=>x.ok).length;s.completed.push({name:names[s.step],count,total:qs.length,review});if(s.step===0)s.rwRoute=route(count,27);if(s.step===2)s.mathRoute=route(count,22);
 if(s.step===3){let [a,b,c,d]=s.completed;let rw=scale(a.count,b.count,27,s.rwRoute),math=scale(c.count,d.count,22,s.mathRoute);s.phase='done';s.result={rw,math,score:rw+math,correct:a.count+b.count+c.count+d.count,total:98,rwRoute:s.rwRoute,mathRoute:s.mathRoute,modules:s.completed};delete s.bank;delete s.answers;return}
 s.step++;s.answers={};if(s.step===2){s.phase='break';s.deadline=Date.now()+600000;}else{s.deadline=Date.now()+minutes[s.step]*60000}
}
function err(status,message){const e=new Error(message);e.httpCode=status;throw e}
export function satRoutes({app,pool,requireUser,getBot=()=>null}){
 app.get('/api/sat/mocks',requireUser,async(req,res)=>{let {rows}=await pool.query("SELECT id,mock_id,state->>'phase' phase FROM sat_attempts WHERE telegram_id=$1 AND state->>'phase'<>'done' ORDER BY updated_at DESC",[req.tgUser.id]);res.json(MOCKS.map(m=>({...m,resume:rows.find(x=>x.mock_id===m.id)?.id||null})))});
 app.get('/api/sat/history',requireUser,async(req,res)=>{let {rows}=await pool.query("SELECT id,mock_id,created_at,updated_at,state->'result' result FROM sat_attempts WHERE telegram_id=$1 AND state->>'phase'='done' ORDER BY updated_at DESC LIMIT 100",[req.tgUser.id]);res.json(rows.map(x=>({id:x.id,title:MOCKS.find(m=>m.id===x.mock_id)?.title||x.mock_id,created_at:x.updated_at,score:x.result.score,rw:x.result.rw,math:x.result.math,correct:x.result.correct,total:98})))});
 app.post('/api/sat/start',requireUser,async(req,res)=>{const id=req.body?.mockId;if(!MOCKS.some(x=>x.id===id))err(404,'Mock topilmadi');const c=await pool.connect();try{await c.query('BEGIN');await c.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE',[req.tgUser.id]);let {rows}=await c.query("SELECT * FROM sat_attempts WHERE telegram_id=$1 AND mock_id=$2 AND state->>'phase'<>'done' ORDER BY updated_at DESC LIMIT 1",[req.tgUser.id,id]);if(!rows.length){let s={bank:bank(id),step:0,phase:'active',deadline:Date.now()+minutes[0]*60000,answers:{},completed:[]};({rows}=await c.query('INSERT INTO sat_attempts(id,telegram_id,mock_id,state) VALUES($1,$2,$3,$4) RETURNING *',[randomUUID(),req.tgUser.id,id,JSON.stringify(s)]))}await c.query('COMMIT');res.json(view(rows[0]))}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}});
 async function change(req,res,action){if(!/^[0-9a-f-]{36}$/i.test(req.params.id))err(404,'Test topilmadi');const c=await pool.connect();try{await c.query('BEGIN');let {rows}=await c.query('SELECT * FROM sat_attempts WHERE id=$1 AND telegram_id=$2 FOR UPDATE',[req.params.id,req.tgUser.id]);const row=rows[0];if(!row)err(404,'Test topilmadi');const s=row.state;let changed=false;
 if(action==='get'&&s.phase==='active'&&Date.now()>=s.deadline){advance(s);changed=true}
 if(action==='continue'&&s.phase==='break'){s.phase='active';s.deadline=Date.now()+minutes[2]*60000;changed=true}
 if((action==='draft'||action==='submit')&&s.phase==='active'){
   if(req.body?.step!==s.step)err(409,'Modul o‘zgargan. Yangilang.');
   if(Date.now()<s.deadline){s.answers=clean(questions(s),req.body?.answers);changed=true}
   if(action==='submit'||Date.now()>=s.deadline){advance(s);changed=true}
 }
 if(changed){({rows}=await c.query('UPDATE sat_attempts SET state=$1,updated_at=now() WHERE id=$2 RETURNING *',[JSON.stringify(s),row.id]));}await c.query('COMMIT');
 if(changed&&s.phase==='done'){
   const r=s.result;
   sendResult(getBot(),req.tgUser.id,'sat',row.id,'SAT · '+row.mock_id+'\n'+r.score+'/1600 · R&W '+r.rw+' · Math '+r.math+'\nTo‘g‘ri '+r.correct+'/98',true);
 }
 res.json(view(rows[0]))}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
 app.get('/api/sat/attempt/:id',requireUser,(req,res)=>change(req,res,'get'));
 app.put('/api/sat/attempt/:id',requireUser,(req,res)=>change(req,res,'draft'));
 app.post('/api/sat/attempt/:id/submit',requireUser,(req,res)=>change(req,res,'submit'));
 app.post('/api/sat/attempt/:id/continue',requireUser,(req,res)=>change(req,res,'continue'));
}
