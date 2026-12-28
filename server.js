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
{
  const [title,html,key,notes]=["The Changing Face of Farming in the Canterbury Region of New Zealand", "<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>Reading Zone • The Changing Face of Farming in the Canterbury Region of New Zealand</title>\n<style>\n*{box-sizing:border-box}body{margin:0;color:#10254a;background:#f0f4fa;font:16px/1.55 system-ui}header,footer,nav{display:flex;align-items:center;gap:10px;padding:8px 3%;background:white}header{height:68px;border-bottom:1px solid #ccd6e3}img{width:52px;border-radius:12px}strong{margin-left:auto;font:700 21px monospace}main{height:calc(100dvh - 132px);display:grid;grid-template-columns:1fr 1fr;gap:2px}article,section{background:white;padding:12px clamp(16px,3vw,52px) 64px;overflow:auto}p{font:19px/1.74 Georgia}h1{line-height:1.12;letter-spacing:-1px}h3,small{color:#b82c19}label,aside{display:block;border-radius:10px;padding:9px;margin:5px 0;background:#f2f6fb}label{cursor:pointer}label:has(:checked),.good{background:#dbf6ef;color:#085749}fieldset{border:0;padding:16px 0;border-bottom:1px solid #ced8e5;margin:0;min-width:0}legend{padding-top:16px;font-weight:650}button,input{font:inherit;accent-color:#143d86}button{background:#102e64;color:white;cursor:pointer;padding:10px 16px;border:0;border-radius:10px}nav{padding:0;overflow:auto;flex:1}nav button{background:#edf2fa;color:#123;padding:8px;min-width:38px}footer{height:64px;border-top:1px solid #ccd6e3}dialog{border:0;border-radius:20px;width:min(420px,94%);padding:28px;color:inherit}dialog::backdrop{background:#071937ec}dialog img{width:92px}form input,form button{width:100%;padding:13px;margin-top:10px;border-radius:9px;border:1px solid #bbb}#who{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.bad{background:#ffede6;color:#963224}#result.show{background:#103363;color:white;padding:16px;border-radius:12px}small{font-weight:bold;letter-spacing:1px}@media(max-width:760px){main{grid-template-columns:100%;grid-template-rows:42% 58%}p{font-size:17px}h1{font-size:25px}header{font-size:13px}strong{font-size:17px}}\n</style><header><img alt=\"Reading Zone\" src=\"data:image/webp;base64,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\"><b>READING ZONE</b><span id=who></span><strong id=clock>20:00</strong></header><main><article><small>ACADEMIC READING / PASSAGE 2</small><h1>The Changing Face of Farming in the Canterbury Region of New Zealand</h1><p><b>A</b> The landscape of the rural Canterbury plains in the South Island of New Zealand has been changing since Europeans first arrived in the country some 200 years ago, but in recent decades the speed of change has increased dramatically. Today it is terms such as 'mechanisation' 'intensification' and 'conversion' that you'll hear on a typical farm. Modern agriculture's rhythms are urgent, its scale corporate. Driving across the Canterbury plains today, there are futuristic grain research stations and slick billboards promoting harvest-boosting technologies.</p><p><b>B</b> Local farmer Graham Robertson has both observed and participated in the reinvention of Canterbury agriculture. 'The list of changes is as long as your arm,' says Robertson. 'We used to grow one crop, but today we've got a huge variety including grass seeds, clover seeds, seeds for American golf courses, legumes ... One reason is that the big seed companies located in areas of the Northern Hemisphere want to diversify, and because Canterbury is in the Southern Hemisphere, we can grow crops out of season, and have proved ourselves at producing the quality they demand.' He does not lament the vanishing rural world, however. 'I admire the technology,' says Robertson. 'One complaint was that this new approach would likely result in a dust bowl. But good management practices have meant the soil isn't blowing away after all.'</p><p><b>C</b> Today, it's not plant pests and disease that are the problem, but shortage of water caused by the new popularity of dairy farming. Mid-Canterbury farmer Richard Johnson is a case in point. He converted from growing crops to dairy farming five years ago, because he could see himself getting left behind by neighbours who'd made the switch. He says, 'We thought, if we don't go through this process, eventually we are going to get taken over.' Water, which they found by boring 60 metres below the ground, is essential for the green grass needed by dairy cows. The crucial piece of equipment on the farm has become the high-tech mechanical irrigation system. Soil moisture monitors in the earth beneath each irrigation station signal exactly when they need to turn the water pumps on. 'Public perception is that this water is being wasted,' says Johnson. 'But farmers think long and hard before they turn the irrigation on, because it's expensive.'</p><p><b>D</b> Murray Rogers, who heads the South Canterbury Water Trust, says that the unrestricted taking of water from local rivers has to be reconsidered. 'Reduced flow in the rivers means less dilution of pollutants and so we've been getting more toxic algal blooms,' says Rogers. He insists that the only long-term solution is for local government to take control of how much water farmers may take. Another critic is ecologist Colin Meurk, who argues that dairying has caused serious damage to Canterbury's biodiversity, waterways and indigenous ecosystems. He conducted a survey and found that precious little native habitat has survived - in terms of biodiversity Canterbury is 'one of the most diminished parts of the country'. However, Keith Woodford, professor of farm management at Lincoln University, doesn't accept that dairying is responsible for this problem with biodiversity. 'Much of the degradation you see in lowland areas is actually the result of practices going back to the 1960s,' he says, emphasising that modern farming techniques are not at fault.</p><p><b>E</b> What is not in dispute is the extent to which the region has been transformed. In the 1980s, the rural Canterbury town of Ashburton was often deserted but today you will find a bustling community. Whereas the surrounding land was once known as 'sheep country', today there's no question that the increasing popularity of dairy production has been the single greatest contributor to the region's newfound prosperity. However, the reversal of fortunes for rural Canterbury has other causes as well. In recent decades a significant portion of land has been given over to a relatively new industry: the production of wine, which has taken off in Canterbury and many other parts of the country. In addition, Canterbury's natural beauty has meant tourism has contributed to its prosperity for decades; and visitor numbers today are so high that the region's once quiet rural roads have never been so congested. Another important change is that more than 100,000 hectares of rural Canterbury are now divided into small blocks of land, tended by the so-called lifestylers - people who once lived in urban areas but have come to enjoy the rural culture and keep a few animals, though they usually have another source of income to support themselves.</p><p><b>F</b> But with the transformation have come new stresses. Farmers whose families have been here for generations, and who are focused on the production of crops, don't necessarily relate well to these recent arrivals, with disputes arising over such issues as the intensification of farming and the heavy dependence on chemicals. The social mix is made even more complex because the modern rural workforce, once made up entirely of locals, is increasingly reliant on migrants who are brought in at harvest time, introducing a cosmopolitan element to Canterbury, at least for a few months of the year. With so many competing interests and so much disagreement about the best way forward, what happens next is anyone's guess.</p></article><section id=panel><div id=result></div><h3>Questions 14–17</h3>Which paragraph contains the following information? Choose A–F.<fieldset id=f14><legend>14. an explanation of how water is distributed to plants in the right quantities</legend><label style=\"display:inline-block\"><input type=radio name=q14 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q14 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q14 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q14 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q14 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q14 value=F> F</label></fieldset><fieldset id=f15><legend>15. some examples of current expressions used by Canterbury farmers</legend><label style=\"display:inline-block\"><input type=radio name=q15 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q15 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q15 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q15 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q15 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q15 value=F> F</label></fieldset><fieldset id=f16><legend>16. an argument for increased regulation of agriculture in Canterbury</legend><label style=\"display:inline-block\"><input type=radio name=q16 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q16 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q16 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q16 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q16 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q16 value=F> F</label></fieldset><fieldset id=f17><legend>17. a reference to an agricultural advantage Canterbury has over another part of the world</legend><label style=\"display:inline-block\"><input type=radio name=q17 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q17 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q17 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q17 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q17 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q17 value=F> F</label></fieldset><h3>Questions 18–21</h3>Match each statement with a person. You may use any letter more than once.<p>A · Graham Robertson<br>B · Richard Johnson<br>C · Murray Rogers<br>D · Colin Meurk<br>E · Keith Woodford</p><fieldset id=f18><legend>18. We changed our farm because of what people around us were doing.</legend><label style=\"display:inline-block\"><input type=radio name=q18 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q18 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q18 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q18 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q18 value=E> E</label></fieldset><fieldset id=f19><legend>19. Today's problems with biodiversity have older origins than people realise.</legend><label style=\"display:inline-block\"><input type=radio name=q19 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q19 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q19 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q19 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q19 value=E> E</label></fieldset><fieldset id=f20><legend>20. Farmers are more cautious about water use than non-farmers realise.</legend><label style=\"display:inline-block\"><input type=radio name=q20 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q20 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q20 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q20 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q20 value=E> E</label></fieldset><fieldset id=f21><legend>21. The number of naturally occurring species has been seriously reduced by modern farming.</legend><label style=\"display:inline-block\"><input type=radio name=q21 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q21 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q21 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q21 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q21 value=E> E</label></fieldset><h3>Questions 22–26</h3>Choose <b>ONE WORD ONLY</b> from the passage for each answer.<h3>The changing population of Ashburton</h3>The Canterbury town of Ashburton is thriving thanks in large part to wealth created by the dairy farming industry, which has replaced the more traditional farming of sheep. However, other factors have also been involved such as the success of the <span id=f22><b>22</b> <input type=text aria-label=\"Question 22\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q22></span> industry in recent years. For a long time, <span id=f23><b>23</b> <input type=text aria-label=\"Question 23\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q23></span> has brought wealth to the region, and today the industry is so successful that traffic is becoming a problem. The social make-up of Canterbury has also been affected by a group known as <span id=f24><b>24</b> <input type=text aria-label=\"Question 24\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q24></span> who have moved out from the city. Disagreements between these newcomers and established farmers sometimes occur when it comes to the use of <span id=f25><b>25</b> <input type=text aria-label=\"Question 25\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q25></span> on crops. This social diversity is increased when <span id=f26><b>26</b> <input type=text aria-label=\"Question 26\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q26></span> are temporarily employed to work on farms.</section></main><footer><nav id=nums></nav><button id=finish>Finish</button></footer><dialog id=check><h2>Submit answers?</h2><div id=count></div><br><button onclick=\"check.close()\">Continue</button> <button onclick=\"done()\">Submit</button></dialog><script>\nlet deadline,interval,ended=false;\nfunction start(){deadline=Date.now()+1200000;interval=setInterval(()=>{let t=Math.max(0,Math.ceil((deadline-Date.now())/1000));clock.textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');if(!t)done()},250)}\nfor(let i=14;i<=26;i++){let b=document.createElement('button');b.textContent=i;nums.append(b);let f=document.getElementById('f'+i);b.onclick=()=>panel.scrollTop+=f.getBoundingClientRect().top-panel.getBoundingClientRect().top;f.oninput=()=>b.className=f.querySelector(':checked')||f.querySelector('input').value.trim()?'good':''}\nfinish.onclick=()=>{count.textContent=[...panel.querySelectorAll(':checked,input[type=text]')].filter(x=>x.value.trim()).length+' of 13 answered';check.showModal()}\nfunction done(){if(ended)return;ended=true;clearInterval(interval);check.close();finish.disabled=true;document.querySelectorAll('input').forEach(x=>x.disabled=true);panel.scrollTop=0;result.textContent='Completed · Check your results in KAISER';result.className='show'}\nstart()</script></html>", {"q14": ["C"], "q15": ["A"], "q16": ["D"], "q17": ["B"], "q18": ["B"], "q19": ["E"], "q20": ["B"], "q21": ["D"], "q22": ["wine"], "q23": ["tourism"], "q24": ["lifestylers"], "q25": ["chemicals"], "q26": ["migrants"]}, {"q14": "C · Soil monitors signal when to start irrigation.", "q15": "A · Mechanisation and conversion are common terms.", "q16": "D · Rogers wants government limits on water extraction.", "q17": "B · Canterbury can supply seeds in the northern off-season.", "q18": "C · Johnson followed his neighbours into dairy farming.", "q19": "D · Woodford traces the damage to the 1960s.", "q20": "C · Johnson says the cost makes farmers think twice.", "q21": "D · Meurk found little native habitat left.", "q22": "E · Wine production has recently taken off.", "q23": "E · Visitors have brought income for decades.", "q24": "E · Former city residents keep small rural plots.", "q25": "F · Farmers disagree about chemical use.", "q26": "F · Migrants join the workforce at harvest time."}];
  const added=await pool.query(`INSERT INTO tests(title,subject,duration_seconds,coin_price,answer_key,ielts_section,ielts_kind,ielts_html,ielts_key,ielts_explanations)
    SELECT $1::text,'IELTS',1200,0,'{}'::jsonb,'p2','reading',$2,$3::jsonb,$4::jsonb
    WHERE NOT EXISTS (SELECT 1 FROM tests WHERE lower(title)=lower($1::text) AND ielts_section='p2')`,
    [title,html,JSON.stringify(key),JSON.stringify(notes)]);
  console.log('Reading Zone P2 RZ20 inserted:',added.rowCount);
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




if(bot)void (async()=>{
 const {InputFile}=await import('grammy');
 const chat=await bot.api.getChat('@ReadingCD');
 if(chat.type!=='channel'||chat.username?.toLowerCase()!=='readingcd')throw Error('channel mismatch');
 const member=await bot.api.getChatMember(chat.id,(await bot.api.getMe()).id);
 if(!member.can_post_messages){console.log('RCD permission',member.status);return}
 await pool.query('CREATE TABLE IF NOT EXISTS reading_channel_posts (caption text PRIMARY KEY, message_id bigint)');
 for(const [caption,name,html] of [["Passage 3: Reading in a Whole New Way","Passage_3_Reading_in_a_Whole_New_Way.html","<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>Reading Zone • Reading in a whole new way</title>\n<style>\n*{box-sizing:border-box}body{margin:0;color:#10254a;background:#f0f4fa;font:16px/1.55 system-ui}header,footer,nav{display:flex;align-items:center;gap:10px;padding:8px 3%;background:white}header{height:68px;border-bottom:1px solid #ccd6e3}img{width:52px;border-radius:12px}strong{margin-left:auto;font:700 21px monospace}main{height:calc(100dvh - 132px);display:grid;grid-template-columns:1fr 1fr;gap:2px}article,section{background:white;padding:12px clamp(16px,3vw,52px) 64px;overflow:auto}p{font:19px/1.74 Georgia}h1{line-height:1.12;letter-spacing:-1px}h3,small{color:#b82c19}label,aside{display:block;border-radius:10px;padding:9px;margin:5px 0;background:#f2f6fb}label{cursor:pointer}label:has(:checked),.good{background:#dbf6ef;color:#085749}fieldset{border:0;padding:16px 0;border-bottom:1px solid #ced8e5;margin:0;min-width:0}legend{padding-top:16px;font-weight:650}button,input{font:inherit;accent-color:#143d86}button{background:#102e64;color:white;cursor:pointer;padding:10px 16px;border:0;border-radius:10px}nav{padding:0;overflow:auto;flex:1}nav button{background:#edf2fa;color:#123;padding:8px;min-width:38px}footer{height:64px;border-top:1px solid #ccd6e3}dialog{border:0;border-radius:20px;width:min(420px,94%);padding:28px;color:inherit}dialog::backdrop{background:#071937ec}dialog img{width:92px}form input,form button{width:100%;padding:13px;margin-top:10px;border-radius:9px;border:1px solid #bbb}#who{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.bad{background:#ffede6;color:#963224}#result.show{background:#103363;color:white;padding:16px;border-radius:12px}small{font-weight:bold;letter-spacing:1px}@media(max-width:760px){main{grid-template-columns:100%;grid-template-rows:42% 58%}p{font-size:17px}h1{font-size:25px}header{font-size:13px}strong{font-size:17px}}\n</style><header><img alt=\"Reading Zone\" src=\"data:image/webp;base64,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\"><b>READING ZONE</b><span id=who></span><strong id=clock>20:00</strong></header><main><article><small>ACADEMIC READING / PASSAGE 3</small><h1>Reading in a whole new way</h1><p>[1] Reading and writing, like all technologies, are constantly changing. In ancient times, authors often dictated their books. Dictation sounded like an uninterrupted series of words, so scribes wrote these down in one long continuous string, justastheyoccurinspeech. For this reason, text was written without spaces between words until the 11th century.</p><p>[2] This continuous script made books hard to read, so only a few people were accomplished at reading them aloud to others. Being able to read silently to yourself was considered an amazing talent; writing was an even rarer skill. In fact, in 15th-century Europe, only one in 20 adult males could write.</p><p>[3] After Gutenberg’s invention of the printing press in about 1440, mass-produced books changed the way people read and wrote. The technology of printing increased the number of words available, and more types of media, such as newspapers and magazines, broadened what was written about. Authors no longer had to produce scholarly works, as was common until then, but could write, for example, inexpensive, heart-rending love stories or publish autobiographies, even if they were unknown.</p><p>In time, the power of the written word gave birth to the idea of authority and expertise. Laws were compiled into official documents, contracts were written down and nothing was valid unless it was in this form. Painting, music, architecture, dance were all important, but the heartbeat of many cultures was the turning pages of a book. By the early 19th century, public libraries had been built in many cities.</p><p>[4] Today, words are migrating from paper to computers, phones, laptops and game consoles. Some 4.5 billion digital screens illuminate our lives. Letters are no longer fixed in black ink on paper, but flitter on a glass surface in a rainbow of colors as fast as our eyes can blink. Screens fill our pockets, briefcases, cars, living-room walls and the sides of buildings. They sit in front of us when we work - regardless of what we do. And of course, these newly ubiquitous screens have changed how we read and write.</p><p>[5] The first screens that overtook culture, several decades ago - the big, fat, warm tubes of television - reduced the time we spent reading to such an extent that it seemed as if reading and writing were over. Educators and parents worried deeply that the TV generation would be unable to write. But the interconnected, cool, thin displays of computer screens launched an epidemic of writing that continues to swell. As a consequence, the amount of time people spend reading has almost tripled since 1980. By 2008, the World Wide Web contained more than a trillion pages, and that total grows rapidly every day.</p><p>[6] But it is not book reading or newspaper reading, it is screen reading. Screens are always on, and, unlike books, we never stop staring at them. This new platform is very visual, and it is gradually merging words with moving images. You might think of this new medium as books we watch, or television we read. We also use screens to present data, and this encourages numeracy: visualising data and reading charts, looking at pictures and symbols are all part of this new literacy.</p><p>[7] Screens engage our bodies, too. The most we may do while reading a book is to flip the pages or turn over a corner, but when we use a screen, we interact with what we see. In the futuristic movie Minority Report, the main character stands in front of a screen and hunts through huge amounts of information as if conducting an orchestra. Just as it seemed strange five centuries ago to see someone read silently, in the future it will seem strange to read without moving your body.</p><p>[8] In addition, screens encourage more utilitarian (practical) thinking. A new idea or unfamiliar fact will cause a reflex to do something: to research a word, to question your screen ‘friends’ for their opinions or to find alternative views. Book reading strengthened our analytical skills, encouraging us to think carefully about how we feel. Screen reading, on the other hand, encourages quick responses, associating this idea with another, equipping us to deal with the thousands of new thoughts expressed every day. For example, we review a movie for our friends while we watch it; we read the owner’s manual of a device we see in a shop before we purchase it, rather than after we get home and discover that it can’t do what we need it to do.</p><p>[9] Screens provoke action instead of persuasion. Propaganda is less effective, and false information is hard to deliver in a world of screens because while misinformation travels fast, corrections do, too. On a screen, it is often easier to correct a falsehood than to tell one in the first place. Wikipedia works so well because it removes an error in a single click. In books, we find a revealed truth; on the screen, we assemble our own truth from pieces. What is more, a screen can reveal the inner nature of things. Waving the camera eye of a smartphone over the bar code of a manufactured product reveals its price, origins and even relevant comments by other owners. It is as if the screen displays the object’s intangible essence. A popular children’s toy (Webkinz) instills stuffed animals with a virtual character that is ‘hidden’ inside; a screen enables children to play with this inner character online in a virtual world.</p><p>[10] In the near future, screens will be the first place we’ll look for answers, for friends, for news, for meaning, for our sense of who we are and who we can be.</p><small>Source PDF · @jasurbekisaev</small></article><section id=panel><div id=result></div><h3>Questions 1–5</h3>Choose the correct letter, A–D.<fieldset id=f1><legend>1. What does the writer say about dictation?</legend><label><input type=radio name=q1 value=\"A\"> A It helped people learn to read.</label><label><input type=radio name=q1 value=\"B\"> B It affected the way people wrote.</label><label><input type=radio name=q1 value=\"C\"> C It was not used until the 11th century.</label><label><input type=radio name=q1 value=\"D\"> D It was used mainly for correspondence.</label></fieldset><fieldset id=f2><legend>2. According to the writer, what changed after the invention of the printing press?</legend><label><input type=radio name=q2 value=\"A\"> A Romance became more popular than serious fiction.</label><label><input type=radio name=q2 value=\"B\"> B Newspapers became more popular than books.</label><label><input type=radio name=q2 value=\"C\"> C Readers asked for more autobiographies.</label><label><input type=radio name=q2 value=\"D\"> D Authors had a wider choice of topics.</label></fieldset><fieldset id=f3><legend>3. In the third paragraph, the writer focuses on the</legend><label><input type=radio name=q3 value=\"A\"> A legal concerns of authors.</label><label><input type=radio name=q3 value=\"B\"> B rapid changes in public libraries.</label><label><input type=radio name=q3 value=\"C\"> C growing status of the written word.</label><label><input type=radio name=q3 value=\"D\"> D recognition of the book as an art form.</label></fieldset><fieldset id=f4><legend>4. What does the writer say about screens in the fourth paragraph?</legend><label><input type=radio name=q4 value=\"A\"> A They are hard to read.</label><label><input type=radio name=q4 value=\"B\"> B They are bad for our health.</label><label><input type=radio name=q4 value=\"C\"> C They can improve our work.</label><label><input type=radio name=q4 value=\"D\"> D They can be found everywhere.</label></fieldset><fieldset id=f5><legend>5. According to the writer, computers differ from television because they</legend><label><input type=radio name=q5 value=\"A\"> A encourage more reading.</label><label><input type=radio name=q5 value=\"B\"> B attract more criticism.</label><label><input type=radio name=q5 value=\"C\"> C take up more of our leisure time.</label><label><input type=radio name=q5 value=\"D\"> D include more educational content.</label></fieldset><h3>Questions 6–10</h3>Do the statements agree with the writer’s views?<aside>YES — agrees<br>NO — contradicts<br>NOT GIVEN — impossible to tell</aside><fieldset id=f6><legend>6. Screen reading has reduced the number of books and newspapers people read.</legend><label><input type=radio name=q6 value=\"YES\"> YES</label><label><input type=radio name=q6 value=\"NO\"> NO</label><label><input type=radio name=q6 value=\"NOT GIVEN\"> NOT GIVEN</label></fieldset><fieldset id=f7><legend>7. Screen literacy requires a wider range of visual skills than book-based literacy.</legend><label><input type=radio name=q7 value=\"YES\"> YES</label><label><input type=radio name=q7 value=\"NO\"> NO</label><label><input type=radio name=q7 value=\"NOT GIVEN\"> NOT GIVEN</label></fieldset><fieldset id=f8><legend>8. Screen reading is more active than book reading.</legend><label><input type=radio name=q8 value=\"YES\"> YES</label><label><input type=radio name=q8 value=\"NO\"> NO</label><label><input type=radio name=q8 value=\"NOT GIVEN\"> NOT GIVEN</label></fieldset><fieldset id=f9><legend>9. Screens and books produce similar thought patterns in their readers.</legend><label><input type=radio name=q9 value=\"YES\"> YES</label><label><input type=radio name=q9 value=\"NO\"> NO</label><label><input type=radio name=q9 value=\"NOT GIVEN\"> NOT GIVEN</label></fieldset><fieldset id=f10><legend>10. People are easily persuaded to believe lies on the screen.</legend><label><input type=radio name=q10 value=\"YES\"> YES</label><label><input type=radio name=q10 value=\"NO\"> NO</label><label><input type=radio name=q10 value=\"NOT GIVEN\"> NOT GIVEN</label></fieldset><h3>Questions 11–14</h3>Complete each sentence with the correct ending, A–F.<fieldset id=f11><legend>11. The film Minority Report illustrates</legend><label><input type=radio name=q11 value=\"A\"> A the accuracy of its information.</label><label><input type=radio name=q11 value=\"B\"> B people’s ability to concentrate.</label><label><input type=radio name=q11 value=\"C\"> C the global use of the Internet.</label><label><input type=radio name=q11 value=\"D\"> D how people behave physically when they read screens.</label><label><input type=radio name=q11 value=\"E\"> E the screen’s ability to make an object seem real.</label><label><input type=radio name=q11 value=\"F\"> F how rapidly opinions can be communicated.</label></fieldset><fieldset id=f12><legend>12. Our behaviour when we watch a film shows</legend><label><input type=radio name=q12 value=\"A\"> A the accuracy of its information.</label><label><input type=radio name=q12 value=\"B\"> B people’s ability to concentrate.</label><label><input type=radio name=q12 value=\"C\"> C the global use of the Internet.</label><label><input type=radio name=q12 value=\"D\"> D how people behave physically when they read screens.</label><label><input type=radio name=q12 value=\"E\"> E the screen’s ability to make an object seem real.</label><label><input type=radio name=q12 value=\"F\"> F how rapidly opinions can be communicated.</label></fieldset><fieldset id=f13><legend>13. Wikipedia’s success relies on</legend><label><input type=radio name=q13 value=\"A\"> A the accuracy of its information.</label><label><input type=radio name=q13 value=\"B\"> B people’s ability to concentrate.</label><label><input type=radio name=q13 value=\"C\"> C the global use of the Internet.</label><label><input type=radio name=q13 value=\"D\"> D how people behave physically when they read screens.</label><label><input type=radio name=q13 value=\"E\"> E the screen’s ability to make an object seem real.</label><label><input type=radio name=q13 value=\"F\"> F how rapidly opinions can be communicated.</label></fieldset><fieldset id=f14><legend>14. Webkinz is an example of</legend><label><input type=radio name=q14 value=\"A\"> A the accuracy of its information.</label><label><input type=radio name=q14 value=\"B\"> B people’s ability to concentrate.</label><label><input type=radio name=q14 value=\"C\"> C the global use of the Internet.</label><label><input type=radio name=q14 value=\"D\"> D how people behave physically when they read screens.</label><label><input type=radio name=q14 value=\"E\"> E the screen’s ability to make an object seem real.</label><label><input type=radio name=q14 value=\"F\"> F how rapidly opinions can be communicated.</label></fieldset></section></main><footer><nav id=nums></nav><button id=finish>Finish</button></footer><dialog id=gate><form><img alt=\"Reading Zone\" src=\"data:image/webp;base64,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\"><h1>Reading in a whole new way</h1>Passage 3 · 14 questions · 20 minutes<br><br>Candidate name<input required maxlength=60 placeholder=\"Full name\" id=person><button>Start test →</button></form></dialog><dialog id=check><h2>Submit answers?</h2><div id=count></div><br><button onclick=\"check.close()\">Continue</button> <button onclick=\"done()\">Submit</button></dialog><script>\nlet deadline,interval,ended=false;\nfunction start(){deadline=Date.now()+1200000;interval=setInterval(()=>{let t=Math.max(0,Math.ceil((deadline-Date.now())/1000));clock.textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');if(!t)done()},250)}\nfor(let i=1;i<=14;i++){let b=document.createElement('button');b.textContent=i;nums.append(b);let f=document.getElementById('f'+i);b.onclick=()=>panel.scrollTop+=f.getBoundingClientRect().top-panel.getBoundingClientRect().top;f.onchange=()=>b.className='good'}\nfinish.onclick=()=>{count.textContent=document.querySelectorAll(':checked').length+' of 14 answered';check.showModal()}\nfunction done(){if(ended)return;ended=true;clearInterval(interval);check.close();finish.disabled=true;document.querySelectorAll('input').forEach(x=>x.disabled=true);panel.scrollTop=0;let score=0;Object.entries({\"q1\": [\"B\"], \"q2\": [\"D\"], \"q3\": [\"C\"], \"q4\": [\"D\"], \"q5\": [\"A\"], \"q6\": [\"NOT GIVEN\"], \"q7\": [\"YES\"], \"q8\": [\"YES\"], \"q9\": [\"NO\"], \"q10\": [\"NO\"], \"q11\": [\"D\"], \"q12\": [\"F\"], \"q13\": [\"A\"], \"q14\": [\"E\"]}).forEach(([k,[a]],i)=>{let v=document.querySelector('[name='+k+']:checked')?.value,ok=v===a;score+=Number(ok);let d=document.createElement('aside');d.className=nums.children[i].className=ok?'good':'bad';d.textContent=(v||'Unanswered')+' → '+a+' · '+{\"q1\": \"\\u00a71 \\u2022 Scribes copied continuous speech without spaces.\", \"q2\": \"\\u00a73 \\u2022 Printing broadened the range of subjects authors could write about.\", \"q3\": \"\\u00a73 \\u2022 Written documents became a source of authority.\", \"q4\": \"\\u00a74 \\u2022 Screens appear everywhere from pockets to buildings.\", \"q5\": \"\\u00a75 \\u2022 Television reduced reading time. Computer use encouraged more reading.\", \"q6\": \"\\u00a76 \\u2022 The increase concerns screen reading. No change in the number of books or newspapers read is specified.\", \"q7\": \"\\u00a76 \\u2022 Readers also interpret charts, images and symbols.\", \"q8\": \"\\u00a77 \\u2022 Screen readers physically interact with what they see.\", \"q9\": \"\\u00a78 \\u2022 Books encourage analysis while screens prompt quick responses.\", \"q10\": \"\\u00a79 \\u2022 Fast corrections make false claims harder to spread convincingly.\", \"q11\": \"\\u00a77 \\u2022 The character searches with sweeping physical movements.\", \"q12\": \"\\u00a78 \\u2022 Viewers share reviews while the movie is still playing.\", \"q13\": \"\\u00a79 \\u2022 Errors can be removed in one click, keeping information accurate.\", \"q14\": \"\\u00a79 \\u2022 The screen brings a stuffed animal\\u2019s hidden character to life.\"}[k];document.getElementById('f'+(i+1)).append(d)});result.textContent=who.textContent+' · '+score+' / 14 · Practice key based on the passage';result.className='show'}\ngate.showModal();gate.querySelector('form').onsubmit=e=>{e.preventDefault();if(!person.value.trim())return;who.textContent=person.value.trim();gate.close();start()};gate.oncancel=e=>e.preventDefault()\n</script></html>"],["Passage 2: The Changing Face of Farming","Passage_2_The_Changing_Face_of_Farming.html","<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>Reading Zone • The Changing Face of Farming in the Canterbury Region of New Zealand</title>\n<style>\n*{box-sizing:border-box}body{margin:0;color:#10254a;background:#f0f4fa;font:16px/1.55 system-ui}header,footer,nav{display:flex;align-items:center;gap:10px;padding:8px 3%;background:white}header{height:68px;border-bottom:1px solid #ccd6e3}img{width:52px;border-radius:12px}strong{margin-left:auto;font:700 21px monospace}main{height:calc(100dvh - 132px);display:grid;grid-template-columns:1fr 1fr;gap:2px}article,section{background:white;padding:12px clamp(16px,3vw,52px) 64px;overflow:auto}p{font:19px/1.74 Georgia}h1{line-height:1.12;letter-spacing:-1px}h3,small{color:#b82c19}label,aside{display:block;border-radius:10px;padding:9px;margin:5px 0;background:#f2f6fb}label{cursor:pointer}label:has(:checked),.good{background:#dbf6ef;color:#085749}fieldset{border:0;padding:16px 0;border-bottom:1px solid #ced8e5;margin:0;min-width:0}legend{padding-top:16px;font-weight:650}button,input{font:inherit;accent-color:#143d86}button{background:#102e64;color:white;cursor:pointer;padding:10px 16px;border:0;border-radius:10px}nav{padding:0;overflow:auto;flex:1}nav button{background:#edf2fa;color:#123;padding:8px;min-width:38px}footer{height:64px;border-top:1px solid #ccd6e3}dialog{border:0;border-radius:20px;width:min(420px,94%);padding:28px;color:inherit}dialog::backdrop{background:#071937ec}dialog img{width:92px}form input,form button{width:100%;padding:13px;margin-top:10px;border-radius:9px;border:1px solid #bbb}#who{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.bad{background:#ffede6;color:#963224}#result.show{background:#103363;color:white;padding:16px;border-radius:12px}small{font-weight:bold;letter-spacing:1px}@media(max-width:760px){main{grid-template-columns:100%;grid-template-rows:42% 58%}p{font-size:17px}h1{font-size:25px}header{font-size:13px}strong{font-size:17px}}\n</style><header><img alt=\"Reading Zone\" src=\"data:image/webp;base64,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\"><b>READING ZONE</b><span id=who></span><strong id=clock>20:00</strong></header><main><article><small>ACADEMIC READING / PASSAGE 2</small><h1>The Changing Face of Farming in the Canterbury Region of New Zealand</h1><p><b>A</b> The landscape of the rural Canterbury plains in the South Island of New Zealand has been changing since Europeans first arrived in the country some 200 years ago, but in recent decades the speed of change has increased dramatically. Today it is terms such as 'mechanisation' 'intensification' and 'conversion' that you'll hear on a typical farm. Modern agriculture's rhythms are urgent, its scale corporate. Driving across the Canterbury plains today, there are futuristic grain research stations and slick billboards promoting harvest-boosting technologies.</p><p><b>B</b> Local farmer Graham Robertson has both observed and participated in the reinvention of Canterbury agriculture. 'The list of changes is as long as your arm,' says Robertson. 'We used to grow one crop, but today we've got a huge variety including grass seeds, clover seeds, seeds for American golf courses, legumes ... One reason is that the big seed companies located in areas of the Northern Hemisphere want to diversify, and because Canterbury is in the Southern Hemisphere, we can grow crops out of season, and have proved ourselves at producing the quality they demand.' He does not lament the vanishing rural world, however. 'I admire the technology,' says Robertson. 'One complaint was that this new approach would likely result in a dust bowl. But good management practices have meant the soil isn't blowing away after all.'</p><p><b>C</b> Today, it's not plant pests and disease that are the problem, but shortage of water caused by the new popularity of dairy farming. Mid-Canterbury farmer Richard Johnson is a case in point. He converted from growing crops to dairy farming five years ago, because he could see himself getting left behind by neighbours who'd made the switch. He says, 'We thought, if we don't go through this process, eventually we are going to get taken over.' Water, which they found by boring 60 metres below the ground, is essential for the green grass needed by dairy cows. The crucial piece of equipment on the farm has become the high-tech mechanical irrigation system. Soil moisture monitors in the earth beneath each irrigation station signal exactly when they need to turn the water pumps on. 'Public perception is that this water is being wasted,' says Johnson. 'But farmers think long and hard before they turn the irrigation on, because it's expensive.'</p><p><b>D</b> Murray Rogers, who heads the South Canterbury Water Trust, says that the unrestricted taking of water from local rivers has to be reconsidered. 'Reduced flow in the rivers means less dilution of pollutants and so we've been getting more toxic algal blooms,' says Rogers. He insists that the only long-term solution is for local government to take control of how much water farmers may take. Another critic is ecologist Colin Meurk, who argues that dairying has caused serious damage to Canterbury's biodiversity, waterways and indigenous ecosystems. He conducted a survey and found that precious little native habitat has survived - in terms of biodiversity Canterbury is 'one of the most diminished parts of the country'. However, Keith Woodford, professor of farm management at Lincoln University, doesn't accept that dairying is responsible for this problem with biodiversity. 'Much of the degradation you see in lowland areas is actually the result of practices going back to the 1960s,' he says, emphasising that modern farming techniques are not at fault.</p><p><b>E</b> What is not in dispute is the extent to which the region has been transformed. In the 1980s, the rural Canterbury town of Ashburton was often deserted but today you will find a bustling community. Whereas the surrounding land was once known as 'sheep country', today there's no question that the increasing popularity of dairy production has been the single greatest contributor to the region's newfound prosperity. However, the reversal of fortunes for rural Canterbury has other causes as well. In recent decades a significant portion of land has been given over to a relatively new industry: the production of wine, which has taken off in Canterbury and many other parts of the country. In addition, Canterbury's natural beauty has meant tourism has contributed to its prosperity for decades; and visitor numbers today are so high that the region's once quiet rural roads have never been so congested. Another important change is that more than 100,000 hectares of rural Canterbury are now divided into small blocks of land, tended by the so-called lifestylers - people who once lived in urban areas but have come to enjoy the rural culture and keep a few animals, though they usually have another source of income to support themselves.</p><p><b>F</b> But with the transformation have come new stresses. Farmers whose families have been here for generations, and who are focused on the production of crops, don't necessarily relate well to these recent arrivals, with disputes arising over such issues as the intensification of farming and the heavy dependence on chemicals. The social mix is made even more complex because the modern rural workforce, once made up entirely of locals, is increasingly reliant on migrants who are brought in at harvest time, introducing a cosmopolitan element to Canterbury, at least for a few months of the year. With so many competing interests and so much disagreement about the best way forward, what happens next is anyone's guess.</p></article><section id=panel><div id=result></div><h3>Questions 14–17</h3>Which paragraph contains the following information? Choose A–F.<fieldset id=f14><legend>14. an explanation of how water is distributed to plants in the right quantities</legend><label style=\"display:inline-block\"><input type=radio name=q14 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q14 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q14 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q14 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q14 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q14 value=F> F</label></fieldset><fieldset id=f15><legend>15. some examples of current expressions used by Canterbury farmers</legend><label style=\"display:inline-block\"><input type=radio name=q15 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q15 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q15 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q15 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q15 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q15 value=F> F</label></fieldset><fieldset id=f16><legend>16. an argument for increased regulation of agriculture in Canterbury</legend><label style=\"display:inline-block\"><input type=radio name=q16 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q16 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q16 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q16 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q16 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q16 value=F> F</label></fieldset><fieldset id=f17><legend>17. a reference to an agricultural advantage Canterbury has over another part of the world</legend><label style=\"display:inline-block\"><input type=radio name=q17 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q17 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q17 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q17 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q17 value=E> E</label><label style=\"display:inline-block\"><input type=radio name=q17 value=F> F</label></fieldset><h3>Questions 18–21</h3>Match each statement with a person. You may use any letter more than once.<p>A · Graham Robertson<br>B · Richard Johnson<br>C · Murray Rogers<br>D · Colin Meurk<br>E · Keith Woodford</p><fieldset id=f18><legend>18. We changed our farm because of what people around us were doing.</legend><label style=\"display:inline-block\"><input type=radio name=q18 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q18 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q18 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q18 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q18 value=E> E</label></fieldset><fieldset id=f19><legend>19. Today's problems with biodiversity have older origins than people realise.</legend><label style=\"display:inline-block\"><input type=radio name=q19 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q19 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q19 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q19 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q19 value=E> E</label></fieldset><fieldset id=f20><legend>20. Farmers are more cautious about water use than non-farmers realise.</legend><label style=\"display:inline-block\"><input type=radio name=q20 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q20 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q20 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q20 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q20 value=E> E</label></fieldset><fieldset id=f21><legend>21. The number of naturally occurring species has been seriously reduced by modern farming.</legend><label style=\"display:inline-block\"><input type=radio name=q21 value=A> A</label><label style=\"display:inline-block\"><input type=radio name=q21 value=B> B</label><label style=\"display:inline-block\"><input type=radio name=q21 value=C> C</label><label style=\"display:inline-block\"><input type=radio name=q21 value=D> D</label><label style=\"display:inline-block\"><input type=radio name=q21 value=E> E</label></fieldset><h3>Questions 22–26</h3>Choose <b>ONE WORD ONLY</b> from the passage for each answer.<h3>The changing population of Ashburton</h3>The Canterbury town of Ashburton is thriving thanks in large part to wealth created by the dairy farming industry, which has replaced the more traditional farming of sheep. However, other factors have also been involved such as the success of the <span id=f22><b>22</b> <input type=text aria-label=\"Question 22\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q22></span> industry in recent years. For a long time, <span id=f23><b>23</b> <input type=text aria-label=\"Question 23\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q23></span> has brought wealth to the region, and today the industry is so successful that traffic is becoming a problem. The social make-up of Canterbury has also been affected by a group known as <span id=f24><b>24</b> <input type=text aria-label=\"Question 24\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q24></span> who have moved out from the city. Disagreements between these newcomers and established farmers sometimes occur when it comes to the use of <span id=f25><b>25</b> <input type=text aria-label=\"Question 25\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q25></span> on crops. This social diversity is increased when <span id=f26><b>26</b> <input type=text aria-label=\"Question 26\" style=\"width:8em;padding:5px;border:1px solid #7796bc;border-radius:6px\" name=q26></span> are temporarily employed to work on farms.</section></main><footer><nav id=nums></nav><button id=finish>Finish</button></footer><dialog id=gate><form><img alt=\"Reading Zone\" src=\"data:image/webp;base64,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\"><h1>The Changing Face of Farming in the Canterbury Region of New Zealand</h1>Passage 2 · 13 questions · 20 minutes<br><br>Candidate name<input required maxlength=60 placeholder=\"Full name\" id=person><button>Start test →</button></form></dialog><dialog id=check><h2>Submit answers?</h2><div id=count></div><br><button onclick=\"check.close()\">Continue</button> <button onclick=\"done()\">Submit</button></dialog><script>\nlet deadline,interval,ended=false;\nfunction start(){deadline=Date.now()+1200000;interval=setInterval(()=>{let t=Math.max(0,Math.ceil((deadline-Date.now())/1000));clock.textContent=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');if(!t)done()},250)}\nfor(let i=14;i<=26;i++){let b=document.createElement('button');b.textContent=i;nums.append(b);let f=document.getElementById('f'+i);b.onclick=()=>panel.scrollTop+=f.getBoundingClientRect().top-panel.getBoundingClientRect().top;f.oninput=()=>b.className=f.querySelector(':checked')||f.querySelector('input').value.trim()?'good':''}\nfinish.onclick=()=>{count.textContent=[...panel.querySelectorAll(':checked,input[type=text]')].filter(x=>x.value.trim()).length+' of 13 answered';check.showModal()}\nfunction done(){if(ended)return;ended=true;clearInterval(interval);check.close();finish.disabled=true;document.querySelectorAll('input').forEach(x=>x.disabled=true);panel.scrollTop=0;let score=0;Object.entries({\"q14\": [\"C\"], \"q15\": [\"A\"], \"q16\": [\"D\"], \"q17\": [\"B\"], \"q18\": [\"B\"], \"q19\": [\"E\"], \"q20\": [\"B\"], \"q21\": [\"D\"], \"q22\": [\"wine\"], \"q23\": [\"tourism\"], \"q24\": [\"lifestylers\"], \"q25\": [\"chemicals\"], \"q26\": [\"migrants\"]}).forEach(([k,[a]],i)=>{let v=document.querySelector('[name='+k+']:checked')?.value||document.querySelector('input[type=text][name='+k+']')?.value.trim().toLowerCase(),ok=v===a;score+=Number(ok);let d=document.createElement('aside');d.className=nums.children[i].className=ok?'good':'bad';d.textContent=(v||'Unanswered')+' → '+a+' · '+{\"q14\": \"C \\u00b7 Soil monitors signal when to start irrigation.\", \"q15\": \"A \\u00b7 Mechanisation and conversion are common terms.\", \"q16\": \"D \\u00b7 Rogers wants government limits on water extraction.\", \"q17\": \"B \\u00b7 Canterbury can supply seeds in the northern off-season.\", \"q18\": \"C \\u00b7 Johnson followed his neighbours into dairy farming.\", \"q19\": \"D \\u00b7 Woodford traces the damage to the 1960s.\", \"q20\": \"C \\u00b7 Johnson says the cost makes farmers think twice.\", \"q21\": \"D \\u00b7 Meurk found little native habitat left.\", \"q22\": \"E \\u00b7 Wine production has recently taken off.\", \"q23\": \"E \\u00b7 Visitors have brought income for decades.\", \"q24\": \"E \\u00b7 Former city residents keep small rural plots.\", \"q25\": \"F \\u00b7 Farmers disagree about chemical use.\", \"q26\": \"F \\u00b7 Migrants join the workforce at harvest time.\"}[k];document.getElementById('f'+(i+14)).append(d)});result.textContent=who.textContent+' · '+score+' / 13 · Practice key based on the passage';result.className='show'}\ngate.showModal();gate.querySelector('form').onsubmit=e=>{e.preventDefault();if(!person.value.trim())return;who.textContent=person.value.trim();gate.close();start()};gate.oncancel=e=>e.preventDefault()\n</script></html>"]]){
 const claim=await pool.query('INSERT INTO reading_channel_posts(caption) VALUES($1) ON CONFLICT DO NOTHING',[caption]);
 if(!claim.rowCount)continue;
 const msg=await bot.api.sendDocument(chat.id,new InputFile(Buffer.from(html),name),{caption});
 console.log('RCD posted',name,msg.message_id);
 await pool.query('UPDATE reading_channel_posts SET message_id=$2 WHERE caption=$1',[caption,msg.message_id]);
 await new Promise(resolve=>setTimeout(resolve,1600));
 }
})().catch(e=>console.log('RCD error',e.description||e.code||'unknown'));
