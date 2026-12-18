import {InputFile} from 'grammy';
import {grade} from './exam.js';

const owner='https://t.me/mansurov1c09';
const privateChat=ctx=>ctx.chat?.type==='private' && ctx.from?.id===ctx.chat.id;
const options={protect_content:true,link_preview_options:{is_disabled:true}};
const one=async(pool,sql,args)=>(await pool.query(sql,args)).rows[0];

export async function installHelp(pool){
  await pool.query(`CREATE TABLE IF NOT EXISTS help_messages(
    id bigserial PRIMARY KEY, telegram_id bigint NOT NULL, outgoing boolean NOT NULL,
    body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), message_id bigint,
    UNIQUE(telegram_id,message_id));
    CREATE INDEX IF NOT EXISTS help_thread ON help_messages(telegram_id,id DESC);
    INSERT INTO help_messages(telegram_id,body,created_at,outgoing,message_id)
      SELECT telegram_id,message,opened_at,false,-1 FROM payment_support s
      WHERE NOT EXISTS(SELECT 1 FROM help_messages h WHERE h.telegram_id=s.telegram_id)
      ON CONFLICT DO NOTHING`);
}

export function helpRoutes({app,pool,requireUser,requireAdmin,getBot}){
  const path='/api/admin/help/:id';
  app.get(path,requireUser,requireAdmin,async(req,res)=>{
    const args=[req.params.id];
    const [ticket,user,history]=await Promise.all([
      one(pool,'SELECT * FROM payment_support WHERE telegram_id=$1',args),
      one(pool,'SELECT username,first_name FROM users WHERE telegram_id=$1',args),
      pool.query('SELECT outgoing,body,created_at FROM help_messages WHERE telegram_id=$1 ORDER BY id DESC LIMIT 80',args)
    ]);
    if(!ticket&&!user)return res.status(404).json({error:'Profil topilmadi.'});
    res.json({ticket,user,history:history.rows.reverse()});
  });
  app.post(path,requireUser,requireAdmin,async(req,res)=>{
    const id=req.params.id, text=typeof req.body?.text==='string'?req.body.text.trim():'';
    if(!text||text.length>3000)return res.status(400).json({error:'1–3000 belgi kiriting.'});
    if(!await one(pool,'SELECT telegram_id FROM users WHERE telegram_id=$1 UNION SELECT telegram_id FROM payment_support WHERE telegram_id=$1',[id]))
      return res.status(404).json({error:'Profil topilmadi.'});
    let message;
    try{
      message=await getBot().api.sendMessage(id,'💬 KAISER Help · Admin javobi\n\n'+text+
        '\n\nJavob uchun shu xabarga Reply qiling yoki /help va matn yozing.',{...options,reply_markup:{force_reply:true,input_field_placeholder:'Adminga javob yozing'}});
    }catch(e){
      return res.status(502).json({error:e.error_code===403?'Bot foydalanuvchiga yoza olmaydi. U botni ochib /start yuborishi kerak.':'Telegram yetkazishni tasdiqlamadi. Qayta yuborishdan oldin tekshiring.'})
    }
    try{
      await pool.query('INSERT INTO help_messages(telegram_id,outgoing,body,message_id) VALUES($1,true,$2,$3)',[id,text,message.message_id]);
    }catch{return res.json({sent:true,logged:false})}
    res.json({sent:true,logged:true})
  });
}

export async function receiveHelp(ctx,pool,adminId,webUrl,body){
  if(!privateChat(ctx))return;
  const text=body?.trim();
  if(!text||text.length>3000)return ctx.reply('1–3000 belgilik xabar yozing. Parol yoki tasdiqlash kodini yubormang.');
  const id=String(ctx.from.id);
  await pool.query(`INSERT INTO users(telegram_id,first_name,username) VALUES($1,$2,$3)
    ON CONFLICT(telegram_id) DO UPDATE SET username=excluded.username`,[id,ctx.from.first_name||'',ctx.from.username||null]);
  const ticket=await one(pool,`WITH msg AS (
    INSERT INTO help_messages(telegram_id,outgoing,body,message_id)
    VALUES($1,false,$2,$3) ON CONFLICT DO NOTHING RETURNING telegram_id,body)
    INSERT INTO payment_support(telegram_id,message,opened_at,closed)
    SELECT telegram_id,body,date_trunc('milliseconds',clock_timestamp()),false FROM msg
    ON CONFLICT(telegram_id) DO UPDATE SET message=excluded.message,opened_at=excluded.opened_at,closed=false
    RETURNING telegram_id`,[id,text,ctx.msg.message_id]);
  if(!ticket)return;
  if(adminId && id!==adminId){
    const keyboard=webUrl?.startsWith('https://')?{reply_markup:{inline_keyboard:[[
      {text:'Javob yozish',web_app:{url:new URL('/admin/?help='+id,webUrl).href}}
    ]]}}:{};
    try{await ctx.api.sendMessage(adminId,'📨 KAISER Help · '+(ctx.from.username?'@'+ctx.from.username+' · ':'')+id+'\n'+text,{...options,...keyboard})}
    catch{console.warn('Help alert unavailable')}
  }
  await ctx.reply('Murojaatingiz admin paneliga tushdi. Javob shu chatga keladi.');
}

export function registerHelp(bot,pool,adminId,webUrl,score){
  bot.command('help',async ctx=>{
    if(!privateChat(ctx))return;
    if(ctx.match?.trim())return receiveHelp(ctx,pool,adminId,webUrl,ctx.match);
    return ctx.reply('KAISER Help · @mansurov1c09\nShaxsiy murojaat uchun tugmani bosing. Bot orqali yozish uchun /help va savolingizni birga yuboring. Parol yoki kod yubormang.',
      {reply_markup:{inline_keyboard:[[{text:'@mansurov1c09 ga yozish',url:owner}]]}});
  });
  bot.on('message:text',async(ctx,next)=>{
    const parent=ctx.msg.reply_to_message;
    if(privateChat(ctx)&&!ctx.msg.text.startsWith('/')&&parent?.from?.id===ctx.me.id&&parent.text?.startsWith('💬 KAISER Help · Admin javobi'))
      return receiveHelp(ctx,pool,adminId,webUrl,ctx.msg.text);
    return next()
  });
  bot.callbackQuery(/^kr:(cert|wrong):(ms|sat|ielts):([a-f0-9-]{36})$/,async ctx=>{
    if(!privateChat(ctx))return ctx.answerCallbackQuery();
    await ctx.answerCallbackQuery().catch(()=>{});
    try{
      const [,action,kind,id]=ctx.match;
      const report=await readReport(pool,kind,id,String(ctx.from.id),score);
      if(!report)return ctx.reply('Natija topilmadi.');
      if(action==='cert'){
        if(!report.cert)return ctx.reply('Bu natija uchun sertifikat berilmaydi.');
        const name=[ctx.from.first_name,ctx.from.last_name].filter(Boolean).join(' ');
        return await ctx.replyWithDocument(new InputFile(Buffer.from(certificate(report,name)),'KAISER-Practice.html'),
          {caption:'KAISER · Mashq sertifikati. Brauzerda ochib PDF sifatida saqlash mumkin.'});
      }
      const text=report.wrong.join('\n\n')||'Xato javob yo‘q.';
      if(text.length<3800)return await ctx.reply(text,options);
      return await ctx.replyWithDocument(new InputFile(Buffer.from(text),'KAISER-tahlil.txt'),{protect_content:true});
    }catch{await ctx.reply('Natijani ochib bo‘lmadi. Ilovadagi Natijalar bo‘limini tekshiring.')}
  });
}

export async function readReport(pool,kind,id,uid,score){
  const args=[id,uid];
  if(kind==='ms'){
    const a=await one(pool,`SELECT a.*,t.answer_key,t.title,t.subject FROM test_attempts a JOIN tests t ON t.id=a.test_id WHERE a.id=$1 AND a.telegram_id=$2 AND a.status='completed'`,args);
    if(!a)return;
    const k=score(a.score,a.total);
    return {title:a.subject+' · '+a.title,when:a.submitted_at,cert:Number(k.score)>=46,
      summary:a.score+'/'+a.total+' · '+k.score+' ball · '+k.level,
      wrong:grade(a.answer_key,a.answers).wrong.map(w=>w.n+' · '+w.given+' → '+w.right)};
  }
  if(kind==='sat'){
    const a=await one(pool,"SELECT mock_id,updated_at,state->'result' AS result FROM sat_attempts WHERE id=$1 AND telegram_id=$2 AND state->>'phase'='done'",args);
    if(!a)return;
    const r=a.result;
    return {title:'SAT · '+a.mock_id,when:a.updated_at,cert:true,summary:r.score+'/1600 · R&W '+r.rw+' · Math '+r.math,
      wrong:r.modules.flatMap(m=>m.review.filter(q=>!q.ok).map(q=>m.name+' · '+q.number+'\n'+q.prompt+'\n'+(q.chosen??'—')+' → '+q.correct+'\n'+(q.explanation||'')))};
  }
  const a=await one(pool,'SELECT review FROM ielts_results WHERE id=$1 AND telegram_id=$2',args);
  if(a?.review)return {cert:false,wrong:a.review.filter(q=>!q.correct).map(q=>q.field+' · '+(q.given||'—')+' → '+q.right+'\n'+q.explanation)};
}

function certificate(r,name){
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KAISER Practice</title>
  <style>body{color:#122343;margin:4vw;text-align:center;border:6px double #ae8745;padding:8vw 3vw;font-family:Georgia;overflow-wrap:anywhere}header{letter-spacing:.32em;color:#775623;font:bold 18px Arial}h1{font-size:clamp(24px,5vw,54px);margin:1em}h2{font-size:clamp(18px,3vw,32px)}p{font:16px Arial}footer{margin-top:5em;color:#505966}@page{size:A4 landscape}</style>
  <header>KAISER</header><p>PRACTICE CERTIFICATE</p><h1>${esc(name)}</h1><p>${esc(r.title)}</p><h2>${esc(r.summary)}</h2>
  <footer>${new Date(r.when).toLocaleDateString('en-GB',{timeZone:'Asia/Tashkent'})} · Mashq natijasi. Rasmiy sertifikat emas.</footer></html>`;
}

export function sendResult(bot,uid,kind,id,text,cert=false){
  if(!bot)return;
  const row=[];
  if(cert)row.push({text:'Sertifikatni olish',callback_data:'kr:cert:'+kind+':'+id});
  if(kind!=='paper')row.push({text:'Xatolarni ko‘rish',callback_data:'kr:wrong:'+kind+':'+id});
  const keyboard=row.length?{reply_markup:{inline_keyboard:[row]}}:{};
  void bot.api.sendMessage(String(uid),'🏆 KAISER · Mashq natijasi\n'+text.slice(0,3600),{...options,...keyboard})
    .catch(e=>console.warn('Result notification unavailable',e.error_code||'network'));
}
