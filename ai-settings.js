import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';
const fail=(httpCode,message)=>Object.assign(new Error(message),{httpCode});
const encryptionKey=()=> {
  const secret=process.env.SESSION_SECRET||'';
  if(secret.length<32)throw Error('Missing encryption secret');
  return createHmac('sha256',secret).update('kaiser-ai-key-encryption-v1').digest();
};
export const validApiKey=key=>typeof key==='string'&&/^sk-[A-Za-z0-9_-]{20,500}$/.test(key);
export function encryptApiKey(key){
  if(!validApiKey(key))throw Error('Invalid API key format');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv);
  const data=Buffer.concat([cipher.update(key,'utf8'),cipher.final()]);
  return ['v1',iv,cipher.getAuthTag(),data].map(v=>typeof v==='string'?v:v.toString('base64url')).join('.');
}
export function decryptApiKey(envelope){
  const [version,iv,tag,data,...rest]=String(envelope).split('.');
  if(version!=='v1'||rest.length||!iv||!tag||!data)throw Error('Invalid key envelope');
  const decipher=createDecipheriv('aes-256-gcm',encryptionKey(),Buffer.from(iv,'base64url'));
  decipher.setAuthTag(Buffer.from(tag,'base64url'));
  const key=Buffer.concat([decipher.update(Buffer.from(data,'base64url')),decipher.final()]).toString('utf8');
  if(!validApiKey(key))throw Error('Invalid decrypted key');
  return key;
}
export async function upgradeAiSettings(pool){
  await pool.query(`CREATE TABLE IF NOT EXISTS kaiser_ai_config (id INTEGER PRIMARY KEY CHECK(id=1), encrypted_key TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
}
async function stored(pool){
  return (await pool.query('SELECT encrypted_key,updated_at FROM kaiser_ai_config WHERE id=1')).rows[0];
}
export async function getAiKey(pool){
  const env=process.env.OPENAI_API_KEY?.trim();
  if(env)return env;
  const row=await stored(pool);
  if(!row)return '';
  try{return decryptApiKey(row.encrypted_key);}catch{console.warn('KAISER AI stored credential unavailable');return '';}
}
async function settingsStatus(pool){
  const row=await stored(pool),env=Boolean(process.env.OPENAI_API_KEY?.trim());
  let configured=env;
  if(!env&&row){try{configured=Boolean(decryptApiKey(row.encrypted_key));}catch{}}
  return {configured,enabled:configured&&process.env.KAISER_AI_ENABLED!=='false',source:env?'environment':row?'admin':'none',stored:!!row,updated_at:row?.updated_at||null};
}
export async function verifyAiKey(key,model,fetcher=fetch){
  try{
    const response=await fetcher('https://api.openai.com/v1/responses',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,input:'Reply with OK.',max_output_tokens:128,reasoning:{effort:'low'},store:false}),
      signal:AbortSignal.timeout(20000)
    });
    if(response.ok)return {ok:true,message:'OpenAI ulanishi muvaffaqiyatli tekshirildi.'};
    if(response.status===401)return {ok:false,invalid:true,message:'API kaliti noto‘g‘ri yoki bekor qilingan.'};
    if(response.status===429)return {ok:false,message:'OpenAI billing, balans yoki so‘rov limitini tekshiring.'};
    if(response.status===403||response.status===404)return {ok:false,message:'OpenAI loyihasida tanlangan modelga ruxsat yo‘q. API ruxsatlarini tekshiring.'};
    return {ok:false,message:'OpenAI sinov so‘rovini qabul qilmadi. API sozlamalarini tekshiring.'};
  }catch{return {ok:false,message:'OpenAI bilan sinov aloqasi yakunlanmadi. Keyinroq qayta tekshiring.'};}
}
export function aiSettingsRoutes({app,pool,requireUser,requireAdmin,textModel}){
  // These routes have explicit authorization in addition to the existing admin router.
  const busy=new Set();
  const run=async(req,res,work)=>{
    const uid=String(req.tgUser.id);
    if(busy.has(uid))throw fail(429,'Oldingi amal yakunlanishini kuting.');
    busy.add(uid);try{await work();}finally{busy.delete(uid);}
  };
  app.get('/api/admin/ai-settings',requireUser,requireAdmin,async(_req,res)=>{
    res.set('Cache-Control','no-store').json(await settingsStatus(pool));
  });
  app.post('/api/admin/ai-settings',requireUser,requireAdmin,async(req,res)=>{
    await run(req,res,async()=>{
      if(process.env.OPENAI_API_KEY?.trim())throw fail(409,'Render muhitidagi API kaliti faol. Panel orqali uni almashtirib bo‘lmaydi.');
      const key=typeof req.body?.key==='string'?req.body.key.trim():'';
      if(!validApiKey(key))throw fail(400,'OpenAI API kalitini to‘liq kiriting (sk- bilan boshlanadi).');
      const check=await verifyAiKey(key,textModel());
      if(check.invalid)throw fail(400,check.message);
      await pool.query('INSERT INTO kaiser_ai_config(id,encrypted_key) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET encrypted_key=EXCLUDED.encrypted_key,updated_at=now()',[encryptApiKey(key)]);
      res.set('Cache-Control','no-store').json({...await settingsStatus(pool),check});
    });
  });
  app.post('/api/admin/ai-settings/check',requireUser,requireAdmin,async(req,res)=>{
    await run(req,res,async()=>{
      const key=await getAiKey(pool);
      if(!key)throw fail(400,'Avval API kalitini saqlang.');
      res.set('Cache-Control','no-store').json(await verifyAiKey(key,textModel()));
    });
  });
  app.delete('/api/admin/ai-settings',requireUser,requireAdmin,async(req,res)=>{
    await run(req,res,async()=>{
      await pool.query('DELETE FROM kaiser_ai_config WHERE id=1');
      res.set('Cache-Control','no-store').json(await settingsStatus(pool));
    });
  });
}
