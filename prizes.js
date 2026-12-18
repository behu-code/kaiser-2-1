import {createHash} from 'node:crypto';
const targetHash='09fae01354264ea88ba70254eb6d1c4cff01b6100ed7585e1beb18ce03cfb9f5';
const matches=name=>createHash('sha256').update(String(name||'').toLowerCase()).digest('hex')===targetHash;
async function bindInbox(pool,id){
  await pool.query('INSERT INTO prize_inbox(chat_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
  return String((await one(pool,'SELECT chat_id FROM prize_inbox'))?.chat_id)===String(id);
}
export async function resolveInbox(pool,api,admin){
  const saved=await one(pool,'SELECT chat_id FROM prize_inbox');
  if(saved)return String(saved.chat_id);
  const ids=new Set([admin]);
  // Match the configured handle locally and verify ownership with Telegram.
  const users=await pool.query("SELECT telegram_id,username FROM users WHERE username IS NOT NULL AND length(username)=12");
  for(const u of users.rows)if(matches(u.username))ids.add(String(u.telegram_id));
  for(const id of ids){
    if(!id)continue;
    try{
      const chat=await api.getChat(id);
      if(chat.type==='private' && String(chat.id)===id && [chat.username,...(chat.active_usernames||[])].some(matches)
        && await bindInbox(pool,id))return id;
    }catch{}
  }
  return null;
}
export async function linkInbox(ctx,pool){
  if(ctx.chat.type!=='private'||String(ctx.chat.id)!==String(ctx.from.id))return false;
  if(!matches(ctx.from.username))return false;
  return bindInbox(pool,ctx.from.id);
}
export async function installPrizes(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS prize_orders(
    id bigserial PRIMARY KEY, telegram_id bigint NOT NULL REFERENCES users(telegram_id),
    sku text NOT NULL, title text NOT NULL, stars integer NOT NULL CHECK(stars>0),
    price integer NOT NULL CHECK(price>0), state text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(), changed timestamptz NOT NULL DEFAULT now());
    ALTER TABLE prize_orders ADD COLUMN IF NOT EXISTS notified boolean;
    ALTER TABLE prize_orders ADD COLUMN IF NOT EXISTS manual boolean NOT NULL DEFAULT false;
    CREATE TABLE IF NOT EXISTS prize_inbox(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), chat_id bigint UNIQUE NOT NULL);
    CREATE UNIQUE INDEX IF NOT EXISTS prize_open ON prize_orders(telegram_id)
      WHERE state IN ('pending','sending','review');`);
}

export function catalog(gifts) {
  const items = gifts.filter(g=>g.remaining_count!==0 && g.personal_remaining_count!==0 &&
    g.star_count>0 && !g.is_premium && !g.is_from_blockchain)
    .map(g=>({sku:'g'+g.id,title:(g.sticker?.emoji||'🎁')+' Gift · '+g.id.slice(-5),stars:g.star_count}))
    .sort((a,b)=>a.stars-b.stars);
  for(const [months,stars] of [[3,1000],[6,1500],[12,2500]])
    items.push({sku:'p'+months,title:'💎 Premium · '+months+' oy',stars});
  return items.map(i=>({...i,price:5*i.stars}));
}
const one=async(c,q,p)=>(await c.query(q,p)).rows[0];
const fail=message=>{throw Object.assign(new Error(message),{prize:true})};
async function tx(db,fn){
  const c=await db.connect();
  try {await c.query('BEGIN');const r=await fn(c);await c.query('COMMIT');return r}
  catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
async function budget(c){
  const r=await one(c,`SELECT
    (SELECT coalesce(sum(stars),0) FROM star_payments WHERE status='paid' AND refunded_at IS NULL) AS sales,
    (SELECT coalesce(sum(stars),0) FROM prize_orders WHERE state IN ('sent','sending','review')) AS costs`);
  return Math.max(0,Math.floor(Number(r.sales)/2)-Number(r.costs));
}
export function prizeRoutes({app,pool,requireUser,requireAdmin,ADMIN_ID,getBot}){
  const route=fn=>async(req,res,next)=>{
    try{res.json(await fn(req,String(req.tgUser.id)))}
    catch(e){if(e.prize)return res.status(409).json({error:e.message});next(e)}
  };
  let cache,until=0;
  async function products(fresh=false){
    if(!fresh && cache && Date.now()<until)return cache;
    try{
      const {gifts}=await getBot().api.raw.getAvailableGifts();
      cache=catalog(gifts);until=Date.now()+60000;return cache
    }catch{return catalog([])}
  }
  app.get('/api/prizes',requireUser,route(async(req,id)=>{
    const admin=id===ADMIN_ID;
    const orders=(await pool.query(`SELECT *,state='sending' AND changed<now()-interval '5 minutes' AS stale
      FROM prize_orders WHERE telegram_id=$1 OR ($2 AND state IN ('pending','sending','review'))
      ORDER BY (state IN ('pending','sending','review')) DESC,id DESC LIMIT 100`,[id,admin])).rows;
    const available=await budget(pool);
    return {items:(await products()).map(i=>({...i,available:i.stars<=available})),orders,
      budget:admin?available:undefined};
  }));
  app.get('/api/admin/prizes',requireUser,requireAdmin,route(async()=>{
    const rows=(await pool.query(`SELECT o.*,u.username,u.first_name,u.display_name,
      o.state='sending' AND o.changed<now()-interval '5 minutes' AS stale
      FROM prize_orders o JOIN users u USING(telegram_id)
      WHERE o.state IN ('pending','review','sending') OR o.id IN
        (SELECT id FROM prize_orders ORDER BY id DESC LIMIT 50)
      ORDER BY (o.state IN ('pending','review','sending')) DESC,o.id DESC`)).rows;
    return {orders:rows,budget:await budget(pool)}
  }));
  async function notify(order,id,item){
    let notified=false;
    try{
      const api=getBot().api;
      const recipient=await resolveInbox(pool,api,ADMIN_ID);
      if(!recipient)throw Error('Inbox unavailable');
      const isOwner=recipient===ADMIN_ID;
      const url=process.env.WEBAPP_URL||process.env.RENDER_EXTERNAL_URL;
      const options=isOwner && url?.startsWith('https://')?{reply_markup:{inline_keyboard:[[
        {text:'Sovrin so‘rovlarini ochish',web_app:{url:new URL('/admin/?prizes=1',url).href}}
      ]]}}:{};
      await api.sendMessage(recipient,[
        '🎁 KAISER · Yangi so‘rov #'+order.id,
        isOwner?'Telegram ID '+id:'',item.title,
        item.price+' coin · '+item.stars+' ⭐',
        isOwner?'Avval /admin → Sovrinlar bo‘limida coinni band qiling. Sovrinni shaxsan yuboring.':'Coin yechilmadi. So‘rov admin panelida kutilmoqda.'
      ].filter(Boolean).join('\n'),options);
      notified=true
    }catch(e){console.warn('Prize notice failed',order.id,e.error_code||'unavailable')}
    await pool.query('UPDATE prize_orders SET notified=$2 WHERE id=$1',[order.id,notified])
  }
  app.post('/api/prizes',requireUser,route(async(req,id)=>{
    const item=(await products()).find(i=>i.sku===req.body?.sku && i.price===req.body.price);
    if(!item)fail('Sovrin o‘zgardi. Sahifani yangilang.');
    const order=await tx(pool,async c=>{
      const u=await one(c,'SELECT coins FROM users WHERE telegram_id=$1 FOR UPDATE',[id]);
      if(u.coins<item.price)fail('Coin yetmaydi.');
      const r=await one(c,`INSERT INTO prize_orders(telegram_id,sku,title,stars,price)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id`,[id,item.sku,item.title,item.stars,item.price]);
      if(!r)fail('Oldingi so‘rov hali yakunlanmagan.');
      return r
    });
    notify(order,id,item).catch(()=>console.warn('Prize notice status unavailable',order.id));
    return order
  }));
  async function finish(id,state,manual=false){
    return tx(pool,async c=>{
      const o=await one(c,`UPDATE prize_orders SET state=$2,changed=now() WHERE id=$1 AND
        ((state='sending' AND (manual OR NOT $3::boolean OR changed<now()-interval '5 minutes')) OR
         (state='review' AND $3)) RETURNING *`,[id,state,manual]);
      if(!o)fail('So‘rov holati o‘zgardi.');
      if(state==='returned'){
        await c.query('UPDATE users SET coins=coins+$2 WHERE telegram_id=$1',[o.telegram_id,o.price]);
        await c.query('INSERT INTO coin_ledger(telegram_id,amount,reason,reference_id) VALUES($1,$2,$3,$4)',
          [o.telegram_id,o.price,'Sovrin qaytarildi · '+o.title,id]);
      }
      return {state}
    })
  }
  app.post('/api/admin/prizes/:id',requireUser,requireAdmin,route(async req=>{
    const {id}=req.params,action=req.body?.action;
    if(!/^[1-9]\d{0,17}$/.test(id))fail('Raqam xato.');
    if(['returned','sent'].includes(action))return finish(id,action,true);
    if(action==='reject'){
      if(!await one(pool,"UPDATE prize_orders SET state='rejected',changed=now() WHERE id=$1 AND state='pending' RETURNING id",[id]))fail('So‘rov yopilgan.');
      return {state:'rejected'}
    }
    if(action!=='reserve')fail('Ilovani yangilang. Sovrinlar qo‘lda yuboriladi.');
    const o=await tx(pool,async c=>{
      await c.query('SELECT pg_advisory_xact_lock(81422731)');
      const order=await one(c,"SELECT * FROM prize_orders WHERE id=$1 AND state='pending' FOR UPDATE",[id]);
      if(!order)fail('So‘rov allaqachon ko‘rib chiqilgan.');
      if(await budget(c)<order.stars && req.body.personal!==true)
        fail('Budjet yetmaydi. Sahifani yangilang va shaxsiy xarajatni tasdiqlang.');
      if(!await one(c,'UPDATE users SET coins=coins-$2 WHERE telegram_id=$1 AND coins>=$2 AND NOT is_blocked RETURNING coins',[order.telegram_id,order.price]))
        fail('Balans yetmaydi yoki foydalanuvchi bloklangan.');
      await c.query("UPDATE prize_orders SET state='sending',manual=true,changed=now() WHERE id=$1",[id]);
      await c.query('INSERT INTO coin_ledger(telegram_id,amount,reason,reference_id) VALUES($1,$2,$3,$4)',
        [order.telegram_id,-order.price,'Sovrin uchun band · '+order.title,id]);
      return order
    });
    const api=getBot()?.api;
    try{
      const recipient=await resolveInbox(pool,api,ADMIN_ID);
      if(recipient===ADMIN_ID){
        const msg='🎁 #'+id+' · '+o.title+' · '+o.price+' coin band qilindi.\n'+
          'Oluvchi ID '+o.telegram_id+'\nProfilni tekshiring. Sovrinni o‘zingiz yuborgach, /admin → Sovrinlar → Yubordim tugmasini bosing.';
        await api.sendMessage(recipient,msg,{reply_markup:{inline_keyboard:[[
          {text:'Oluvchi profilini ochish',url:'tg://user?id='+o.telegram_id}
        ]]}});
      }
    }catch{console.warn('Prize profile link unavailable',id)}
    return {state:'sending',manual:true}
  }));
}
