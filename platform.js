import {sendResult} from './help.js';
import {liveStars,saleTotals} from './balance.js';
import crypto from 'node:crypto';
import { parseKey, validKey } from './exam.js';
import { BUILTIN_IELTS_EXPLANATIONS } from './ielts-explanations.js';

export async function upgrade(pool) {
  await pool.query(`
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_section text;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_kind text;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_html text;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_key jsonb;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_audio bytea;
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_audio_mime text;
 CREATE TABLE IF NOT EXISTS ielts_results(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),telegram_id bigint NOT NULL REFERENCES users(telegram_id),test_id bigint NOT NULL REFERENCES tests(id),score integer NOT NULL,total integer NOT NULL,band numeric(2,1),created_at timestamptz NOT NULL DEFAULT now());
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS ielts_explanations jsonb;
 ALTER TABLE ielts_results ADD COLUMN IF NOT EXISTS review jsonb;
 CREATE INDEX IF NOT EXISTS idx_ielts_results_user ON ielts_results(telegram_id,created_at DESC);
 ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name text;
 ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false;
 CREATE TABLE IF NOT EXISTS kaiser_settings(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), stars boolean NOT NULL);
 CREATE TABLE IF NOT EXISTS reward_claims(telegram_id bigint REFERENCES users, reward text, claimed_at timestamptz DEFAULT now(), PRIMARY KEY(telegram_id,reward));
 CREATE TABLE IF NOT EXISTS admin_log(id bigserial PRIMARY KEY, actor bigint NOT NULL, action text NOT NULL, ref text, request_id uuid UNIQUE, created_at timestamptz DEFAULT now());
 CREATE TABLE IF NOT EXISTS admin_access(admin_id bigint PRIMARY KEY, digest text NOT NULL, expires timestamptz NOT NULL);
 CREATE TABLE IF NOT EXISTS payment_support(telegram_id bigint PRIMARY KEY, message text NOT NULL, opened_at timestamptz DEFAULT now(), closed boolean DEFAULT false);
 ALTER TABLE star_payments ADD COLUMN IF NOT EXISTS checkout_id text;
 ALTER TABLE star_payments ADD COLUMN IF NOT EXISTS refunded_at timestamptz;
 CREATE INDEX IF NOT EXISTS idx_reward_attempt ON test_attempts(telegram_id,test_id,submitted_at) WHERE status='completed';
 `);
  // Add original concise study notes to the already-uploaded IELTS exercises; never overwrite admin notes.
  for(const [title,notes] of Object.entries(BUILTIN_IELTS_EXPLANATIONS)){
    await pool.query("UPDATE tests SET ielts_explanations=$1::jsonb WHERE title=$2 AND ielts_section IS NOT NULL AND ielts_explanations IS NULL AND jsonb_typeof(ielts_key)='object' AND ielts_key ?& $3::text[] AND (SELECT count(*) FROM jsonb_object_keys(ielts_key))=$4",[JSON.stringify(notes),title,Object.keys(notes),Object.keys(notes).length]);
  }
}
const fail = (status, message) => {
  throw Object.assign(new Error(message), { httpCode: status });
};
async function transaction(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const data = await fn(c);
    await c.query('COMMIT');
    return data;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
const one = async (db, sql, args) => (await db.query(sql, args)).rows[0];
const sha = (str) => crypto.createHash('sha256').update(str).digest('hex');
const name = (v, max) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : '');
const audit = (c, actor, action, ref, id = null) =>
  c.query('INSERT INTO admin_log(actor,action,ref,request_id) VALUES($1,$2,$3,$4)', [actor, action, ref, id]);
export async function accessCode(db, id) {
  const code = crypto.randomBytes(10).toString('hex');
  await db.query(
    `INSERT INTO admin_access VALUES($1,$2,now()+interval '5 minutes') ON CONFLICT(admin_id) DO UPDATE SET digest=excluded.digest,expires=excluded.expires`,
    [id, sha(code)],
  );
  return code;
}
const missions = [
  ['start', 'Birinchi qadam', 'Bitta testni kamida 50% natija bilan yakunlang.', 'passed', 1, 25],
  ['ace', 'A’lo natija', 'Bitta testda barcha savollarga to‘g‘ri javob bering.', 'perfect', 1, 50],
  ['triple', 'Uch g‘alaba', '3 ta turli testda kamida 50% oling.', 'passed', 3, 60],
  ['elite', 'Bilimdon', '5 ta turli testdan kamida 80% oling.', 'high', 5, 150],
  ['ten', 'Marafon', '10 ta turli testda kamida 50% oling.', 'passed', 10, 250],
  ['master', 'KAISER ustasi', '10 ta turli testda 100% natijaga erishing.', 'perfect', 10, 400],
];
async function rewards(db, id) {
  const stats = await one(
    db,
    `SELECT COUNT(*) FILTER(WHERE best>=50)::int passed,COUNT(*) FILTER(WHERE best>=80)::int high,COUNT(*) FILTER(WHERE best=100)::int perfect FROM
 (SELECT DISTINCT ON (test_id) percent AS best FROM test_attempts WHERE telegram_id=$1 AND status='completed' ORDER BY test_id,submitted_at,id) s`,
    [id],
  );
  const claims = (await db.query('SELECT reward FROM reward_claims WHERE telegram_id=$1', [id])).rows;
  return missions.map(([key, title, description, metric, target, coins]) => ({
    key,
    title,
    description,
    target,
    coins,
    progress: Math.min(stats[metric], target),
    claimed: claims.some((x) => x.reward === key),
  }));
}
export const sales = async (db) =>
  Boolean((await one(db, 'SELECT stars FROM kaiser_settings WHERE singleton'))?.stars);
export async function checkout(db, q) {
  if (q.currency !== 'XTR' || !q.id || !(await sales(db))) return false;
  return Boolean(
    await one(
      db,
      `UPDATE star_payments SET checkout_id=$4 WHERE payload=$1 AND telegram_id=$2 AND stars=$3 AND status='pending' AND (checkout_id IS NULL OR checkout_id=$4) AND created_at>now()-interval '30 minutes' AND EXISTS(SELECT 1 FROM users WHERE telegram_id=$2 AND NOT is_blocked) RETURNING id`,
      [q.invoice_payload, q.from.id, q.total_amount, q.id],
    ),
  );
}
export async function settle(pool, uid, p) {
  if (p.currency !== 'XTR' || !p.telegram_payment_charge_id) return null;
  return transaction(pool, async (c) => {
    const row = await one(
      c,
      `UPDATE star_payments SET status='paid',telegram_charge_id=$4,paid_at=now() WHERE payload=$1 AND telegram_id=$2 AND stars=$3 AND status='pending' RETURNING id,coins`,
      [p.invoice_payload, uid, p.total_amount, p.telegram_payment_charge_id],
    );
    if (!row) return null;
    await c.query('UPDATE users SET coins=coins+$1 WHERE telegram_id=$2', [row.coins, uid]);
    await c.query('INSERT INTO coin_ledger (telegram_id,amount,reason,reference_id) VALUES ($1,$2,$3,$4)', [
      uid,
      row.coins,
      'Telegram Stars · #' + row.id,
      row.id,
    ]);
    return row;
  });
}
export async function refund(pool, p) {
  return transaction(pool, async (c) => {
    const row = await one(
      c,
      `UPDATE star_payments SET refunded_at=now() WHERE telegram_charge_id=$1 AND status='paid' AND refunded_at IS NULL RETURNING id,telegram_id,coins`,
      [p.telegram_payment_charge_id],
    );
    if (!row) return;
    const { coins } = await one(c, 'SELECT coins FROM users WHERE telegram_id=$1 FOR UPDATE', [
      row.telegram_id,
    ]);
    const amount = Math.min(coins, row.coins);
    await c.query('UPDATE users SET coins=coins-$1 WHERE telegram_id=$2', [amount, row.telegram_id]);
    await c.query('INSERT INTO coin_ledger (telegram_id,amount,reason,reference_id) VALUES ($1,$2,$3,$4)', [
      row.telegram_id,
      -amount,
      'Stars qaytarildi · #' + row.id,
      row.id,
    ]);
    if (amount < row.coins)
      await audit(
        c,
        row.telegram_id,
        'Qaytarilgan xarid bo‘yicha sarflangan coin · ' + (row.coins - amount),
        '#' + row.id,
      );
  });
}
// IELTS answer keys remain separate from National Certificate tests and rewards.
function ieltsKey(text) {
  const out = Object.create(null);
  if (!String(text||'').trim()) return null;
  for (const line of String(text).split(/\r?\n/)) {
    if(!line.trim()) continue;
    const m=line.match(/^\s*([A-Za-z][A-Za-z0-9_-]{0,39}|\d{1,3})\s*[:.)]\s*(.+)$/);
    if(!m) fail(400,'IELTS kaliti: har qatorda q1: answer yoki 1. answer.');
    const field=/^\d+$/.test(m[1])?'q'+m[1]:m[1];
    const alternatives=m[2].split('|').map(v=>v.trim());
    if(Object.hasOwn(out,field)||alternatives.some(v=>!v||v.length>150)||Object.keys(out).length>=40) fail(400,'IELTS javob kalitini tekshiring (1–40 ta).');
    out[field]=alternatives;
  }
  return Object.keys(out).length?out:null;
}
function inferIeltsKey(html) {
  // Only a literal string-valued q-number map, never evaluate uploaded JS.
  const match=html.match(/\b(?:const|let|var)\s+(?:key|correctAnswers|answerKey)\s*=\s*\{([^{}]{1,12000})\}\s*;?/);
  if(!match) return null;
  const out=Object.create(null);
  const pieces=match[1].trim().replace(/,\s*$/,'').split(',');
  if(pieces.length<1||pieces.length>40) return null;
  for(const entry of pieces) {
    const m=entry.match(/^\s*["']?(q\d{1,3})["']?\s*:\s*(["'])([^"'\\]{1,150})\2\s*$/);
    if(!m||Object.hasOwn(out,m[1]))return null;
    out[m[1]]=[m[3]];
  }
  return out;
}
export function ieltsBand(score,total,section,kind) {
  if(!Number.isInteger(score)||!Number.isInteger(total)||total<=0||score<0||score>total)return null;
  if(section==='mock'&&total!==40)return null;
  if(section!=='mock'&&(!['p1','p2','p3'].includes(section)||kind!=='reading'))return null;
  score=Math.round(score/total*40);
  const ranges=kind==='listening'?[[39,9],[37,8.5],[35,8],[32,7.5],[30,7],[26,6.5],[23,6],[18,5.5],[16,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[3,2],[2,1.5],[1,1],[0,0]]:
    [[39,9],[37,8.5],[35,8],[33,7.5],[30,7],[27,6.5],[23,6],[19,5.5],[15,5],[13,4.5],[10,4],[8,3.5],[6,3],[4,2.5],[3,2],[2,1.5],[1,1],[0,0]];
  return ranges.find(([n])=>score>=n)[1];
}
const ieltsNorm=v=>String(v??'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');
export function ieltsReview(key,answers,explanations={}) {
  return Object.entries(key).map(([field,alts])=>{
    const given=String(answers[field]??'').trim(),correct=!!given&&alts.some(a=>ieltsNorm(a)===ieltsNorm(given));
    const explanation=typeof explanations?.[field]==='string'?explanations[field]:null;
    const fallback=correct?'Javob kalitga mos.':!given?'Savol javobsiz qolgan.':'Javob qabul qilingan variantga mos kelmadi. Matndagi tegishli dalilni qayta tekshiring.';
    return {field,given,right:alts.join(' / '),correct,explanation:explanation||fallback,has_explanation:!!explanation};
  });
}
function parseIeltsExplanations(text,key){
  if(typeof text!=='string'||text.length>24000)fail(400,'Izohlar formati noto‘g‘ri.');
  const result=Object.create(null);
  for(const line of text.split(/\r?\n/)){
    if(!line.trim())continue;
    const m=line.match(/^\s*([A-Za-z][A-Za-z0-9_-]{0,39}|\d{1,3})\s*[:.)]\s*(.+)$/);
    if(!m||m[2].trim().length>500)fail(400,'Har bir izoh q1: izoh formatida, 500 belgigacha bo‘lsin.');
    const field=/^\d+$/.test(m[1])?'q'+m[1]:m[1];
    if(!Object.hasOwn(key||{},field)||Object.hasOwn(result,field))fail(400,'Izoh savol raqami javob kalitiga mos bo‘lishi kerak.');
    result[field]=m[2].trim();
  }
  return result;
}
function ieltsSummary(row){
  return {...row,band:row.band==null?ieltsBand(row.score,row.total,row.ielts_section,row.ielts_kind):Number(row.band),percent:row.total?Number((row.score/row.total*100).toFixed(1)):0};
}
export function platform({
  msTiming = () => null,
  app,
  pool,
  requireUser,
  requireAdmin,
  ADMIN_ID,
  makeSession,
  botReady,
  getBot,
  packages,
}) {
  const uid = (req) => String(req.tgUser.id);
  async function availableIelts(req) {
    const t=await one(pool,`SELECT t.id,t.title,t.ielts_section,t.ielts_kind,t.ielts_html,t.ielts_key,t.ielts_explanations,t.ielts_audio,t.ielts_audio_mime,
      (t.coin_price=0 OR EXISTS(SELECT 1 FROM user_test_unlocks u WHERE u.telegram_id=$2 AND u.test_id=t.id)) AS unlocked
      FROM tests t WHERE t.id=$1 AND t.is_active AND t.ielts_section IS NOT NULL`,[req.params.id,uid(req)]);
    if(!t)fail(404,'IELTS testi topilmadi.');
    if(!t.unlocked)fail(403,'Avval testni coin bilan oching.');
    return t;
  }
  app.get('/api/tests/:id/ielts',requireUser,async(req,res)=>{
    const t=await availableIelts(req);
    res.json({id:t.id,title:t.title,section:t.ielts_section,kind:t.ielts_kind,html:t.ielts_html,fields:Object.keys(t.ielts_key||{}),audio:t.ielts_audio?.toString('base64')||null,audio_mime:t.ielts_audio_mime});
  });
  app.post('/api/tests/:id/ielts-result',requireUser,async(req,res)=>{
    const t=await availableIelts(req),key=t.ielts_key,answers=req.body?.answers;
    if(!key||!answers||typeof answers!=='object'||Array.isArray(answers))fail(400,'Server javob kaliti yoki javoblar yo‘q.');
    if(Object.keys(answers).length>40||Object.entries(answers).some(([k,v])=>!Object.hasOwn(key,k)||typeof v!=='string'||v.length>300))fail(400,'IELTS javoblari formati noto‘g‘ri.');
    const total=Object.keys(key).length;
    const review=ieltsReview(key,answers,t.ielts_explanations);
    const score=review.filter(r=>r.correct).length;
    const band=ieltsBand(score,total,t.ielts_section,t.ielts_kind);
    const result=await one(pool,'INSERT INTO ielts_results(telegram_id,test_id,score,total,band,review) VALUES($1,$2,$3,$4,$5,$6::jsonb) RETURNING id,score,total,band,review,created_at',[uid(req),t.id,score,total,band,JSON.stringify(review)]);
    sendResult(getBot(),uid(req),'ielts',result.id,'IELTS · '+t.title+'\n'+score+'/'+total+(band==null?'':' · Taxminiy band '+band));
    res.json(ieltsSummary({...result,title:t.title,ielts_section:t.ielts_section,ielts_kind:t.ielts_kind}));
  });
  app.get('/api/ielts/history',requireUser,async(req,res)=>{
    res.json((await pool.query('SELECT r.id,r.score,r.total,r.band,r.created_at,r.review IS NOT NULL AS has_review,t.title,t.ielts_section,t.ielts_kind FROM ielts_results r JOIN tests t ON t.id=r.test_id WHERE r.telegram_id=$1 ORDER BY r.created_at DESC LIMIT 100',[uid(req)])).rows.map(ieltsSummary));
  });
  app.get('/api/ielts/history/:resultId',requireUser,async(req,res)=>{
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.resultId))fail(404,'Natija topilmadi.');
    const row=await one(pool,'SELECT r.id,r.score,r.total,r.band,r.created_at,r.review,t.title,t.ielts_section,t.ielts_kind FROM ielts_results r JOIN tests t ON t.id=r.test_id WHERE r.id=$1 AND r.telegram_id=$2',[req.params.resultId,uid(req)]);
    if(!row)fail(404,'Natija topilmadi.');
    res.json(ieltsSummary(row));
  });
  app.get('/api/rewards', requireUser, async (req, res) => res.json(await rewards(pool, uid(req))));
  app.post('/api/rewards/:key/claim', requireUser, async (req, res) => {
    const id = uid(req);
    res.json(
      await transaction(pool, async (c) => {
        const item = (await rewards(c, id)).find((x) => x.key === req.params.key);
        if (!item || item.progress < item.target) fail(409, 'Mukofot sharti hali bajarilmadi.');
        const claimed = await one(
          c,
          'INSERT INTO reward_claims(telegram_id,reward) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING reward',
          [id, item.key],
        );
        if (!claimed) fail(409, 'Mukofot avval olingan.');
        await c.query('INSERT INTO coin_ledger(telegram_id,amount,reason,reference_id) VALUES($1,$2,$3,$4)', [
          id,
          item.coins,
          'Mukofot · ' + item.title,
          item.key,
        ]);
        return one(c, 'UPDATE users SET coins=coins+$2 WHERE telegram_id=$1 RETURNING coins', [
          id,
          item.coins,
        ]);
      }),
    );
  });
  app.get('/api/stars/orders/:id', requireUser, async (req, res) => {
    const order = await one(
      pool,
      'SELECT id,stars,coins,status,refunded_at FROM star_payments WHERE id=$1 AND telegram_id=$2',
      [req.params.id, uid(req)],
    );
    if (!order) fail(404, 'Xarid topilmadi.');
    res.json(order);
  });
  app.post('/api/admin/login', async (req, res) => {
    const code = name(req.body?.code, 20).toLowerCase();
    if (
      !ADMIN_ID ||
      !/^[a-f0-9]{20}$/.test(code) ||
      !(await one(
        pool,
        'DELETE FROM admin_access WHERE admin_id=$1 AND digest=$2 AND expires>now() RETURNING admin_id',
        [ADMIN_ID, sha(code)],
      ))
    )
      fail(401, 'Kod eskirgan yoki noto‘g‘ri. Botdan yangi kod oling.');
    const u = await one(
      pool,
      'SELECT telegram_id AS id,first_name,last_name,username,photo_url FROM users WHERE telegram_id=$1',
      [ADMIN_ID],
    );
    if (!u) fail(401, 'Avval botni oching.');
    res.json({ token: makeSession(u, 3600) });
  });
  app.use('/api/admin', requireUser, requireAdmin);
  app.post('/api/admin/session', (req, res) => res.json({ token: makeSession(req.tgUser, 3600) }));
  app.get('/api/admin/report', async (req, res) => {
    const days = (
      await pool.query(`WITH dates AS (SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date - generate_series(0,6) AS d)
 SELECT to_char(d,'DD.MM') AS day,count(a.id)::int AS total FROM dates LEFT JOIN test_attempts a ON (a.submitted_at AT TIME ZONE 'Asia/Tashkent')::date=d AND a.status='completed' GROUP BY d ORDER BY d`)
    ).rows;
    const recent = (await pool.query('SELECT action,ref,created_at FROM admin_log ORDER BY id DESC LIMIT 20'))
      .rows;
    const counts = await one(
      pool,
      `SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM tests WHERE is_active AND (answer_key<>'{}'::jsonb OR ielts_section IS NOT NULL)) tests, count(*) attempts, round(avg(percent),1) average, (SELECT count(*) FROM payment_support WHERE NOT closed) tickets FROM test_attempts WHERE status='completed'`,
    );
    res.json({ ...counts, days, recent });
  });
  app.get('/api/admin/profiles', async (req, res) => {
    const page = Math.max(0, Math.min(1000000, parseInt(req.query.page) || 0));
    const data = await pool.query(
      `SELECT telegram_id,first_name,last_name,username,display_name,is_blocked,coins,created_at,last_seen_at,app_opened_at,count(*) OVER() total,
 (SELECT count(*) FROM test_attempts a WHERE a.telegram_id=u.telegram_id AND a.status='completed') attempts
 FROM users u WHERE strpos(lower(concat_ws(' ',telegram_id,display_name,first_name,last_name,username)),lower($1))>0 AND ($2::boolean=false OR is_blocked)
 ORDER BY created_at DESC,telegram_id LIMIT 25 OFFSET $3`,
      [name(req.query.q, 100).replace(/^@/, ''), req.query.blocked === '1', page * 25],
    );
    res.json({ rows: data.rows, total: Number(data.rows[0]?.total || 0), page });
  });
  app.get('/api/admin/profiles/:id', async (req, res) => {
    const id = req.params.id;
    const user = await one(
      pool,
      'SELECT telegram_id,first_name,last_name,username,display_name,is_blocked,coins,created_at,last_seen_at,app_opened_at,inactivity_sent,reminders_on FROM users WHERE telegram_id=$1',
      [id],
    );
    if (!user) fail(404, 'Profil topilmadi.');
    const history = (
      await pool.query(
        `SELECT t.title,a.percent,a.submitted_at FROM test_attempts a JOIN tests t ON a.test_id=t.id WHERE telegram_id=$1 AND status='completed' ORDER BY submitted_at DESC LIMIT 20`,
        [id],
      )
    ).rows;
    const ledger = (
      await pool.query(
        'SELECT amount,reason,created_at FROM coin_ledger WHERE telegram_id=$1 ORDER BY id DESC LIMIT 20',
        [id],
      )
    ).rows;
    const other=(await pool.query(`SELECT * FROM (
      SELECT 'IELTS · '||t.title title,r.created_at submitted_at,concat(r.score,'/',r.total,CASE WHEN r.band IS NULL THEN '' ELSE ' · Band '||r.band END) value
      FROM ielts_results r JOIN tests t ON r.test_id=t.id WHERE r.telegram_id=$1
      UNION ALL SELECT 'SAT · '||mock_id,updated_at,(state->'result'->>'score')||'/1600' FROM sat_attempts WHERE telegram_id=$1 AND state->>'phase'='done'
      UNION ALL SELECT 'SAT · '||resource_id||' (o‘zi kiritgan)',completed_at,(rw+math)::text||'/1600' FROM sat_official_attempts WHERE telegram_id=$1 AND completed_at IS NOT NULL
    ) results ORDER BY submitted_at DESC LIMIT 20`,[id])).rows;
    res.json({ ...user, self: id === ADMIN_ID, history:history.concat(other).sort((a,b)=>b.submitted_at-a.submitted_at).slice(0,20), ledger });
  });
  app.patch('/api/admin/profiles/:id', async (req, res) => {
    const id = req.params.id,
      { display_name, is_blocked, amount, reason, request_id } = req.body || {};
    if (
      typeof display_name !== 'string' ||
      display_name.length > 50 ||
      typeof is_blocked !== 'boolean' ||
      !Number.isInteger(amount) ||
      Math.abs(amount) > 100000 ||
      (amount && !name(reason, 120)) ||
      !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(request_id)
    )
      fail(400, 'Ism, summa yoki sababni tekshiring.');
    if (is_blocked && id === ADMIN_ID) fail(400, 'Adminni bloklab bo‘lmaydi.');
    res.json(
      await transaction(pool, async (c) => {
        const u = await one(c, 'SELECT coins FROM users WHERE telegram_id=$1 FOR UPDATE', [id]);
        if (!u) fail(404, 'Profil topilmadi.');
        if (await one(c, 'SELECT id FROM admin_log WHERE request_id=$1', [request_id]))
          fail(409, 'So‘rov avval bajarilgan.');
        if (u.coins + amount < 0) fail(409, 'Balans yetarli emas.');
        await audit(
          c,
          ADMIN_ID,
          (is_blocked ? 'Bloklandi' : 'Profil saqlandi') +
            (amount ? ' · ' + amount + ' coin · ' + reason : ''),
          id,
          request_id,
        );
        if (amount)
          await c.query(
            'INSERT INTO coin_ledger(telegram_id,amount,reason,reference_id) VALUES($1,$2,$3,$4)',
            [id, amount, 'Admin · ' + reason.trim(), request_id],
          );
        return one(
          c,
          'UPDATE users SET display_name=$2,is_blocked=$3,coins=coins+$4 WHERE telegram_id=$1 RETURNING coins',
          [id, display_name.trim() || null, is_blocked, amount],
        );
      }),
    );
  });

  app.get('/api/admin/tests', async (req, res) => {
    res.json(
      (
        await pool.query(`SELECT id,title,subject,duration_seconds,coin_price,is_active,deleted_at,created_at,pdf_name,pdf_data IS NOT NULL AS has_pdf,ielts_section,ielts_kind,ielts_explanations,ielts_audio IS NOT NULL AS has_audio,
 CASE WHEN ielts_section IS NULL THEN (SELECT count(*) FROM jsonb_object_keys(answer_key)) ELSE (SELECT count(*) FROM jsonb_object_keys(COALESCE(ielts_key,'{}'::jsonb))) END questions,(SELECT count(*) FROM test_attempts a WHERE a.test_id=t.id AND status='completed') + (SELECT count(*) FROM ielts_results r WHERE r.test_id=t.id) attempts
 FROM tests t ORDER BY id DESC`)
      ).rows.map(t=>({...t,duration_seconds:msTiming(t,Number(t.questions))?.seconds ?? t.duration_seconds})),
    );
  });
  function metadata(body) {
    const { title, subject = 'Matematika', duration_seconds = 9000, coin_price = 0 } = body;
    if (
      !name(title, 120) ||
      !name(subject, 50) ||
      !Number.isInteger(duration_seconds) ||
      duration_seconds < 60 ||
      duration_seconds > 86400 ||
      !Number.isInteger(coin_price) ||
      coin_price < 0 ||
      coin_price > 100000
    )
      fail(400, 'Test nomi, fan, vaqt yoki narx noto‘g‘ri.');
    return [title.trim(), subject.trim(), duration_seconds, coin_price];
  }
  app.post('/api/admin/ielts',async(req,res)=>{
    const body=req.body||{},values=metadata({...body,subject:'IELTS'}),section=body.section,kind=body.kind;
    if(!['p1','p2','p3','mock'].includes(section)||!['reading','listening'].includes(kind)||(kind==='listening'&&section!=='mock'))fail(400,'IELTS bo‘limini tekshiring.');
    const html=body.html;
    if(typeof html!=='string'||Buffer.byteLength(html)>1024*1024||!/<(?:html|body|main|section|div|form|script)\b/i.test(html))fail(400,'HTML faylni tekshiring (1 MB gacha).');
    const key=ieltsKey(body.key_text)||inferIeltsKey(html);
    const notes=body.explanation_text===undefined?null:parseIeltsExplanations(body.explanation_text,key);
    let audio=null,mime=null;
    if(body.audio_base64){
      if(typeof body.audio_base64!=='string'||!['audio/mpeg','audio/mp4','audio/wav','audio/ogg','audio/webm'].includes(body.audio_mime))fail(400,'Audio format mos emas.');
      audio=Buffer.from(body.audio_base64,'base64');
      if(!audio.length||audio.length>12*1024*1024)fail(413,'Audio 12 MB dan oshmasligi kerak.');
      mime=body.audio_mime;
    }
    res.json(await transaction(pool,async c=>{
      const t=await one(c,`INSERT INTO tests(title,subject,duration_seconds,coin_price,answer_key,ielts_section,ielts_kind,ielts_html,ielts_key,ielts_audio,ielts_audio_mime,ielts_explanations)
        VALUES($1,$2,$3,$4,'{}'::jsonb,$5,$6,$7,$8,$9,$10,$11::jsonb) RETURNING id,title`,[...values,section,kind,html,key?JSON.stringify(key):null,audio,mime,notes?JSON.stringify(notes):null]);
      await audit(c,ADMIN_ID,'IELTS HTML yuklandi',t.title);
      return {...t,question_count:Object.keys(key||{}).length};
    }));
  });
  app.post('/api/admin/key', async (req, res) => {
    const key = parseKey(name(req.body?.key_text, 100000));
    if (!validKey(key)) fail(400, 'Kalitni tekshiring. Har qatorga savol raqami va javobini kiriting.');
    res.json({ count: Object.keys(key).length });
  });
  app.post(['/api/admin/tests', '/api/admin/tests/from-key-text'], async (req, res) => {
    const body = req.body || {},
      values = metadata(body),
      key = req.path.endsWith('from-key-text') ? parseKey(name(body.key_text, 100000),values[0]) : body.answer_key;
    if (!validKey(key,values[0])) fail(400, 'Javob kaliti noto‘g‘ri.');
    values[2] = msTiming({title:values[0],subject:values[1]},Object.keys(key).length)?.seconds ?? values[2];
    const pdf =
      body.pdf_base64 && typeof body.pdf_base64 === 'string' ? Buffer.from(body.pdf_base64, 'base64') : null;
    if (pdf && pdf.length > 15 * 1024 * 1024) fail(413, 'PDF 15 MB dan oshmasligi kerak.');
    if (pdf && pdf.subarray(0, 5).toString() !== '%PDF-') fail(400, 'PDF faylni tekshiring.');
    res.json(
      await transaction(pool, async (c) => {
        const row = await one(
          c,
          `INSERT INTO tests(title,subject,duration_seconds,coin_price,answer_key,pdf_data,pdf_name) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,title`,
          [...values, JSON.stringify(key), pdf, pdf ? name(body.pdf_name, 200) || 'test.pdf' : null],
        );
        await audit(c, ADMIN_ID, 'Test yuklandi', row.title);
        return row;
      }),
    );
  });
  // Lock the test before changing availability or content; existing answers stay tied to the original key.
  async function ensureNoLiveAttempts(c, id, duration) {
    if (await one(c, `SELECT id FROM test_attempts WHERE test_id=$1 AND status='in_progress'
      AND started_at+(COALESCE(exam_seconds,$2::int)+120)*interval '1 second'>now() LIMIT 1`, [id, duration]))
      fail(409, 'Testni hozir yechishyapti. Urinishlar yakunlangach qayta urinib ko‘ring.');
  }
  app.patch('/api/admin/tests/:id', async (req, res) => {
    const id = req.params.id, body = req.body || {}, values = metadata(body), active = body.is_active;
    if (typeof active !== 'boolean') fail(400, 'Test holati noto‘g‘ri.');
    const replacePdf = body.pdf_base64 !== undefined;
    const replaceKey = body.key_text !== undefined;
    let pdf = null, key = null;
    if (replacePdf) {
      if (typeof body.pdf_base64 !== 'string' || !body.pdf_base64) fail(400, 'PDF faylni tanlang.');
      pdf = Buffer.from(body.pdf_base64, 'base64');
      if (pdf.length > 15 * 1024 * 1024) fail(413, 'PDF 15 MB dan oshmasligi kerak.');
      if (pdf.subarray(0, 5).toString() !== '%PDF-') fail(400, 'PDF faylni tekshiring.');
    }
    if (replaceKey) {
      key = parseKey(name(body.key_text, 100000),values[0]);
      if (!validKey(key,values[0])) fail(400, 'Javob kaliti noto‘g‘ri.');
    }
    res.json(await transaction(pool, async (c) => {
      const t = await one(c, 'SELECT id,title,duration_seconds,coin_price,is_active,deleted_at,answer_key,ielts_section,ielts_key FROM tests WHERE id=$1 FOR UPDATE', [id]);
      if (!t) fail(404, 'Test topilmadi.');
      if(t.ielts_section && (replacePdf||replaceKey||values[1]!=='IELTS'))fail(400,'IELTS HTML mazmunini almashtirish uchun yangi IELTS test yuklang.');
      if (active && !t.ielts_section && !validKey(key || t.answer_key,values[0])) fail(409, 'Avval javob kalitini kiriting.');
      if(!t.ielts_section) values[2] = msTiming({title:values[0],subject:values[1]},Object.keys(key || t.answer_key).length)?.seconds ?? values[2];
      if (!active || replacePdf || replaceKey || values[2] !== t.duration_seconds || values[3] !== t.coin_price)
        await ensureNoLiveAttempts(c, id, t.duration_seconds);
      if (replacePdf || replaceKey) {
        const used = await one(c, `SELECT (EXISTS(SELECT 1 FROM test_attempts WHERE test_id=$1) OR
          EXISTS(SELECT 1 FROM user_test_unlocks WHERE test_id=$1)) AS used`, [id]);
        if (used.used) {
          const next = await one(c, `INSERT INTO tests(title,subject,duration_seconds,coin_price,is_active,answer_key,pdf_data,pdf_name)
            SELECT $1,$2,$3,$4,$5,COALESCE($6::jsonb,answer_key),
            CASE WHEN $7::bytea IS NULL THEN pdf_data ELSE $7::bytea END,
            CASE WHEN $7::bytea IS NULL THEN pdf_name ELSE $8::text END
            FROM tests WHERE id=$9 RETURNING id`,
            [...values,active,key ? JSON.stringify(key) : null,pdf,replacePdf ? (name(body.pdf_name,200)||'test.pdf') : null,id]);
          await c.query('UPDATE tests SET is_active=false WHERE id=$1', [id]);
          await c.query('INSERT INTO user_test_unlocks(telegram_id,test_id) SELECT telegram_id,$2 FROM user_test_unlocks WHERE test_id=$1 ON CONFLICT DO NOTHING', [id,next.id]);
          await audit(c, ADMIN_ID, 'Test yangi versiyasi', id+' → '+next.id);
          return {id:next.id,version_created:true};
        }
      }
      if(t.ielts_section&&body.explanation_text!==undefined){const notes=parseIeltsExplanations(body.explanation_text,t.ielts_key);await c.query('UPDATE tests SET ielts_explanations=$1::jsonb WHERE id=$2',[JSON.stringify(notes),id]);}
      await audit(c, ADMIN_ID, active ? 'Test saqlandi / faollashtirildi' : 'Test arxivlandi', id);
      return one(c, `UPDATE tests SET title=$1,subject=$2,duration_seconds=$3,coin_price=$4,is_active=$5,
        deleted_at=NULL,answer_key=COALESCE($6::jsonb,answer_key),
        pdf_data=COALESCE($7::bytea,pdf_data),pdf_name=CASE WHEN $7::bytea IS NULL THEN pdf_name ELSE $8::text END
        WHERE id=$9 RETURNING id`, [...values,active,key ? JSON.stringify(key) : null,pdf,replacePdf ? (name(body.pdf_name,200)||'test.pdf') : null,id]);
    }));
  });
  // Recoverable deletion: hide from public list and preserve all attempts, unlocks and reports.
  app.delete('/api/admin/tests/:id', async (req,res) => {
    const id=req.params.id;
    res.json(await transaction(pool, async c => {
      const t=await one(c,'SELECT id,duration_seconds FROM tests WHERE id=$1 FOR UPDATE',[id]);
      if(!t) fail(404,'Test topilmadi.');
      await ensureNoLiveAttempts(c,id,t.duration_seconds);
      await c.query('UPDATE tests SET is_active=false,deleted_at=COALESCE(deleted_at,now()) WHERE id=$1',[id]);
      await audit(c,ADMIN_ID,'Test o‘chirildi (tiklanadigan)',id);
      return {id,deleted:true};
    }));
  });
  app.get('/api/admin/sales', async (req, res) => {
    const payments = (
      await pool.query(
        `SELECT p.id,p.telegram_id,p.stars,p.coins,p.status,p.refunded_at,p.created_at,u.first_name FROM star_payments p JOIN users u USING(telegram_id) ORDER BY p.id DESC LIMIT 100`,
      )
    ).rows;
    const tickets = (await pool.query('SELECT s.*,u.username FROM payment_support s LEFT JOIN users u USING(telegram_id) WHERE NOT s.closed ORDER BY s.opened_at DESC'))
      .rows;
    const [totals,live] = await Promise.all([saleTotals(pool),liveStars(getBot())]);
    res.json({ live, enabled: await sales(pool), ready: botReady(), packages, payments, tickets, totals });
  });
  app.post('/api/admin/sales', async (req, res) => {
    const enabled = req.body?.enabled;
    if (typeof enabled !== 'boolean' || (enabled && !botReady())) fail(400, 'Avval Telegram botni ulang.');
    await transaction(pool, async (c) => {
      await c.query(
        'INSERT INTO kaiser_settings(stars) VALUES($1) ON CONFLICT(singleton) DO UPDATE SET stars=excluded.stars',
        [enabled],
      );
      await audit(c, ADMIN_ID, enabled ? 'Stars yoqildi' : 'Stars o‘chirildi', 'Telegram');
    });
    res.json({ enabled });
  });
  app.post('/api/admin/refund/:id', async (req, res) => {
    if (!botReady()) fail(503, 'Bot ulanmagan.');
    const row = await one(
      pool,
      `SELECT p.id,p.telegram_id,p.telegram_charge_id,p.coins,p.stars,u.coins AS balance FROM star_payments p JOIN users u USING(telegram_id) WHERE p.id=$1 AND p.status='paid' AND p.refunded_at IS NULL`,
      [req.params.id],
    );
    if (!row || req.body?.confirm !== row.id) fail(409, 'Xarid topilmadi yoki qaytarilgan.');
    if (row.coins > row.balance) fail(409, 'Coinlar sarflangan. Foydalanuvchi balansini tekshiring.');
    try {
      await getBot().api.refundStarPayment(Number(row.telegram_id), row.telegram_charge_id);
    } catch (e) {
      if (!String(e.description || '').includes('CHARGE_ALREADY_REFUNDED'))
        fail(502, 'Telegram qaytarishni tasdiqlamadi. Xarid holatini tekshiring.');
    }
    await refund(pool, { telegram_payment_charge_id: row.telegram_charge_id });
    await audit(pool, ADMIN_ID, 'Stars qaytarildi', '#' + row.id);
    res.json({ ok: true });
  });
  app.post('/api/admin/support/:id', async (req, res) => {
    await pool.query(
      "UPDATE payment_support SET closed=true WHERE telegram_id=$1 AND date_trunc('milliseconds',opened_at)=$2",
      [req.params.id, req.body.opened_at],
    );
    res.json({ ok: true });
  });
}
