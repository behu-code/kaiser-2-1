const day=86400000, zone=5*3600000;
export async function installActivity(pool){
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS app_opened_at timestamptz,
      ADD COLUMN IF NOT EXISTS inactivity_sent timestamptz,
      ADD COLUMN IF NOT EXISTS reminders_on boolean NOT NULL DEFAULT true;
    CREATE TABLE IF NOT EXISTS app_spans(
      id bigserial PRIMARY KEY,telegram_id bigint NOT NULL REFERENCES users(telegram_id) ON DELETE CASCADE,
      opened timestamptz NOT NULL,seen timestamptz NOT NULL,mode text NOT NULL,
      label text NOT NULL,closed boolean NOT NULL DEFAULT false);
    CREATE INDEX IF NOT EXISTS app_spans_recent ON app_spans(telegram_id,id DESC);
    CREATE INDEX IF NOT EXISTS app_spans_week ON app_spans(telegram_id,seen);
    CREATE INDEX IF NOT EXISTS inactive_users ON users(last_seen_at) WHERE reminders_on AND NOT is_blocked;
  `);
}

export async function record(pool,id,mode,label,opening){
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    const u=(await c.query('SELECT telegram_id FROM users WHERE telegram_id=$1 AND NOT is_blocked FOR UPDATE',[id])).rows[0];
    if(!u){await c.query('ROLLBACK');return false}
    const now=(await c.query('SELECT clock_timestamp() AS t')).rows[0].t;
    const last=(await c.query('SELECT * FROM app_spans WHERE telegram_id=$1 ORDER BY id DESC LIMIT 1',[id])).rows[0];
    const recent=last&&!last.closed&&now-last.seen<=75000;
    const changed=opening||!recent||last.mode!==mode||last.label!==label;
    if(recent)await c.query('UPDATE app_spans SET seen=$1,closed=$2 WHERE id=$3',[now,changed,last.id]);
    if(mode!=='hidden'&&changed){
      await c.query('INSERT INTO app_spans(telegram_id,opened,seen,mode,label) VALUES($1,$2,$2,$3,$4)',[id,now,mode,label]);
    }
    if(mode!=='hidden'||recent)await c.query('UPDATE users SET last_seen_at=$2, app_opened_at=CASE WHEN $3 THEN $2 ELSE app_opened_at END WHERE telegram_id=$1',[id,now,mode!=='hidden'&&(opening||!recent)]);
    await c.query('COMMIT');return true;
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}

export async function week(pool,id,offset,now=Date.now()){
  const monday=Math.floor((now+zone)/day)*day-zone-((new Date(now+zone).getUTCDay()+6)%7+offset*7)*day;
  const end=monday+7*day;
  const args=[id,new Date(monday),new Date(end)];
  const spans=(await pool.query('SELECT opened,seen,mode,label FROM app_spans WHERE telegram_id=$1 AND seen>=$2 AND opened<$3 ORDER BY opened',args)).rows;
  const tests=(await pool.query(`SELECT * FROM (
    SELECT t.title,a.started_at AS start,a.submitted_at AS finish,a.elapsed_seconds AS seconds,a.status AS kind
      FROM test_attempts a JOIN tests t ON a.test_id=t.id WHERE a.telegram_id=$1
    UNION ALL SELECT 'SAT · '||mock_id,created_at,CASE WHEN state->>'phase'='done' THEN updated_at END,NULL,'sat' FROM sat_attempts WHERE telegram_id=$1
    UNION ALL SELECT 'SAT · '||resource_id,created_at,completed_at,NULL,'paper' FROM sat_official_attempts WHERE telegram_id=$1
    UNION ALL SELECT 'IELTS · '||t.title,r.created_at,r.created_at,NULL,'ielts' FROM ielts_results r JOIN tests t ON t.id=r.test_id WHERE r.telegram_id=$1
  ) q WHERE start>=$2 AND start<$3 ORDER BY start`,args)).rows;
  const days=Array.from({length:7},(_,n)=>({date:new Date(monday+n*day),ms:0,testMs:0,spans:[],tests:[]}));
  for(const s of spans){
    for(let i=0;i<7;i++){
      const lo=monday+i*day,hi=lo+day;
      const a=Math.max(lo,+s.opened),b=Math.min(hi,+s.seen);
      if(a>b||a===hi||(a===b&&+s.opened<lo))continue;
      const d=days[i];d.ms+=b-a;if(s.mode!=='app')d.testMs+=b-a;
      d.spans.push({start:new Date(a),finish:new Date(b),mode:s.mode,label:s.label});
    }
  }
  for(const t of tests)days[Math.floor((+t.start-monday)/day)]?.tests.push(t);
  return days
}

export function activityRoutes({app,pool,auth,requireUser,requireAdmin}){
  app.post('/api/activity',async(req,res)=>{
    const user=auth(req);
    if(!user?.id)return res.sendStatus(401);
    const {mode,label,opening}=req.body||{};
    if(!['app','ms','ielts','sat','paper','hidden'].includes(mode))return res.sendStatus(400);
    const title=['app','hidden'].includes(mode)?'':String(label||'').slice(0,120).replaceAll('\0','');
    res.sendStatus(await record(pool,String(user.id),mode,title,opening===true)?204:403);
  });
  app.get('/api/me/activity',requireUser,async(req,res)=>{
    const offset=Number(req.query.week??0);
    if(!Number.isInteger(offset)||offset<0||offset>520)return res.sendStatus(400);
    const id=String(req.tgUser.id);
    const [days,profile]=await Promise.all([
      week(pool,id,offset),
      pool.query('SELECT app_opened_at FROM users WHERE telegram_id=$1',[id])
    ]);
    res.set('Cache-Control','private, no-store');
    res.json({days,opened:profile.rows[0]?.app_opened_at,now:new Date()});
  });
  app.get('/api/admin/activity/:id',requireUser,requireAdmin,async(req,res)=>{
    const n=Number(req.query.week||0);
    if(!Number.isInteger(n)||n<0||n>520)return res.sendStatus(400);
    res.json(await week(pool,req.params.id,n));
  });
}

export async function remind(pool,api,webUrl){
  for(let i=0;i<30;i++){
    const u=(await pool.query(`WITH due AS (
      SELECT telegram_id FROM users WHERE NOT is_blocked AND reminders_on
      AND last_seen_at < clock_timestamp()-interval '120 hours'
      AND (inactivity_sent IS NULL OR inactivity_sent<last_seen_at)
      ORDER BY last_seen_at,telegram_id LIMIT 1 FOR UPDATE SKIP LOCKED)
      UPDATE users u SET inactivity_sent=clock_timestamp() FROM due
      WHERE u.telegram_id=due.telegram_id RETURNING u.telegram_id,
      floor(extract(epoch FROM (clock_timestamp()-u.last_seen_at))/86400)::int AS days`)).rows[0];
    if(!u)break;
    const markup=webUrl?.startsWith('https://')?{reply_markup:{inline_keyboard:[[{text:'KAISER’ni ochish',web_app:{url:webUrl}}]]}}:{};
    try{
      await api.sendMessage(u.telegram_id,'Salom! Siz '+u.days+' kundan beri KAISER botida faol emassiz. Bugun bitta test bilan mashg‘ulotni davom ettirasizmi?\n\nEslatmalarni o‘chirish uchun /stop yozing.',markup);
    }catch(e){
      if(e.error_code===429){
        await pool.query('UPDATE users SET inactivity_sent=NULL WHERE telegram_id=$1',[u.telegram_id]);
        return Number(e.parameters?.retry_after)||60;
      }
      console.warn('Inactivity message unavailable',e.error_code||'network');
    }
    await new Promise(resolve=>setTimeout(resolve,150));
  }
}

export function registerActivity(bot,pool){
  bot.use(async(ctx,next)=>{
    if(ctx.chat?.type==='private'&&ctx.from?.id===ctx.chat.id&&(ctx.message||ctx.callbackQuery)){
      await pool.query('UPDATE users SET last_seen_at=clock_timestamp() WHERE telegram_id=$1',[ctx.from.id]).catch(()=>console.warn('Activity update unavailable'));
    }
    return next()
  });
  for(const [command,on] of [['stop',false],['remind',true]]){
    bot.command(command,async ctx=>{
      if(ctx.chat.type!=='private')return;
      await pool.query(`INSERT INTO users(telegram_id,first_name,username,reminders_on) VALUES($1,$2,$3,$4)
        ON CONFLICT(telegram_id) DO UPDATE SET reminders_on=$4,last_seen_at=clock_timestamp()`,[ctx.from.id,ctx.from.first_name||'',ctx.from.username||null,on]);
      return ctx.reply(on?'Faollik eslatmalari yoqildi.':'Faollik eslatmalari o‘chirildi. Qayta yoqish uchun /remind yozing.')
    })
  }
}

export function scheduleActivity(bot,pool,url){
  async function run(){
    let wait=300;
    try{
      const hour=new Date(Date.now()+zone).getUTCHours();
      if(hour>=9&&hour<21)wait=Math.max(wait,Number(await remind(pool,bot.api,url))||0);
    }catch{console.warn('Inactivity check unavailable')}
    setTimeout(run,wait*1000).unref();
  }
  console.log('Activity reminders ready');
  setTimeout(run,15000).unref()
}
