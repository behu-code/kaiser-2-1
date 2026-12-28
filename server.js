import {installActivity,activityRoutes,registerActivity,scheduleActivity} from './activity.js';
import {helpRoutes,installHelp,registerHelp,receiveHelp,sendResult} from './help.js';
import {registerBalance,liveStars} from './balance.js';
import {installPrizes,prizeRoutes,resolveInbox,linkInbox} from './prizes.js';
import {upgradeAi,aiRoutes} from './kaiser-ai.js';
import { upgrade, platform, accessCode, sales, checkout, settle, refund } from './platform.js';
import fs from 'node:fs';
import { upgradeGames, gamesRoutes } from './games.js';
import { upgradeSat, satRoutes } from './sat.js';
import { upgradeOfficialSat, officialSatRoutes } from './sat-official.js';
import { connectWebhook, webhookFailure } from './telegram-webhook.js';
import { parseKey, questions, validAnswers, grade } from './exam.js';
import crypto from 'node:crypto';
import express from 'express';
import { Pool } from 'pg';
import { Bot, InlineKeyboard } from 'grammy';
if (fs.existsSync('.env')) process.loadEnvFile('.env');

const PORT = Number(process.env.PORT || 3000);
const TOKEN = (process.env.BOT_TOKEN || '')
  .trim()
  .replace(/^BOT_TOKEN\s*=\s*/i, '')
  .replace(/^['"]|['"]$/g, '')
  .trim();
const ADMIN_ID = String(process.env.ADMIN_ID || '').trim();
const WEBAPP_URL = process.env.WEBAPP_URL || process.env.RENDER_EXTERNAL_URL || '';
const BOT_USERNAME = (process.env.BOT_USERNAME || '').trim().replace(/^@/, '') || 'kaiserr_app';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
if (SESSION_SECRET.length < 32 || /^(replace-with-|CHANGE_THIS)/i.test(SESSION_SECRET))
  throw Error('SESSION_SECRET uchun kamida 32 belgili maxfiy qiymat kiriting.');
const DATABASE_URL = process.env.DATABASE_URL || '';

if (!DATABASE_URL) {
  console.error(
    'DATABASE_URL sozlanmagan. .env.example faylidan .env yarating va PostgreSQL ulanish manzilini kiriting.',
  );
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (error) => console.warn('PostgreSQL ulanishi uzildi:', error.code || 'unknown'));
const app = express();
app.disable('x-powered-by');
app.use((_req,res,next) => {
  res.set('X-Content-Type-Options','nosniff');
  res.set('Referrer-Policy','strict-origin-when-cross-origin');
  next();
});
app.use(express.json({ limit: '22mb' }));
app.use(express.urlencoded({ extended: false }));
app.use('/admin', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.static('public'));
app.use('/fonts', express.static('node_modules/@fontsource-variable/manrope/files'));
app.use('/pdfjs', express.static('node_modules/pdfjs-dist/legacy/build'));
app.use('/standard_fonts', express.static('node_modules/pdfjs-dist/standard_fonts'));
app.use('/cmaps', express.static('node_modules/pdfjs-dist/cmaps'));
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
app.param('id', (_req, res, next, value) => (/^[1-9]\d{0,17}$/.test(value) ? next() : res.sendStatus(400)));

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      telegram_id BIGINT PRIMARY KEY,
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      username TEXT,
      photo_url TEXT,
      coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS tests (
      id BIGSERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'Matematika',
      answer_key JSONB NOT NULL,
      pdf_data BYTEA,
      pdf_name TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 9000,
      coin_price INTEGER NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS test_attempts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
      test_id BIGINT NOT NULL REFERENCES tests(id),
      started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      submitted_at TIMESTAMPTZ,
      elapsed_seconds INTEGER,
      score INTEGER,
      total INTEGER,
      percent NUMERIC(5,2),
      coins_earned INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','expired')),
      answers JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS exam_seconds integer,
      ADD COLUMN IF NOT EXISTS ms_split boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS ms_work jsonb;
    ALTER TABLE test_attempts ADD COLUMN IF NOT EXISTS draft_version INTEGER NOT NULL DEFAULT 0;
    CREATE TABLE IF NOT EXISTS user_test_unlocks (
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
      test_id BIGINT NOT NULL REFERENCES tests(id),
      unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (telegram_id, test_id)
    );
    CREATE TABLE IF NOT EXISTS coin_ledger (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
      amount INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS star_payments (
      id BIGSERIAL PRIMARY KEY,
      telegram_id BIGINT NOT NULL REFERENCES users(telegram_id),
      payload TEXT NOT NULL UNIQUE,
      package_id TEXT NOT NULL,
      coins INTEGER NOT NULL CHECK (coins > 0),
      stars INTEGER NOT NULL CHECK (stars > 0),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','cancelled')),
      telegram_charge_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS idx_star_payments_user ON star_payments(telegram_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_attempts_user ON test_attempts(telegram_id, started_at DESC);
    CREATE INDEX IF NOT EXISTS idx_attempts_test ON test_attempts(test_id, submitted_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ledger_user ON coin_ledger(telegram_id, created_at DESC);
  `);
}

function verifyTelegramInitData(initData) {
  if (!TOKEN || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const calculated = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  const a = Buffer.from(calculated, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get('auth_date') || 0);
  if (
    !Number.isSafeInteger(authDate) ||
    authDate > Date.now() / 1000 + 60 ||
    Date.now() / 1000 - authDate > 86400
  )
    return null;
  try {
    return JSON.parse(params.get('user') || 'null');
  } catch {
    return null;
  }
}

function verifySession(token) {
  try {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(expected),
      b = Buffer.from(signature);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp < Date.now() / 1000) return null;
    return data.user;
  } catch {
    return null;
  }
}
function makeSession(user, ttl = 30 * 86400) {
  const payload = Buffer.from(JSON.stringify({ user, exp: Math.floor(Date.now() / 1000) + ttl })).toString(
    'base64url',
  );
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
function verifyWidgetLogin(data) {
  if (!TOKEN || !data || !/^[a-f0-9]{64}$/i.test(data.hash)) return null;
  const entries = Object.entries(data)
    .filter(([k]) => k !== 'hash')
    .sort(([a], [b]) => a.localeCompare(b));
  const check = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHash('sha256').update(TOKEN).digest();
  const expected = crypto.createHmac('sha256', secret).update(check).digest('hex');
  const a = Buffer.from(expected, 'hex'),
    b = Buffer.from(String(data.hash), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (
    !Number.isSafeInteger(Number(data.auth_date)) ||
    Number(data.auth_date) > Date.now() / 1000 + 60 ||
    Date.now() / 1000 - Number(data.auth_date) > 86400
  )
    return null;
  return {
    id: Number(data.id),
    first_name: data.first_name || '',
    last_name: data.last_name || '',
    username: data.username || null,
    photo_url: data.photo_url || null,
  };
}
async function saveUser(tgUser) {
  const { rows } = await pool.query(
    `INSERT INTO users (telegram_id, first_name, last_name, username, photo_url, last_seen_at)
    VALUES ($1,$2,$3,$4,$5,NOW())
    ON CONFLICT (telegram_id) DO UPDATE SET first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name,
    username=EXCLUDED.username, photo_url=EXCLUDED.photo_url, last_seen_at=NOW() RETURNING is_blocked`,
    [
      String(tgUser.id),
      tgUser.first_name || '',
      tgUser.last_name || '',
      tgUser.username || null,
      tgUser.photo_url || null,
    ],
  );
  return !rows[0].is_blocked || String(tgUser.id) === ADMIN_ID;
}
const REQUIRED_CHANNELS = ['@xasanov_team'];
const SUBSCRIPTION_ERROR = 'Davom etish uchun @xasanov_team kanaliga obuna bo‘ling. Botda /start yuboring va obunani tekshiring.';
async function hasRequiredSubscription(id) {
  if (ADMIN_ID && String(id) === ADMIN_ID) return true;
  if (!bot) return false;
  try {
    const members = await Promise.all(REQUIRED_CHANNELS.map(c => bot.api.getChatMember(c, Number(id))));
    return members.every(m => ['creator','administrator','member'].includes(m.status) || (m.status === 'restricted' && m.is_member));
  } catch (e) {
    console.error('Subscription check failed:', e.error_code || e.name);
    return false;
  }
}
function subscriptionKeyboard() {
  return new InlineKeyboard().url('➕ Xasanov Team','https://t.me/xasanov_team').row()
    .text('✅ Obunani tekshirish','check_subscription');
}

function activityAuth(req) {
  const initUser = verifyTelegramInitData(req.get('x-telegram-init-data') || '');
  const sessionUser = verifySession((req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  return initUser || sessionUser;
}
async function requireUser(req, res, next) {
  const tgUser = activityAuth(req);
  if (!tgUser?.id) return res.status(401).json({ error: 'Telegram orqali botning Open tugmasidan kiring.' });
  try {
    if (!(await hasRequiredSubscription(tgUser.id))) return res.status(403).json({error: SUBSCRIPTION_ERROR, code: 'SUBSCRIPTION_REQUIRED'});
    if (!(await saveUser(tgUser)))
      return res.status(403).json({ error: 'Profilingiz bloklangan. Administrator bilan bog‘laning.' });
    req.tgUser = tgUser;
    next();
  } catch (e) {
    next(e);
  }
}
function requireAdmin(req, res, next) {
  if (!ADMIN_ID || String(req.tgUser?.id) !== ADMIN_ID) return res.sendStatus(403);
  next();
}

function kaiserScore(correct,total) {
  const table=[0,12.4,18.1,22.3,25.6,28.3,30.6,32.6,34.3,35.8,37.2,38.9,40.5,42,43.5,44.9,46.3,47.7,49.1,50.4,51.7,53,54.3,55.6,56.9,58.1,59.3,60.5,61.6,62.55,63.42,64.2,64.97,65.21,66.1,67,67.9,68.85,69.9,70.85,71.9,73,74.2,75.5,76.9,78.4,80,81.8,83.7,85.8,88.1,90.6,93.3,96.4,99,100];
  const x=total>0?Math.max(0,Math.min(55,total===45?(correct<=39?correct:39+(correct-39)*16/6):55*correct/total)):0;
  const a=Math.floor(x),b=Math.ceil(x);
  const score=Number((table[a]+(table[b]-table[a])*(x-a)).toFixed(2));
  const percent=score>=65?100:score>=46?70+(score-46)*30/19:score*70/46;
  const level=score>=70?'A+':score>=65?'A':score>=60?'B+':score>=55?'B':score>=50?'C+':score>=46?'C':'Sertifikat yo‘q';
  return {score:score.toFixed(2),percent:percent.toFixed(2),level};
}

function coinsFor(correct,total) {
  return ({C:1,'C+':1,B:2,'B+':2,A:3,'A+':3})[kaiserScore(correct,total).level] ?? 0;
}

const STAR_PACKAGES = [
  { id: 'starter', title: 'Starter', coins: 50, stars: 25 },
  { id: 'plus', title: 'Plus', coins: 220, stars: 100 },
  { id: 'pro', title: 'Pro', coins: 480, stars: 200 },
];
app.get('/api/config', async (_req, res) =>
  res.json({
    bot_username: TOKEN ? BOT_USERNAME : '',
    stars_enabled: Boolean(TOKEN) && (await sales(pool)),
    star_packages: STAR_PACKAGES.map(({ id, title, coins, stars }) => ({ id, title, coins, stars })),
  }),
);
app.post('/api/auth/widget', async (req, res) => {
  const user = verifyWidgetLogin(req.body || {});
  if (!user?.id) return res.status(401).json({ error: 'Telegram login tekshiruvdan o‘tmadi.' });
  try {
    if (!(await hasRequiredSubscription(user.id))) return res.status(403).json({error: SUBSCRIPTION_ERROR, code: 'SUBSCRIPTION_REQUIRED'});
    if (!(await saveUser(user)))
      return res.status(403).json({ error: 'Profilingiz bloklangan. Administrator bilan bog‘laning.' });
    res.json({ token: makeSession(user), user, admin: String(user.id) === ADMIN_ID });
  } catch (e) {
    console.error(e.code || e.name);
    res.sendStatus(500);
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch {
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});
app.post('/api/auth', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT telegram_id, coalesce(display_name,first_name) first_name, last_name, username, photo_url, coins, created_at FROM users WHERE telegram_id=$1',
    [String(req.tgUser.id)],
  );
  res.json({ user: rows[0], admin: String(req.tgUser.id) === ADMIN_ID });
});
app.get('/api/me', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT telegram_id,coalesce(display_name,first_name) first_name,last_name,username,photo_url,coins,created_at,
(SELECT count(*) FROM test_attempts WHERE telegram_id=$1 AND status='completed') completed,
(SELECT avg(percent) FROM test_attempts WHERE telegram_id=$1 AND status='completed') average FROM users WHERE telegram_id=$1`,
    [String(req.tgUser.id)],
  );
  res.json({ ...rows[0], admin: String(req.tgUser.id) === ADMIN_ID });
});
function msTiming(t, count) {
  if (t.ielts_section) return null;
  const subject = String(t.subject).trim().toLowerCase().replace(/\s+/g,' ');
  const science = ['kimyo','biologiya','chemistry','biology','химия','биология'].includes(subject);
  if (science) return count === 43 ? { seconds:10800, split:true } : null;
  if (count !== 45 && !/(?:\bMS\b|milliy sertifikat)/i.test(t.title)) return null;
  if (['tarix','tarix fani','history','история'].includes(subject)) return {seconds:5400};
  if (['fizika','physics','физика','matematika','matematika milliy sertifikat','math','mathematics','математика','geografiya','geography','география'].includes(subject)) return {seconds:9000};
  if (/^(?:ona tili|o.zbek tili|rus tili|qoraqalpoq tili)(?: va adabiyoti?)?$/.test(subject)) return {seconds:10800};
  return null;
}
function phaseAnswers(a, incoming) {
  if (!a.ms_split) return incoming;
  const elapsed = a.db_now - a.started_at;
  const saved = a.answers || {};
  if (elapsed >= 10805000) return saved;
  const out = {};
  for (const n of Object.keys(a.answer_key)) {
    const source = (Number(n) <= 40 ? elapsed < 6003000 : elapsed >= 6000000) ? incoming : saved;
    if (Object.hasOwn(source,n)) out[n]=source[n];
  }
  return out;
}
function writtenWork(a,work) {
  const elapsed = a.db_now - a.started_at;
  if (!a.ms_split || elapsed < 6000000 || elapsed >= 10805000 || !work) return a.ms_work || {};
  return Object.fromEntries(['41','42','43'].filter(n=>typeof work[n]==='string').map(n=>[n,work[n].slice(0,5000)]));
}
app.get('/api/tests', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.id,t.title,t.subject,t.duration_seconds,t.coin_price,t.ielts_section,t.ielts_kind,
    CASE WHEN t.ielts_section IS NULL THEN (SELECT count(*)::int FROM jsonb_object_keys(t.answer_key)) ELSE (SELECT count(*)::int FROM jsonb_object_keys(COALESCE(t.ielts_key,'{}'::jsonb))) END AS question_count,
    EXISTS(SELECT 1 FROM test_attempts a WHERE a.test_id=t.id AND a.telegram_id=$1 AND a.status='in_progress'
      AND a.started_at+COALESCE(a.exam_seconds,t.duration_seconds)*interval '1 second'>NOW()) AS resumable,
    (t.coin_price=0 OR EXISTS(SELECT 1 FROM user_test_unlocks u WHERE u.telegram_id=$1 AND u.test_id=t.id)) AS unlocked
    FROM tests t WHERE t.is_active=true AND jsonb_typeof(t.answer_key)='object' AND (t.answer_key <> '{}'::jsonb OR t.ielts_section IS NOT NULL) ORDER BY t.id DESC`,
    [String(req.tgUser.id)],
  );
  for (const row of rows) {
    const rule = msTiming(row,Number(row.question_count));
    if (rule) { row.duration_seconds = rule.seconds; row.ms_split = !!rule.split; }
  }
  res.json(rows);
});
app.get('/api/tests/:id/pdf', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.pdf_data,t.pdf_name,t.coin_price, EXISTS(SELECT 1 FROM user_test_unlocks u WHERE u.telegram_id=$2 AND u.test_id=t.id) AS unlocked FROM tests t WHERE t.id=$1 AND t.is_active=true`,
    [req.params.id, String(req.tgUser.id)],
  );
  if (!rows[0]?.pdf_data) return res.sendStatus(404);
  if (Number(rows[0].coin_price) > 0 && !rows[0].unlocked) return res.sendStatus(403);
  res
    .type('application/pdf')
    .set(
      'Content-Disposition',
      `inline; filename="${String(rows[0].pdf_name || 'test.pdf').replace(/[^a-zA-Z0-9._-]/g, '_')}"`,
    )
    .send(rows[0].pdf_data);
});
app.post('/api/tests/:id/start', requireUser, async (req, res) => {
  const id = req.params.id,
    uid = String(req.tgUser.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // One concurrent start per user. Other students can open the same test independently.
    await client.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE', [uid]);
    const {
      rows: [t],
    } = await client.query(
      `SELECT id,title,subject,ielts_section,coin_price,duration_seconds,answer_key,pdf_data IS NOT NULL AS has_pdf
     FROM tests WHERE id=$1 AND is_active AND answer_key <> '{}'::jsonb FOR SHARE`,
      [id],
    );
    if (!t) {
      await client.query('ROLLBACK');
      return res.sendStatus(404);
    }
    if (
      t.coin_price > 0 &&
      !(await client.query('SELECT 1 FROM user_test_unlocks WHERE telegram_id=$1 AND test_id=$2', [uid, id]))
        .rowCount
    ) {
      await client.query('ROLLBACK');
      return res.status(402).json({ error: 'Avval testni coin bilan oching.' });
    }
    await client.query(
      `UPDATE test_attempts SET status='expired',elapsed_seconds=COALESCE(exam_seconds,$3::integer),submitted_at=started_at+COALESCE(exam_seconds,$3::integer)*interval '1 second'
     WHERE telegram_id=$1 AND test_id=$2 AND status='in_progress' AND started_at+COALESCE(exam_seconds,$3::integer)*interval '1 second'<=clock_timestamp()`,
      [uid, id, t.duration_seconds],
    );
    const {
      rows: [active],
    } = await client.query(
      `SELECT id,started_at,answers,draft_version,exam_seconds,ms_split,ms_work FROM test_attempts
     WHERE telegram_id=$1 AND test_id=$2 AND status='in_progress' ORDER BY started_at DESC LIMIT 1 FOR UPDATE`,
      [uid, id],
    );
    const rule = msTiming(t,Object.keys(t.answer_key).length);
    const split = !!rule?.split && Array.from({length:43},(_,i)=>i+1).every(n=>Object.hasOwn(t.answer_key,n));
    const a =
      active ||
      (
        await client.query(
          'INSERT INTO test_attempts (telegram_id,test_id,started_at,exam_seconds,ms_split) VALUES ($1,$2,clock_timestamp(),$3,$4) RETURNING id,started_at,draft_version,exam_seconds,ms_split',
          [uid, id,rule?.seconds ?? t.duration_seconds,split],
        )
      ).rows[0];
    const {
      rows: [clock],
    } = await client.query('SELECT clock_timestamp() AS now');
    await client.query('COMMIT');
    res.json({
      attempt_id: a.id,
      resumed: Boolean(active),
      started_at: a.started_at,
      duration_seconds: a.exam_seconds ?? t.duration_seconds,
      ms_split: a.ms_split, ms_work: a.ms_work || {},
      remaining_ms: Math.max(0, a.started_at.getTime() + (a.exam_seconds ?? t.duration_seconds) * 1000 - clock.now.getTime()),
      answers: a.answers || {},
      version: a.draft_version,
      questions: questions(t.answer_key,t.title).map(q=>a.ms_split && q.n>=33 && q.n<=35 ? {...q,kind:'matching',letters:'ABCDEF'} : q),
      has_pdf: t.has_pdf,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

const validId = (value) =>
  typeof value === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
app.put('/api/tests/:id/draft', requireUser, async (req, res) => {
  const { attempt_id, answers, version } = req.body || {};
  if (!validId(attempt_id) || !Number.isInteger(version))
    return res.status(400).json({ error: 'Urinish ma’lumoti yetishmaydi.' });
  const args = [attempt_id, req.params.id, String(req.tgUser.id)];
  const {
    rows: [a],
  } = await pool.query(
    `SELECT t.answer_key,t.title,a.ms_split,a.ms_work,a.answers,a.started_at,clock_timestamp() AS db_now FROM test_attempts a JOIN tests t ON t.id=a.test_id
 WHERE a.id=$1 AND a.test_id=$2 AND a.telegram_id=$3`,
    args,
  );
  if (!a) return res.sendStatus(404);
  if (!validAnswers(a.answer_key, answers,a.title))
    return res.status(400).json({ error: 'Javoblar formati noto‘g‘ri.' });
  const {
    rows: [saved],
  } = await pool.query(
    `UPDATE test_attempts a SET answers=$4::jsonb,ms_work=$6::jsonb,draft_version=draft_version+1
 FROM tests t WHERE a.id=$1 AND a.test_id=$2 AND a.telegram_id=$3 AND t.id=a.test_id
 AND a.status='in_progress' AND a.draft_version=$5 AND a.started_at+COALESCE(a.exam_seconds,t.duration_seconds)*interval '1 second'>clock_timestamp()
 RETURNING draft_version`,
    [...args, JSON.stringify(phaseAnswers(a,answers)), version, JSON.stringify(writtenWork(a,req.body.ms_work))],
  );
  if (!saved) {
    // A lost response can cause a repeat of the same already-committed save.
    const retry = await pool.query(
      `SELECT draft_version FROM test_attempts WHERE id=$1 AND test_id=$2 AND telegram_id=$3
   AND answers=$4::jsonb AND draft_version=$5 AND status='in_progress'`,
      [...args, JSON.stringify(answers), version + 1],
    );
    if (retry.rowCount) return res.json({ version: retry.rows[0].draft_version });
    return res.status(409).json({ error: 'Urinish o‘zgardi yoki vaqt tugadi. Testni qayta oching.' });
  }
  res.json({ version: saved.draft_version });
});
app.post('/api/tests/:id/submit', requireUser, async (req, res) => {
  const id = req.params.id,
    uid = String(req.tgUser.id),
    attemptId = req.body?.attempt_id;
  if (!validId(attemptId) || typeof req.body.answers !== 'object')
    return res.status(400).json({ error: 'Test urinish ID yoki javoblar topilmadi.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT telegram_id FROM users WHERE telegram_id=$1 FOR UPDATE', [uid]);
    const q = await client.query(
      `SELECT a.*,t.answer_key,t.title,t.subject,t.duration_seconds,clock_timestamp() AS db_now FROM test_attempts a JOIN tests t ON t.id=a.test_id
      WHERE a.id=$1 AND a.test_id=$2 AND a.telegram_id=$3 FOR UPDATE OF a`,
      [attemptId, id, uid],
    );
    const a = q.rows[0];
    if (!a) {
      await client.query('ROLLBACK');
      return res.sendStatus(404);
    }
    if (a.status === 'completed') {
      const {
        rows: [u],
      } = await client.query('SELECT coins FROM users WHERE telegram_id=$1', [uid]);
      await client.query('COMMIT');
      return res.json({
        ...grade(a.answer_key, a.answers),
        score: a.score,
        total: a.total,
        percent: Number(a.percent),
        elapsed_seconds: a.elapsed_seconds,
        coins_earned: a.coins_earned,
        coins_balance: u.coins,
      });
    }
    if (a.status === 'expired') {
      await client.query('ROLLBACK');
      return res.status(410).json({ error: 'Test vaqti tugagan.' });
    }
    if ((req.body.version ?? 0) !== a.draft_version) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Javoblar yangilangan. Testni qayta oching.' });
    }
    if (!validAnswers(a.answer_key, req.body.answers,a.title)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Javoblar formati noto‘g‘ri.' });
    }
    const elapsed = Math.max(0, Math.floor((a.db_now - a.started_at) / 1000));
    if (elapsed > Number(a.exam_seconds ?? a.duration_seconds) + 120) {
      await client.query(
        "UPDATE test_attempts SET status='expired',submitted_at=NOW(),elapsed_seconds=$1 WHERE id=$2",
        [elapsed, attemptId],
      );
      await client.query('COMMIT');
      return res.status(410).json({ error: 'Test vaqti tugagan.' });
    }
    req.body.answers = phaseAnswers(a,req.body.answers);
    const result = grade(a.answer_key, req.body.answers);
    const percent = result.total ? (result.score / result.total) * 100 : 0;
    const previous = await client.query(
      "SELECT id FROM test_attempts WHERE test_id=$1 AND telegram_id=$2 AND status='completed' LIMIT 1",
      [id, uid],
    );
    const answered = Object.values(req.body.answers)
      .flat()
      .some((x) => x.trim());
    const earned = previous.rowCount || !answered ? 0 : coinsFor(result.score, result.total);
    await client.query(
      `UPDATE test_attempts SET status='completed',submitted_at=NOW(),elapsed_seconds=$1,score=$2,total=$3,percent=$4,coins_earned=$5,answers=$6::jsonb,ms_work=$8::jsonb WHERE id=$7`,
      [elapsed, result.score, result.total, percent, earned, JSON.stringify(req.body.answers), attemptId, JSON.stringify(writtenWork(a,req.body.ms_work))],
    );
    if (earned > 0) {
      await client.query('UPDATE users SET coins=coins+$1 WHERE telegram_id=$2', [earned, uid]);
      await client.query(
        'INSERT INTO coin_ledger (telegram_id,amount,reason,reference_id) VALUES ($1,$2,$3,$4)',
        [uid, earned, 'Test natijasi', attemptId],
      );
    }
    const rank = await client.query(
      `SELECT position FROM (SELECT telegram_id, RANK() OVER (ORDER BY ROUND(AVG(percent),1) DESC, COUNT(*) DESC) AS position
      FROM test_attempts JOIN users USING(telegram_id) WHERE status='completed' AND NOT is_blocked GROUP BY telegram_id) r WHERE telegram_id=$1`,
      [uid],
    );
    const user = await client.query('SELECT coins FROM users WHERE telegram_id=$1', [uid]);
    await client.query('COMMIT');
    const k=kaiserScore(result.score,result.total);
    sendResult(bot,uid,'ms',attemptId,[a.subject+' · '+a.title,
      'To‘g‘ri '+result.score+'/'+result.total+' · Xato yoki bo‘sh '+(result.total-result.score),
      k.score+' ball · '+k.level,
      '+'+earned+' coin · '+Math.floor(elapsed/60)+' daqiqa '+elapsed%60+' soniya'
    ].join('\n'),Number(k.score)>=46);
    res.json({
      ...result,
      percent: Number(percent.toFixed(2)),
      elapsed_seconds: elapsed,
      coins_earned: earned,
      coins_balance: user.rows[0].coins,
      global_rank: rank.rows[0]?.position || null,
    });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});
app.get('/api/leaderboard', requireUser, async (_req, res) => {
  const { rows } =
    await pool.query(`SELECT u.telegram_id,coalesce(u.display_name,u.first_name) first_name,u.username,COUNT(a.id)::int AS tests,
    ROUND(AVG(a.percent),1) AS average_percent,COALESCE(SUM(a.coins_earned),0)::int AS earned
    FROM users u JOIN test_attempts a ON a.telegram_id=u.telegram_id AND a.status='completed'
    WHERE NOT u.is_blocked GROUP BY u.telegram_id ORDER BY average_percent DESC NULLS LAST, tests DESC LIMIT 50`);
  res.json(rows);
});
const certSignature=id=>crypto.createHmac('sha256',SESSION_SECRET).update('practice-certificate:'+id).digest('hex');
app.post('/api/practice-certificate/:attemptId',requireUser,async(req,res)=>{
 const id=req.params.attemptId;if(!validId(id))return res.sendStatus(400);
 const {rows}=await pool.query("SELECT a.id FROM test_attempts a WHERE a.id=$1 AND a.telegram_id=$2 AND a.status='completed'",[id,String(req.tgUser.id)]);
 if(!rows.length)return res.sendStatus(404);
 res.json({url:'/practice-verify.html?id='+id+'&sig='+certSignature(id)});
});
app.get('/api/practice-verify/:attemptId',async(req,res)=>{
 const id=req.params.attemptId,sig=String(req.query.sig||'');if(!validId(id)||!(/^[a-f0-9]{64}$/.test(sig))||!crypto.timingSafeEqual(Buffer.from(sig,'hex'),Buffer.from(certSignature(id),'hex')))return res.sendStatus(404);
 const {rows}=await pool.query("SELECT a.score,a.total,a.submitted_at,t.subject,t.title FROM test_attempts a JOIN tests t ON t.id=a.test_id WHERE a.id=$1 AND a.status='completed'",[id]);
 if(!rows.length)return res.sendStatus(404);res.set('Cache-Control','no-store');res.json(rows[0]);
});
app.get('/api/history', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.id,a.test_id,a.started_at,a.submitted_at,a.elapsed_seconds,a.score,a.total,a.percent,a.coins_earned,
    CASE WHEN a.status='in_progress' AND a.started_at+COALESCE(a.exam_seconds,t.duration_seconds)*interval '1 second'<=NOW() THEN 'expired' ELSE a.status END AS status,t.title,t.subject
    FROM test_attempts a JOIN tests t ON t.id=a.test_id WHERE a.telegram_id=$1 ORDER BY a.started_at DESC LIMIT 100`,
    [String(req.tgUser.id)],
  );
  res.json(rows);
});
app.get('/api/coins', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT amount,reason,created_at FROM coin_ledger WHERE telegram_id=$1 ORDER BY created_at DESC LIMIT 100',
    [String(req.tgUser.id)],
  );
  res.json(rows);
});
app.post('/api/shop/unlock/:id', requireUser, async (req, res) => {
  const uid = String(req.tgUser.id),
    id = req.params.id,
    client = await pool.connect();
  try {
    await client.query('BEGIN');
    const u = await client.query('SELECT coins FROM users WHERE telegram_id=$1 FOR UPDATE', [uid]);
    const t = await client.query(
      'SELECT id,coin_price FROM tests WHERE id=$1 AND is_active=true FOR UPDATE',
      [id],
    );
    if (!t.rowCount) {
      await client.query('ROLLBACK');
      return res.sendStatus(404);
    }
    const price = Number(t.rows[0].coin_price);
    if (price <= 0) {
      await client.query('ROLLBACK');
      return res.json({ ok: true, unlocked: true });
    }
    const already = await client.query(
      'SELECT 1 FROM user_test_unlocks WHERE telegram_id=$1 AND test_id=$2',
      [uid, id],
    );
    if (already.rowCount) {
      await client.query('COMMIT');
      return res.json({ ok: true, unlocked: true });
    }
    if (req.body?.price !== undefined && price !== req.body.price) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Narx o‘zgardi. Testlarni yangilang.' });
    }
    if (Number(u.rows[0].coins) < price) {
      await client.query('ROLLBACK');
      return res.status(402).json({ error: 'Coin yetarli emas.', balance: u.rows[0].coins, price });
    }
    await client.query('UPDATE users SET coins=coins-$1 WHERE telegram_id=$2', [price, uid]);
    await client.query('INSERT INTO user_test_unlocks (telegram_id,test_id) VALUES ($1,$2)', [uid, id]);
    await client.query(
      'INSERT INTO coin_ledger (telegram_id,amount,reason,reference_id) VALUES ($1,$2,$3,$4)',
      [uid, -price, 'Test sotib olindi', String(id)],
    );
    await client.query('COMMIT');
    res.json({ ok: true, unlocked: true });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
});

// Telegram Stars: paket narxlari serverda qat'iy belgilanadi; client summa yubora olmaydi.
app.post('/api/stars/create', requireUser, async (req, res) => {
  if (!bot || !(await sales(pool)))
    return res.status(503).json({ error: 'Stars to‘lovlari hozircha o‘chiq.' });
  if (req.body?.accepted !== true)
    return res.status(400).json({ error: 'Avval xarid shartlarini tasdiqlang.' });
  const pack = STAR_PACKAGES.find((x) => x.id === req.body.package_id);
  if (!pack) return res.status(400).json({ error: 'Coin paketi topilmadi.' });
  const uid = String(req.tgUser.id);
  const payload = `ks_${crypto.randomBytes(18).toString('hex')}`;
  const order = await pool.query(
    'INSERT INTO star_payments (telegram_id,payload,package_id,coins,stars) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [uid, payload, pack.id, pack.coins, pack.stars],
  );
  try {
    const invoice = await bot.api.createInvoiceLink(
      `KAISER ${pack.coins} Coins`,
      `${pack.coins} KAISER Coins xaridi`,
      payload,
      '',
      'XTR',
      [{ label: `${pack.coins} Coins`, amount: pack.stars }],
    );
    res.json({ order_id: order.rows[0].id, invoice_url: invoice, coins: pack.coins, stars: pack.stars });
  } catch (e) {
    await pool.query("UPDATE star_payments SET status='cancelled' WHERE payload=$1 AND status='pending'", [
      payload,
    ]);
    console.error('Stars invoice error', e.error_code);
    res.status(502).json({ error: 'Telegram invoice yaratilmadi. Keyinroq urinib ko‘ring.' });
  }
});

// Admin API: faqat Telegram ID ADMIN_ID bilan kirgan admin ko'ra oladi.
app.get('/api/admin/overview', requireUser, requireAdmin, async (_req, res) => {
  const [u, t, a] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM users'),
    pool.query('SELECT COUNT(*)::int AS count FROM tests WHERE is_active=true'),
    pool.query(
      "SELECT COUNT(*)::int AS count,COALESCE(AVG(percent),0)::numeric(5,1) AS avg FROM test_attempts WHERE status='completed'",
    ),
  ]);
  res.json({
    users: u.rows[0].count,
    tests: t.rows[0].count,
    attempts: a.rows[0].count,
    average: Number(a.rows[0].avg),
  });
});
app.get('/api/admin/attempts', requireUser, requireAdmin, async (_req, res) => {
  const { rows } =
    await pool.query(`SELECT a.id,u.telegram_id,u.first_name,u.username,t.title,a.started_at,a.submitted_at,a.elapsed_seconds,a.score,a.total,a.percent,a.coins_earned,
    CASE WHEN a.status='in_progress' AND a.started_at+COALESCE(a.exam_seconds,t.duration_seconds)*interval '1 second'<=NOW() THEN 'expired' ELSE a.status END AS status
    FROM test_attempts a JOIN users u ON u.telegram_id=a.telegram_id JOIN tests t ON t.id=a.test_id ORDER BY a.started_at DESC LIMIT 1000`);
  res.json(rows);
});
platform({
  msTiming,
  app,
  pool,
  requireUser,
  requireAdmin,
  ADMIN_ID,
  makeSession,
  botReady: () => Boolean(bot),
  getBot: () => bot,
  packages: STAR_PACKAGES,
});
activityRoutes({app,pool,auth:activityAuth,requireUser,requireAdmin});
helpRoutes({app,pool,requireUser,requireAdmin,getBot:()=>bot});
prizeRoutes({app,pool,requireUser,requireAdmin,ADMIN_ID,getBot:()=>bot});
gamesRoutes({app,pool,requireUser});
satRoutes({app,pool,requireUser,getBot:()=>bot});
officialSatRoutes({app,pool,requireUser,getBot:()=>bot});
aiRoutes({app,pool,requireUser,requireAdmin});
app.use((err, _req, res, _next) => {
  if (err.httpCode) return res.status(err.httpCode).json({ error: err.message });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Fayl juda katta.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Noto‘g‘ri so‘rov.' });
  console.error('KAISER API', err.code || err.name);
  res.status(500).json({ error: 'Server xatosi. Loglarni tekshiring.' });
});

await migrate();
await upgrade(pool);
{
  const [title,html,key,notes]=JSON.parse(fs.readFileSync(new URL('./passage-rz19.json',import.meta.url),'utf8'));
  const added=await pool.query(`INSERT INTO tests(title,subject,duration_seconds,coin_price,answer_key,ielts_section,ielts_kind,ielts_html,ielts_key,ielts_explanations)
    SELECT $1::text,'IELTS',1200,0,'{}'::jsonb,'p3','reading',$2,$3::jsonb,$4::jsonb
    WHERE NOT EXISTS (SELECT 1 FROM tests WHERE lower(title)=lower($1::text) AND ielts_section='p3')`,
    [title,html,JSON.stringify(key),JSON.stringify(notes)]);
  console.log('Reading Zone P3 RZ19 inserted:',added.rowCount);
}
await installPrizes(pool);
await installHelp(pool);
await installActivity(pool);
await upgradeGames(pool);
await upgradeSat(pool);
await upgradeOfficialSat(pool);
await upgradeAi(pool);
const msSummary = await pool.query(`SELECT subject,title, pdf_data IS NOT NULL AS pdf, (SELECT count(*) FROM jsonb_object_keys(answer_key)) AS n, (SELECT count(*) FROM generate_series(1,45) AS g(i) WHERE answer_key ? (i::text)) AS numbered, NOT (answer_key ?| ARRAY['44','45']) AS upto43 FROM tests WHERE is_active AND ielts_section IS NULL AND jsonb_typeof(answer_key)='object'`);
const msCounts = {};
for (const row of msSummary.rows) {
  const timing=msTiming(row,Number(row.n));
  if(timing) {
    const key=timing.split?'100+80':String(timing.seconds/60);
    msCounts[key]=(msCounts[key]||0)+1;
  }
}
console.log('MS timing groups',JSON.stringify(msCounts));

// Count only contiguous, PDF-backed exam sets, without recording answer keys or user data.
const msCoverage = {};
for (const row of msSummary.rows) {
  const subject = row.subject.trim().toLowerCase();
  if (!['matematika','tarix','kimyo','biologiya','fizika','ona tili va adabiyot','geografiya','ingliz tili'].includes(subject)) continue;
  const stats = msCoverage[subject] ??= {active:0, pdf45:0, pdf43:0};
  stats.active++;
  if (row.pdf && +row.n===45 && +row.numbered===45) stats.pdf45++;
  if (row.pdf && row.upto43 && +row.n===43 && +row.numbered===43) stats.pdf43++;
}
console.log('MS catalog coverage', JSON.stringify(msCoverage));
const mathNumbers=msSummary.rows.filter(r=>r.pdf && +r.n===45 && +r.numbered===45 && /^MS ORIGINAL TEST-[0-9]+/i.test(r.title)).map(r=>Number(r.title.match(/[0-9]+/)[0])).sort((a,b)=>a-b);
console.log('MS numbered sets',JSON.stringify(mathNumbers));
let bot;
if (TOKEN) {
  bot = new Bot(TOKEN);
  registerActivity(bot,pool);
  void resolveInbox(pool,bot.api,ADMIN_ID).then(id=>console.log('Prize inbox status',id?(id===ADMIN_ID?'verified admin':'verified recipient'):'start required')).catch(()=>console.warn('Prize inbox status unavailable'));
  let pendingTestId = null;
  bot.on('pre_checkout_query', async (ctx) => {
    const allowed = await checkout(pool, ctx.preCheckoutQuery);
    return ctx.answerPreCheckoutQuery(
      allowed,
      allowed ? {} : { error_message: 'Xarid eskirgan yoki to‘lovlar o‘chiq. Do‘konni yangilang.' },
    );
  });
  bot.on('message:successful_payment', async (ctx) => {
    const order = await settle(pool, ctx.from.id, ctx.msg.successful_payment);
    if(order){
      void resolveInbox(pool,bot.api,ADMIN_ID).then(recipient=>{
        if(recipient===ADMIN_ID)return bot.api.sendMessage(recipient,
          '⭐ KAISER · Xarid #'+order.id+'\nBot balansiga '+ctx.msg.successful_payment.total_amount+
          ' ⭐ tushdi. Xaridorga '+order.coins+' coin berildi.');
      }).catch(()=>console.warn('Sale notice failed',order.id));
    }
    if (order)
      await ctx.reply(`Xarid #${order.id} tasdiqlandi. +${order.coins} coin. Yordam uchun /paysupport`);
  });
  bot.on('message:refunded_payment', (ctx) => refund(pool, ctx.msg.refunded_payment));
  const admin = (ctx) => ctx.chat?.type === 'private' && ADMIN_ID && String(ctx.from?.id) === ADMIN_ID;
  registerBalance(bot,pool,admin);
  registerHelp(bot,pool,ADMIN_ID,WEBAPP_URL,kaiserScore);
  void liveStars(bot).then(r=>console.log('Stars balance API',r?'available':'unavailable'));
  bot.command('admin', async (ctx) => {
    if (!admin(ctx)) return;
    await saveUser(ctx.from);
    const link = new URL('/admin/', WEBAPP_URL).href;
    return ctx.reply('KAISER boshqaruv paneli. /balance — botning Stars balansi. Kompyuterda kirish uchun /code yuboring.', {
      reply_markup: new InlineKeyboard().webApp('Admin panelni ochish', link),
    });
  });
  bot.command('code', async (ctx) => {
    if (!admin(ctx)) return;
    await saveUser(ctx.from);
    const code = await accessCode(pool, ADMIN_ID);
    return ctx.reply(
      `Faqat o‘zingiz uchun. Kodni hech kimga bermang. 5 daqiqa, bir marta ishlaydi.\n<code>${code}</code>`,
      { parse_mode: 'HTML', protect_content: true },
    );
  });
  bot.command(['privacy','security'], ctx => ctx.reply('KAISER maxfiylik va xavfsizlik siyosati. Ma’lumotlaringiz qanday ishlatilishi va huquqlaringiz haqida o‘qing.', {
    reply_markup: new InlineKeyboard().url('Maxfiylik va xavfsizlik siyosati', new URL('/privacy.html', WEBAPP_URL).href)
  }));
  bot.command('terms', (ctx) =>
    ctx.reply(
      'Coin testlar va admin tasdiqlaydigan sovrinlar uchun. Sovrinlar budjetga bog‘liq. Pulga aylantirilmaydi. Narx Stars hisobida ko‘rsatiladi. To‘lov tasdiqlangach coin beriladi. Xarid yoki pulni qaytarish haqida savol bo‘lsa /paysupport orqali yozing.',
    ),
  );
  bot.command('paysupport', async (ctx) => {
    if (ctx.chat.type !== 'private') return;
    if (!ctx.match)
      return ctx.reply(
        'Xarid raqami va muammoni bir xabarda yuboring. Masalan /paysupport #23 coin kelmadi. Parol yoki kod yubormang.',
      );
    return receiveHelp(ctx,pool,ADMIN_ID,WEBAPP_URL,ctx.match);
  });
  bot.callbackQuery('check_subscription', async ctx => {
    if (!(await hasRequiredSubscription(ctx.from.id))) return ctx.answerCallbackQuery({text:'Obuna tasdiqlanmadi. @xasanov_team kanaliga obuna bo‘ling.',show_alert:true});
    await ctx.answerCallbackQuery({text:'Obuna tasdiqlandi!'});
    const kb = WEBAPP_URL.startsWith('https://') ? new InlineKeyboard().webApp('KAISER platformasini ochish', WEBAPP_URL).row().url('KAISER Help · @mansurov1c09','https://t.me/mansurov1c09') : undefined;
    await ctx.reply('✅ Obuna tasdiqlandi! KAISER platformasiga xush kelibsiz.', {reply_markup:kb});
  });
  async function syncOpenMenu(chatId) {
    if (!WEBAPP_URL.startsWith('https://')) return;
    const scope = chatId == null ? {} : { chat_id: chatId };
    const target = new URL(WEBAPP_URL);
    const menu_button = { type: 'web_app', text: 'Open', web_app: { url: target.href } };
    const matches = button => button.type === 'web_app' && button.text === 'Open' && new URL(button.web_app.url).href === target.href;
    try {
      const old = await bot.api.raw.getChatMenuButton(scope);
      if (matches(old)) {
        if (chatId == null) console.log('Open menu already verified');
        return;
      }
      await bot.api.raw.setChatMenuButton({ ...scope, menu_button });
      for (const delay of [500, 2000, 5000, 15000, 30000]) {
        await new Promise(resolve => setTimeout(resolve, delay));
        const current = await bot.api.raw.getChatMenuButton(scope);
        if (matches(current)) break;
        if (chatId == null && current.web_app) {
          const actual = new URL(current.web_app.url);
          console.warn('Open menu returned', actual.origin === target.origin, actual.search.length, target.search.length, actual.pathname === target.pathname, actual.search === target.search, actual.hash === target.hash, current.text === 'Open');
        }
        if (delay === 30000) throw new Error('Menu mismatch');
      }
      if (chatId == null) console.log('Open menu updated and verified');
    } catch (err) {
      console.warn('Open menu sync failed', err.error_code || err.name, err.stack?.split('\n')[1]?.match(/server\.js:\d+/)?.[0]);
    }
  }
  bot.command('start', async (ctx) => {
    if(await linkInbox(ctx,pool)){
      const {rows}=await pool.query("SELECT count(*) AS n FROM prize_orders WHERE state='pending'");
      await ctx.reply('✅ KAISER sovrin xabarnomalari shu akkauntga ulangan. Kutilayotgan so‘rovlar soni — '+rows[0].n);
      if(ctx.match==='prizes')return;
    }else if(ctx.match==='prizes' && ctx.chat.type==='private'){
      return ctx.reply('Bu akkaunt sovrin xabarnomalari uchun tasdiqlanmadi.');
    }
    if (ctx.chat.type === 'private') void syncOpenMenu(ctx.chat.id);
    if (!(await hasRequiredSubscription(ctx.from.id))) return ctx.reply('🔒 ' + SUBSCRIPTION_ERROR, {reply_markup:subscriptionKeyboard().row().url('Maxfiylik siyosati', new URL('/privacy.html', WEBAPP_URL).href).row().url('KAISER Help','https://t.me/mansurov1c09')});
    const kb = WEBAPP_URL.startsWith('https://')
      ? new InlineKeyboard().webApp('KAISER platformasini ochish', WEBAPP_URL).row().url('KAISER Help · @mansurov1c09','https://t.me/mansurov1c09')
      : undefined;
    await ctx.reply(
      admin(ctx)
        ? 'KAISER Admin. /admin — boshqaruv paneli. PDF test yuborishingiz mumkin. Caption: Test nomi | Fan. Keyin javoblar kalitini yuboring. /stats — statistika.'
        : 'KAISER test platformasiga xush kelibsiz. Ilovani ochish uchun tugmani bosing.',
      { reply_markup: kb },
    );
  });
  bot.command('id', async (ctx) => {
    if (ctx.chat.type === 'private') await ctx.reply('Telegram ID: ' + ctx.from.id);
  });
  bot.command('stats', async (ctx) => {
    if (!admin(ctx)) return;
    const r = await pool.query(
      "SELECT (SELECT COUNT(*) FROM users)::int users,(SELECT COUNT(*) FROM tests WHERE is_active)::int tests,(SELECT COUNT(*) FROM test_attempts WHERE status='completed')::int attempts",
    );
    await ctx.reply(
      `Foydalanuvchilar: ${r.rows[0].users}\nTestlar: ${r.rows[0].tests}\nYakunlangan urinishlar: ${r.rows[0].attempts}`,
    );
  });
  bot.on('message:document', async (ctx) => {
    if (!admin(ctx)) return;
    const doc = ctx.msg.document;
    if (doc.mime_type !== 'application/pdf') return ctx.reply('Faqat PDF yuboring.');
    const caption = ctx.msg.caption || 'Yangi test | Matematika';
    const [title, subject = 'Matematika'] = caption.split('|').map((x) => x.trim());
    const file = await ctx.api.getFile(doc.file_id);
    const response = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`);
    if (!response.ok) return ctx.reply('PDF yuklab olinmadi.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.subarray(0, 5).toString() !== '%PDF-') return ctx.reply('PDF faylni tekshiring.');
    if (bytes.length > 15 * 1024 * 1024) return ctx.reply('PDF 15 MB dan kichik bo‘lishi kerak.');
    const r = await pool.query(
      'INSERT INTO tests (title,subject,pdf_data,pdf_name,answer_key) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [title, subject, bytes, doc.file_name || 'test.pdf', JSON.stringify({})],
    );
    pendingTestId = r.rows[0].id;
    await ctx.reply(`Test #${r.rows[0].id} saqlandi. Endi javoblar kalitini yuboring (masalan 1. A).`);
  });
  bot.on('message:text', async (ctx) => {
    if (!admin(ctx) || !pendingTestId) return;
    const key = parseKey(ctx.msg.text);
    if (!Object.keys(key).length) return ctx.reply('Javob kaliti tushunilmadi. Masalan: 1. A');
    await pool.query('UPDATE tests SET answer_key=$1 WHERE id=$2', [JSON.stringify(key), pendingTestId]);
    await ctx.reply(`Javoblar kaliti saqlandi. Test #${pendingTestId} tayyor.`);
    pendingTestId = null;
  });
  bot.catch(() => console.error('Bot xatosi.'));
  if (process.env.BOT_WEBHOOK === 'true') {
    try {
      await connectWebhook({
        app,
        bot,
        webUrl: WEBAPP_URL,
        username: BOT_USERNAME,
        sessionSecret: SESSION_SECRET,
      });
      console.log('Telegram webhook ulandi.');
      void syncOpenMenu();
    } catch (error) {
      console.error('Telegram webhook ulanmadi:', webhookFailure(error));
      process.exit(1);
    }
  } else if (process.env.BOT_POLLING !== 'false') {
    void syncOpenMenu();
    bot.start().catch(() => console.error('Botni ishga tushirib bo‘lmadi.'));
  }
} else console.warn('BOT_TOKEN yo‘q: web server ishlaydi, Telegram bot o‘chiq.');

if(bot&&(process.env.BOT_WEBHOOK==='true'||process.env.BOT_POLLING!=='false'))scheduleActivity(bot,pool,WEBAPP_URL);
app.listen(PORT, () => console.log(`KAISER 2.2: http://localhost:${PORT}`));



