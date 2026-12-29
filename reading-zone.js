import { createHash } from 'node:crypto';
import { brotliDecompressSync } from 'node:zlib';
import { InputFile, InlineKeyboard } from 'grammy';

const digest = '3cb02a54e9d30c7e3f4c147249a848134636b86394b0ca84c6dc094298e5fef2';
const target = '@ReadingCD';
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const group = ['Passage 1', 'Passage 2', 'Passage 3', 'Full Reading'];
export function decodePack(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('wrong package');
  let pos = 4 + bytes.readUInt32BE(0);
  const [rows, sizes] = JSON.parse(bytes.subarray(4,pos).toString());
  const parts = sizes.map(size => { const data=bytes.subarray(pos,pos+size); pos+=size; return data; });
  if(pos!==bytes.length || rows.length!==266)throw Error('Invalid pack');
  let last=-1, docs;
  function file(row) {
    if(last!==row.g) {
      docs=JSON.parse(brotliDecompressSync(parts[row.g],{maxOutputLength:64000000}).toString());
      last=row.g;
    }
    return new InputFile(Buffer.from(docs[row.idx]),row.name);
  }
  return {rows,file};
}
export function installReadingZone(bot,pool,admin,token) {
  let cache, busy=false, lastError='';
  const ready=pool.query('CREATE TABLE IF NOT EXISTS rz_library (batch text PRIMARY KEY, payload bytea NOT NULL, running boolean DEFAULT false, next_at timestamptz DEFAULT now())')
    .then(()=>pool.query('CREATE TABLE IF NOT EXISTS rz_deliveries (batch text, item int, message_id bigint, file_id text, PRIMARY KEY(batch,item))')).then(()=>true).catch(()=>{console.error('RZ schema unavailable');return false});
  async function pack(){
    if(cache)return cache;
    if(!await ready)return;
    const {rows:[row]}=await pool.query('SELECT payload FROM rz_library WHERE batch=$1',[digest]);
    if(row)cache=decodePack(row.payload);
    return cache;
  }
  async function menu(ctx,g=-1,page=0) {
    const data=await pack();
    if(!data)return ctx.reply('Reading Zone • Testlar hali yuklanmagan.');
    const kb=new InlineKeyboard();
    let caption='📖 READING ZONE · Reading mashqlari';
    if(g<0){
      group.forEach((name,i)=>kb.text(name+' · '+data.rows.filter(r=>r.part===name).length,'rz:g:'+i+':0').row());
    }else{
      const list=data.rows.filter(r=>r.part===group[g]);
      const pages=Math.ceil(list.length/8);
      caption+='\n'+group[g]+' · '+(page+1)+'/'+pages;
      list.slice(page*8,page*8+8).forEach(r=>kb.text(r.title.slice(r.part.length+2,62),'rz:t:'+r.id).row());
      if(page)kb.text('←','rz:g:'+g+':'+(page-1));
      kb.text('Bo‘limlar','rz:home');
      if(page+1<pages)kb.text('→','rz:g:'+g+':'+(page+1));
    }
    const opts={reply_markup:kb};
    if(ctx.callbackQuery)return ctx.editMessageText(caption,opts).catch(()=>ctx.reply(caption,opts));
    return ctx.reply(caption,opts);
  }
  bot.command('reading',ctx=>ctx.chat.type==='private'?menu(ctx):undefined);
  bot.callbackQuery(/^rz:(home|g:[0-3]:\d{1,2}|t:\d{1,4})$/,async ctx=>{
    await ctx.answerCallbackQuery();
    if(ctx.chat?.type!=='private')return;
    const [,kind,a,b]=ctx.callbackQuery.data.split(':');
    if(kind==='home')return menu(ctx);
    if(kind==='g')return menu(ctx,+a,+b);
    const data=await pack(), row=data?.rows.find(t=>t.id===+a);
    if(!row)return;
    const {rows:[sent]}=await pool.query('SELECT file_id FROM rz_deliveries WHERE batch=$1 AND item=$2',[digest,row.id]);
    return ctx.replyWithDocument(sent?.file_id||data.file(row),{caption:row.caption});
  });
  async function pause(why){
    lastError=why;
    await pool.query('UPDATE rz_library SET running=false WHERE batch=$1',[digest]);
    console.log('Reading Zone paused',why);
  }
  async function run(){
    if(busy||!await ready)return;
    busy=true;
    try{
      const data=await pack();
      if(!data)return;
      let chat;
      for(;;){
        const turn=await pool.query("UPDATE rz_library SET next_at=now()+interval '4 seconds' WHERE batch=$1 AND running AND next_at<=now() RETURNING batch",[digest]);
        if(!turn.rowCount)return;
        if(!chat){
          chat=await bot.api.getChat(target);
          if(chat.type!=='channel'||chat.username?.toLowerCase()!=='readingcd')return await pause('Kanal manzili mos emas');
          const me=await bot.api.getMe();
          if(me.username.toLowerCase()!=='kaiserr_app')return await pause('Bot nomi mos emas');
          const member=await bot.api.getChatMember(chat.id,me.id);
          if(!member.can_post_messages)return await pause('Botga Post Messages huquqi kerak');
        }
        const {rows}=await pool.query('SELECT item,message_id FROM rz_deliveries WHERE batch=$1',[digest]);
        if(rows.some(x=>!x.message_id))return await pause('Yetkazilishi noaniq post bor. /rzstatus');
        const sent=new Set(rows.map(r=>r.item));
        const row=data.rows.find(r=>!sent.has(r.id));
        if(!row)return await pause('Yakunlandi');
        const claim=await pool.query('INSERT INTO rz_deliveries(batch,item) SELECT batch,$2 FROM rz_library WHERE batch=$1 AND running ON CONFLICT DO NOTHING',[digest,row.id]);
        if(!claim.rowCount)return;
        let msg;
        try {
          msg=await bot.api.sendDocument(chat.id,data.file(row),{caption:row.caption,disable_notification:true});
        } catch(err){
          if(err.error_code===429||err.error_code===403||err.error_code===400){
            await pool.query('DELETE FROM rz_deliveries WHERE batch=$1 AND item=$2 AND message_id IS NULL',[digest,row.id]);
            if(err.error_code===429){
              await pool.query("UPDATE rz_library SET next_at=now()+($2 * interval '1 second') WHERE batch=$1",[digest,Number(err.parameters?.retry_after||60)+3]);
              return;
            }
          }
          return await pause('Telegram '+(err.error_code||'javobi noma’lum')+' · '+row.title);
        }
        await pool.query('UPDATE rz_deliveries SET message_id=$3,file_id=$4 WHERE batch=$1 AND item=$2',[digest,row.id,msg.message_id,msg.document.file_id]);
        await delay(4250);
      }
    }catch(e){console.error('RZ worker error',e.code||e.name)}finally{busy=false}
  }
  bot.on('message:document',async(ctx,next)=>{
    const doc=ctx.msg.document;
    if(!admin(ctx)||!doc.file_name?.toLowerCase().endsWith('.rz'))return next();
    if(!await ready)return ctx.reply('Baza tayyor emas.');
    if(doc.file_size>19000000)return ctx.reply('Paket hajmi mos emas.');
    const f=await ctx.api.getFile(doc.file_id);
    const response=await fetch('https://api.telegram.org/file/bot'+token+'/'+f.file_path,{signal:AbortSignal.timeout(30000)});
    if(!response.ok)return ctx.reply('Paket yuklanmadi.');
    const bytes=Buffer.from(await response.arrayBuffer());
    let data;
    try{data=decodePack(bytes)}catch{return ctx.reply('Fayl mos emas. Reading_Zone_266.rz ni yuboring.')}
    const saved=await pool.query('INSERT INTO rz_library(batch,payload,running) VALUES($1,$2,true) ON CONFLICT DO NOTHING',[digest,bytes]);
    cache=data;
    if(!saved.rowCount)return ctx.reply('Paket avval yuklangan. /rzstatus');
    void run();
    return ctx.reply('266 ta test /reading bo‘limiga qo‘shildi. @ReadingCD uchun navbat yaratildi. /rzstatus · /rzpause · /rzresume');
  });
  bot.command(['rzstatus','rzpause','rzresume'],async ctx=>{
    if(!admin(ctx)||!await ready)return;
    const data=await pack();
    if(!data)return ctx.reply('Reading_Zone_266.rz faylini yuboring.');
    const cmd=ctx.msg.text.split(/[@ ]/)[0];
    if(cmd!=='/rzstatus'){
      await pool.query('UPDATE rz_library SET running=$2 WHERE batch=$1',[digest,cmd==='/rzresume']);
      if(cmd==='/rzresume'){lastError='';void run()}
    }
    const {rows:[st]}=await pool.query('SELECT running,(SELECT count(message_id) FROM rz_deliveries WHERE batch=$1) AS n,(SELECT item FROM rz_deliveries WHERE batch=$1 AND message_id IS NULL LIMIT 1) AS pending FROM rz_library WHERE batch=$1',[digest]);
    const pending=data.rows.find(x=>x.id===st.pending);
    return ctx.reply('Bot: 266 · @ReadingCD: '+st.n+'/266\n'+(st.running?'Faol':lastError||'To‘xtagan')+(pending?'\nTekshirilmoqda: '+pending.title:''));
  });
  ready.then(async ok=>{if(ok&&await pack()){void run();}}).catch(()=>console.error('RZ boot pending'));
  setInterval(()=>{if(cache)void run()},30000).unref();
  return ()=>Boolean(cache);
}
