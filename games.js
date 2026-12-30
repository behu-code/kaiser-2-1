import crypto from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{httpCode:status})};
const one=async (db,q,a=[])=>(await db.query(q,a)).rows[0];
const validId=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const arcadeCaps={runner:1000000,merge:1000000,memory:10000};
const pick=n=>crypto.randomInt(n);
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=pick(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const vocabulary=[
 ['abundant','mo‘l','kam','xavfli','noaniq'],['accurate','aniq','tez','qimmat','og‘ir'],['beneficial','foydali','zerikarli','zaif','noyob'],['challenge','qiyinchilik','g‘alaba','mukofot','tinchlik'],['conclude','xulosa qilmoq','boshlamoq','yo‘qotmoq','kutmoq'],['decline','kamaymoq','oshmoq','yordam bermoq','kashf qilmoq'],['efficient','samarali','sekin','murakkab','qimmat'],['essential','zarur','ixtiyoriy','zararli','g‘alati'],['expand','kengaytirmoq','toraytirmoq','yopmoq','unutmoq'],['fragile','mo‘rt','mustahkam','tezkor','keng'],['genuine','haqiqiy','soxta','eski','yopiq'],['hesitate','ikkilanmoq','tezlashmoq','sakramoq','o‘rgatmoq'],['improve','yaxshilamoq','yomonlashtirmoq','o‘chirmoq','almashtirmoq'],['maintain','saqlamoq','buzmoq','to‘xtamoq','tanlamoq'],['obtain','qo‘lga kiritmoq','yo‘qotmoq','sotmoq','tashlamoq'],['precise','aniq','uzoq','shovqinli','qisqa'],['reliable','ishonchli','xavfli','yangi','kichik'],['significant','muhim','tasodifiy','arzimas','oddiy'],['temporary','vaqtinchalik','doimiy','murakkab','qadimiy'],['unique','yagona','odatiy','ko‘p','noto‘g‘ri'],['valuable','qimmatli','befoyda','sovuq','uzoq'],['widespread','keng tarqalgan','yashirin','cheklangan','yo‘qolgan'],['adapt','moslashmoq','qarshilik qilmoq','ajratmoq','uxlamoq'],['evidence','dalil','shubha','orzu','rejа'],['require','talab qilmoq','rad etmoq','unutmoq','dam olmoq'],['remarkable','diqqatga sazovor','zerikarli','nam','yengil'],['restrict','cheklamoq','kengaytirmoq','taklif qilmoq','kuzatmoq'],['sufficient','yetarli','kam','ulkan','yomon'],['tolerate','chidamoq','shoshilmoq','sotmoq','ko‘chirmoq'],['vary','farq qilmoq','teng bo‘lmoq','yozmoq','to‘xtamoq'],['achieve','erishmoq','boshlamoq','qaytmoq','kechikmoq'],['perceive','idrok etmoq','yaratmoq','sotib olmoq','yo‘qotmoq']
];
function q(text,correct,choices){const options=shuffle([correct,...choices].map(String));return {text,options,answer:options.indexOf(String(correct))}}
export function makeQuiz(kind,count=10){
 if(kind==='word')return shuffle([...vocabulary]).slice(0,count).map(([w,a,...b])=>q(w,a,b));
 const seen=new Set(),out=[];
 while(out.length<count){
  const a=3+pick(27),b=2+pick(13),c=1+pick(9),type=pick(5);let text,answer;
  if(type===0){text=a+' × '+b+' = ?';answer=a*b}
  else if(type===1){text=(a*b)+' ÷ '+b+' = ?';answer=a}
  else if(type===2){text=a+' + '+b+' × '+c+' = ?';answer=a+b*c}
  else if(type===3){text=a+'² − '+b+'² = ?';answer=a*a-b*b}
  else{text=(a+b)+' − '+b+' + '+c+' = ?';answer=a+c}
  if(seen.has(text))continue;seen.add(text);const wrong=new Set();while(wrong.size<3){const v=answer+pick(21)-10;if(v!==answer)wrong.add(v)}out.push(q(text,answer,[...wrong]));
 }
 return out;
}
export function scoreQuiz(questions,answers){if(!Array.isArray(answers)||answers.length!==questions.length||!answers.every(x=>Number.isInteger(x)&&x>=-1&&x<=3))fail(400,'Javoblar noto‘g‘ri.');return questions.reduce((n,q,i)=>n+(q.answer===answers[i]?1:0),0)}
const publicQuiz=qs=>qs.map(({text,options})=>({text,options}));
async function tx(pool,fn){const c=await pool.connect();try{await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r}catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}}
export async function upgradeGames(pool){
 await pool.query(`
 CREATE TABLE IF NOT EXISTS arcade_duels(code text PRIMARY KEY, host bigint NOT NULL REFERENCES users(telegram_id), guest bigint REFERENCES users(telegram_id), questions jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
 CREATE TABLE IF NOT EXISTS arcade_rounds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), telegram_id bigint NOT NULL REFERENCES users(telegram_id), kind text NOT NULL, questions jsonb NOT NULL, duel_code text REFERENCES arcade_duels(code), started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, score integer, coins integer NOT NULL DEFAULT 0, answers jsonb);
 CREATE UNIQUE INDEX IF NOT EXISTS arcade_duel_player ON arcade_rounds(duel_code,telegram_id) WHERE duel_code IS NOT NULL;
 CREATE INDEX IF NOT EXISTS arcade_round_player ON arcade_rounds(telegram_id,started_at DESC);
 CREATE INDEX IF NOT EXISTS arcade_round_rank ON arcade_rounds(kind,finished_at DESC) WHERE finished_at IS NOT NULL;
 CREATE TABLE IF NOT EXISTS arcade_daily_coin(telegram_id bigint REFERENCES users(telegram_id),day date,PRIMARY KEY(telegram_id,day));
 CREATE TABLE IF NOT EXISTS arcade_personal(telegram_id bigint REFERENCES users(telegram_id),kind text, best integer NOT NULL, plays integer NOT NULL DEFAULT 1, updated_at timestamptz DEFAULT now(), PRIMARY KEY(telegram_id,kind));
 `);
}
export function gamesRoutes({app,pool,requireUser}){
 const id=req=>String(req.tgUser.id);
 async function quota(c,uid){
  await c.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE',[uid]);
  const q=await one(c,"SELECT count(*)::int AS n FROM arcade_rounds WHERE telegram_id=$1 AND started_at>now()-interval '1 day'",[uid]);if(q.n>=40)fail(429,'Bugungi o‘yinlar limiti: 40. Ertaga qayting.');
  const a=await one(c,"SELECT id FROM arcade_rounds WHERE telegram_id=$1 AND started_at>now()-interval '4 seconds'",[uid]);if(a)fail(429,'Bir necha soniya kuting.');
 }
 async function insertRound(c,uid,kind,qs,duel=null){
  const r=await one(c,'INSERT INTO arcade_rounds(telegram_id,kind,questions,duel_code) VALUES($1,$2,$3::jsonb,$4) RETURNING id,started_at',[uid,kind,JSON.stringify(qs),duel]);
  return {id:r.id,kind,code:duel,seconds:60,questions:publicQuiz(qs)};
 }
 app.get('/api/games/catalog',requireUser,async(req,res)=>{
  const uid=id(req);
  const [a,b,d,leaders]=await Promise.all([
   pool.query('SELECT kind,best,plays FROM arcade_personal WHERE telegram_id=$1',[uid]),
   pool.query("SELECT kind,max(score)::int best,count(*)::int plays FROM arcade_rounds WHERE telegram_id=$1 AND finished_at IS NOT NULL GROUP BY kind",[uid]),
   pool.query("SELECT code,created_at FROM arcade_duels WHERE (host=$1 OR guest=$1) AND created_at>now()-interval '1 day' ORDER BY created_at DESC LIMIT 6",[uid]),
   pool.query(`SELECT coalesce(nullif(u.first_name,''),'Student') name,max(r.score)::int score,r.kind FROM arcade_rounds r JOIN users u ON u.telegram_id=r.telegram_id WHERE r.finished_at>now()-interval '7 days' AND r.kind IN ('math','word') AND NOT u.is_blocked GROUP BY u.telegram_id,r.kind,u.first_name ORDER BY score DESC LIMIT 15`)
  ]);res.json({records:[...a.rows,...b.rows],duels:d.rows,leaders:leaders.rows});
 });
 app.post('/api/games/round',requireUser,async(req,res)=>{
  const kind=req.body?.kind,uid=id(req);if(!['math','word'].includes(kind))fail(400,'O‘yinni tanlang.');
  res.json(await tx(pool,async c=>{await quota(c,uid);return insertRound(c,uid,kind,makeQuiz(kind))}));
 });
 app.post('/api/games/duel/create',requireUser,async(req,res)=>{
  const uid=id(req);res.json(await tx(pool,async c=>{await quota(c,uid);
   const code=crypto.randomBytes(4).toString('hex').toUpperCase(),qs=makeQuiz('math');
   await c.query('INSERT INTO arcade_duels(code,host,questions) VALUES($1,$2,$3::jsonb)',[code,uid,JSON.stringify(qs)]);
   return insertRound(c,uid,'duel',qs,code);
  }));
 });
 app.post('/api/games/duel/join',requireUser,async(req,res)=>{
  const uid=id(req),code=String(req.body?.code??'').trim().toUpperCase();if(!/^[A-F0-9]{8}$/.test(code))fail(400,'8 belgili kodni kiriting.');
  res.json(await tx(pool,async c=>{await quota(c,uid);
   const d=await one(c,"SELECT * FROM arcade_duels WHERE code=$1 AND created_at>now()-interval '1 day' FOR UPDATE",[code]);if(!d)fail(404,'Xona topilmadi yoki muddati tugagan.');
   if(String(d.host)===uid||d.guest)fail(409,'Bu xona band yoki siz allaqachon qatnashgansiz.');
   await c.query('UPDATE arcade_duels SET guest=$1 WHERE code=$2',[uid,code]);return insertRound(c,uid,'duel',d.questions,code);
  }));
 });
 app.get('/api/games/duel/:code',requireUser,async(req,res)=>{
  const uid=id(req),code=req.params.code.toUpperCase();
  const d=await one(pool,'SELECT host,guest FROM arcade_duels WHERE code=$1 AND (host=$2 OR guest=$2)',[code,uid]);if(!d)fail(404,'Xona topilmadi.');
  const r=(await pool.query("SELECT telegram_id,score,finished_at,started_at FROM arcade_rounds WHERE duel_code=$1",[code])).rows;
  const me=r.find(v=>String(v.telegram_id)===uid),other=r.find(v=>String(v.telegram_id)!==uid);
  res.json({code,joined:!!d.guest,myScore:me?.score??null,otherScore:me?.finished_at&&other?.finished_at?other.score:null,otherFinished:!!other?.finished_at,expired:!!other&&!other.finished_at&&Date.now()-new Date(other.started_at).getTime()>90000});
 });
 app.post('/api/games/round/:roundId/finish',requireUser,async(req,res)=>{
  const uid=id(req),rid=req.params.roundId,answers=req.body?.answers;if(!validId(rid))fail(400,'O‘yin identifikatori noto‘g‘ri.');
  res.json(await tx(pool,async c=>{
   await c.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE',[uid]);
   const r=await one(c,'SELECT * FROM arcade_rounds WHERE id=$1 AND telegram_id=$2 FOR UPDATE',[rid,uid]);if(!r)fail(404,'O‘yin topilmadi.');
   const balance=async()=>Number((await one(c,'SELECT coins FROM users WHERE telegram_id=$1',[uid])).coins);
   if(r.finished_at)return {score:r.score,total:r.questions.length,coins:r.coins,balance:await balance(),code:r.duel_code};
   const elapsed=Date.now()-new Date(r.started_at).getTime();if(elapsed>90000)fail(410,'O‘yin vaqti tugagan.');
   if(elapsed<1500)fail(400,'O‘yinni yakunlash uchun vaqt yetarli emas.');
   const score=scoreQuiz(r.questions,answers);let coins=0;
   if(score>=8){
    const claim=await c.query("INSERT INTO arcade_daily_coin(telegram_id,day) VALUES($1,(now() AT TIME ZONE 'Asia/Tashkent')::date) ON CONFLICT DO NOTHING RETURNING day",[uid]);
    if(claim.rowCount){coins=1;await c.query('UPDATE users SET coins=coins+1 WHERE telegram_id=$1',[uid]);await c.query('INSERT INTO coin_ledger(telegram_id,amount,reason,reference_id) VALUES($1,1,$2,$3)',[uid,'KAISER Arcade kunlik mukofoti',rid])}
   }
   await c.query('UPDATE arcade_rounds SET score=$1,coins=$2,answers=$3::jsonb,finished_at=now() WHERE id=$4',[score,coins,JSON.stringify(answers),rid]);
   return {score,total:r.questions.length,coins,balance:await balance(),code:r.duel_code};
  }));
 });
 app.post('/api/games/arcade',requireUser,async(req,res)=>{
  const uid=id(req),{kind,score}=req.body||{},cap=arcadeCaps[kind];if(!Object.hasOwn(arcadeCaps,kind)||!Number.isInteger(score)||score<0||score>cap)fail(400,'Rekord noto‘g‘ri.');
  const row=await one(pool,"INSERT INTO arcade_personal(telegram_id,kind,best) VALUES($1,$2,$3) ON CONFLICT(telegram_id,kind) DO UPDATE SET best=greatest(arcade_personal.best,excluded.best),plays=arcade_personal.plays+1,updated_at=now() RETURNING best",[uid,kind,score]);res.json({best:row.best,coins:0});
 });
}
