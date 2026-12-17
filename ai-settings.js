import {createCipheriv,createDecipheriv,createHmac,randomBytes} from 'node:crypto';
const fail=(httpCode,message)=>Object.assign(new Error(message),{httpCode});
const encKey=()=>{
  const secret=process.env.SESSION_SECRET||'';
  if(secret.length<32)throw Error('Encryption unavailable');
  return createHmac('sha256',secret).update('kaiser-ai-free-cloudflare-v1').digest();
};
export const validConfig=c=>!!c&&typeof c.account==='string'&&/^[a-f0-9]{32}$/i.test(c.account)&&typeof c.token==='string'&&/^[A-Za-z0-9_-]{30,256}$/.test(c.token);
export function encryptConfig(c){
  if(!validConfig(c))throw Error('Invalid configuration');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encKey(),iv);
  const data=Buffer.concat([cipher.update(JSON.stringify(c),'utf8'),cipher.final()]);
  return ['v1',iv,cipher.getAuthTag(),data].map(v=>typeof v==='string'?v:v.toString('base64url')).join('.');
}
export function decryptConfig(envelope){
  const [version,iv,tag,data,...rest]=String(envelope).split('.');
  if(version!=='v1'||rest.length||!iv||!tag||!data)throw Error('Invalid envelope');
  const d=createDecipheriv('aes-256-gcm',encKey(),Buffer.from(iv,'base64url'));
  d.setAuthTag(Buffer.from(tag,'base64url'));
  const c=JSON.parse(Buffer.concat([d.update(Buffer.from(data,'base64url')),d.final()]).toString('utf8'));
  if(!validConfig(c))throw Error('Invalid configuration');
  return c;
}
export async function upgradeAiSettings(pool){
  await pool.query(`CREATE TABLE IF NOT EXISTS kaiser_ai_free_config (id INTEGER PRIMARY KEY CHECK(id=1), encrypted_config TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
}
async function stored(pool){
  return (await pool.query('SELECT encrypted_config,updated_at FROM kaiser_ai_free_config WHERE id=1')).rows[0];
}
export async function getAiKey(pool){
  const row=await stored(pool);
  if(!row)return null;
  try{return decryptConfig(row.encrypted_config);}catch{console.warn('KAISER free AI credential unavailable');return null;}
}
async function settingsStatus(pool){
  const row=await stored(pool);
  let configured=false;
  if(row){try{configured=!!decryptConfig(row.encrypted_config);}catch{}}
  return {configured,enabled:configured&&process.env.KAISER_AI_ENABLED!=='false',source:row?'admin':'none',stored:!!row,updated_at:row?.updated_at||null};
}
const url=c=>'https://api.cloudflare.com/client/v4/accounts/'+c.account;
const model='@cf/openai/gpt-oss-20b';
const visionModel='@cf/google/gemma-4-26b-a4b-it';
async function cfFetch(c,path,body,fetcher=fetch){
  if(!validConfig(c))throw fail(503,'Cloudflare ulanishi sozlanmagan.');
  const r=await fetcher(url(c)+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+c.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(65000)});
  if(!r.ok){
    console.warn('KAISER free AI provider status',r.status);
    if(r.status===429||r.status===402)throw fail(429,'Bepul AI kvotasi tugadi. Keyinroq qayta urinib ko‘ring. Pullik xizmatga o‘tilmaydi.');
    if(r.status===401||r.status===403)throw fail(503,'Cloudflare tokeni yoki unga berilgan ruxsatlar noto‘g‘ri.');
    throw fail(503,'Bepul AI xizmati hozir javob bermadi.');
  }
  return r.json();
}
// The payment guard is intentionally conservative: only an account with no paid, unknown,
// trial, externally managed or otherwise ambiguous active subscriptions may execute inference.
export function freeSubscriptions(data){
  if(data?.success!==true||!Array.isArray(data.result)||data.result_info?.total_pages>1||data.result_info?.total_count>data.result.length)return false;
  return data.result.every(s=>{
    if(!s||typeof s!=='object')return false;
    if(['cancelled','expired','failed'].includes(String(s.state).toLowerCase()))return true;
    const p=s.rate_plan;
    if(!p||p.externally_managed||p.is_contract||String(s.state).toLowerCase()==='trial'||typeof s.price!=='number'||s.price!==0)return false;
    if(Array.isArray(s.component_values)&&s.component_values.some(c=>typeof c.price!=='number'||c.price!==0))return false;
    const plan=String(p.id||'')+' '+String(p.public_name||'');
    return /\bfree\b|(?:^|[_-])free(?:$|[_-])|workers\s*free/i.test(plan)&&!/paid|unlimited|enterprise|business|professional|trial|pay.as.you.go/i.test(plan);
  });
}
export async function assertFreeConfig(c,fetcher=fetch){
  const data=await cfFetch(c,'/subscriptions',undefined,fetcher);
  if(!freeSubscriptions(data))throw fail(503,'Bepul tarif tasdiqlanmadi. Pullik xarajatning oldini olish uchun AI to‘xtatildi. Alohida Workers Free hisobidan foydalaning.');
}
export async function askFree(c,payload,fetcher=fetch){
  await assertFreeConfig(c,fetcher);
  const schema=payload.text?.format?.schema;
  const parts=payload.input[0].content;
  const images=parts.filter(p=>p.type==='input_image');
  const userText=parts.filter(p=>p.type==='input_text').map(p=>p.text).join('\n');
  const instructions=payload.instructions+(schema?'\nReturn a valid JSON object matching this schema, no markdown: '+JSON.stringify(schema):'');
  const body={model:images.length?visionModel:model,messages:[{role:'system',content:instructions},{role:'user',content:images.length?[{type:'text',text:userText},...images.map(p=>({type:'image_url',image_url:{url:p.image_url}}))]:userText}],max_tokens:Math.min(payload.max_output_tokens||1800,3000),temperature:0.2,...(schema?{response_format:{type:'json_object'}}:{})};
  const r=await cfFetch(c,'/ai/v1/chat/completions',body,fetcher);
  const choice=r.choices?.[0];
  if(choice?.finish_reason==='length')throw fail(502,'AI javobi to‘liq kelmadi. Qisqaroq matn bilan urinib ko‘ring.');
  const out=choice?.message?.content;
  if(typeof out!=='string'||!out.trim())throw fail(502,'Bepul AI javob qaytarmadi.');
  return out.trim();
}
export async function transcribeFree(c,audio,fetcher=fetch){
  await assertFreeConfig(c,fetcher);
  const r=await cfFetch(c,'/ai/run/@cf/openai/whisper-large-v3-turbo',{audio:audio.slice(audio.indexOf(',')+1),task:'transcribe',language:'en',vad_filter:true,condition_on_previous_text:false},fetcher);
  const data=r.result??r;
  const transcript=typeof data.text==='string'?data.text.trim().slice(0,12000):'';
  if(transcript.split(/\s+/).filter(Boolean).length<8)throw fail(400,'Yetarli nutq aniqlanmadi. Aniqroq va uzunroq javob yozing.');
  return transcript;
}
async function verify(c){
  try{
    const text=await askFree(c,{instructions:'Answer in one word.',input:[{content:[{type:'input_text',text:'Say OK.'}]}],max_output_tokens:128});
    if(!text)throw Error('Empty');
    return {ok:true,message:'Workers Free rejasi tekshirildi. Bepul AI sinovi muvaffaqiyatli.'};
  }catch(e){return {ok:false,message:e.httpCode?e.message:'Cloudflare aloqasi uzildi. Qayta tekshiring.'};}
}
export function aiSettingsRoutes({app,pool,requireUser,requireAdmin}){
  const busy=new Set();
  async function run(req,work){const uid=String(req.tgUser.id);if(busy.has(uid))throw fail(429,'Oldingi amal yakunlanishini kuting.');busy.add(uid);try{await work();}finally{busy.delete(uid);}}
  app.get('/api/admin/ai-settings',requireUser,requireAdmin,async(_req,res)=>res.set('Cache-Control','no-store').json(await settingsStatus(pool)));
  app.post('/api/admin/ai-settings',requireUser,requireAdmin,async(req,res)=>{
    await run(req,async()=>{
      const c={account:typeof req.body?.account==='string'?req.body.account.trim().toLowerCase():'',token:typeof req.body?.key==='string'?req.body.key.trim():''};
      if(!validConfig(c))throw fail(400,'Cloudflare Account ID va API tokenni to‘liq kiriting.');
      if(req.body?.freePlan!==true)throw fail(400,'Faqat Workers Free rejasi ishlatilishini tasdiqlang.');
      const check=await verify(c);
      if(!check.ok)throw fail(400,check.message);
      await pool.query('INSERT INTO kaiser_ai_free_config(id,encrypted_config) VALUES(1,$1) ON CONFLICT(id) DO UPDATE SET encrypted_config=EXCLUDED.encrypted_config,updated_at=now()',[encryptConfig(c)]);
      res.set('Cache-Control','no-store').json({...await settingsStatus(pool),check});
    });
  });
  app.post('/api/admin/ai-settings/check',requireUser,requireAdmin,async(req,res)=>{
    await run(req,async()=>{const c=await getAiKey(pool);if(!c)throw fail(400,'Avval bepul AI tokenini saqlang.');res.set('Cache-Control','no-store').json(await verify(c));});
  });
  app.delete('/api/admin/ai-settings',requireUser,requireAdmin,async(req,res)=>{
    await run(req,async()=>{await pool.query('DELETE FROM kaiser_ai_free_config WHERE id=1');res.set('Cache-Control','no-store').json(await settingsStatus(pool));});
  });
}
