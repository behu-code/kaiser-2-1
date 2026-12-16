import fs from 'node:fs';
import { connectWebhook, webhookFailure } from './telegram-webhook.js';
import { parseKey, validKey, questions, validAnswers, grade } from './exam.js';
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
const ADMIN_ID = String(process.env.ADMIN_ID || '');
const WEBAPP_URL = process.env.WEBAPP_URL || process.env.RENDER_EXTERNAL_URL || '';
const BOT_USERNAME = (process.env.BOT_USERNAME || '').trim().replace(/^@/, '') || 'kaiserr_app_bot';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
if (SESSION_SECRET.length < 32 || /^(replace-with-|CHANGE_THIS)/i.test(SESSION_SECRET))
  throw Error('SESSION_SECRET uchun kamida 32 belgili maxfiy qiymat kiriting.');
const DATABASE_URL = process.env.DATABASE_URL || '';
const ENABLE_STARS_PAYMENTS = process.env.ENABLE_STARS_PAYMENTS === 'true';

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
app.use(express.json({ limit: '22mb' }));
app.use(express.urlencoded({ extended: false }));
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
function makeSession(user) {
  const payload = Buffer.from(
    JSON.stringify({ user, exp: Math.floor(Date.now() / 1000) + 30 * 86400 }),
  ).toString('base64url');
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
  await pool.query(
    `INSERT INTO users (telegram_id, first_name, last_name, username, photo_url, last_seen_at)
    VALUES ($1,$2,$3,$4,$5,NOW())
    ON CONFLICT (telegram_id) DO UPDATE SET first_name=EXCLUDED.first_name, last_name=EXCLUDED.last_name,
    username=EXCLUDED.username, photo_url=EXCLUDED.photo_url, last_seen_at=NOW()`,
    [
      String(tgUser.id),
      tgUser.first_name || '',
      tgUser.last_name || '',
      tgUser.username || null,
      tgUser.photo_url || null,
    ],
  );
}
async function requireUser(req, res, next) {
  const initUser = verifyTelegramInitData(req.get('x-telegram-init-data') || '');
  const sessionUser = verifySession((req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  const tgUser = initUser || sessionUser;
  if (!tgUser?.id) return res.status(401).json({ error: 'Telegram orqali botning Open tugmasidan kiring.' });
  try {
    await saveUser(tgUser);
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

function coinsFor(percent) {
  const base = Math.floor(Number(percent));
  const bonus = percent >= 90 ? 20 : percent >= 75 ? 10 : percent >= 50 ? 5 : 0;
  return Math.max(0, base + bonus);
}

const STAR_PACKAGES = [
  { id: 'starter', title: 'Starter', coins: 100, stars: 25 },
  { id: 'plus', title: 'Plus', coins: 500, stars: 100 },
  { id: 'pro', title: 'Pro', coins: 1200, stars: 200 },
];
app.get('/api/config', (_req, res) =>
  res.json({
    bot_username: TOKEN ? BOT_USERNAME : '',
    stars_enabled: ENABLE_STARS_PAYMENTS && Boolean(TOKEN),
    star_packages: STAR_PACKAGES.map(({ id, title, coins, stars }) => ({ id, title, coins, stars })),
  }),
);
app.post('/api/auth/widget', async (req, res) => {
  const user = verifyWidgetLogin(req.body || {});
  if (!user?.id) return res.status(401).json({ error: 'Telegram login tekshiruvdan o‘tmadi.' });
  try {
    await saveUser(user);
    res.json({ token: makeSession(user), user, admin: String(user.id) === ADMIN_ID });
  } catch (e) {
    console.error(e);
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
    'SELECT telegram_id, first_name, last_name, username, photo_url, coins, created_at FROM users WHERE telegram_id=$1',
    [String(req.tgUser.id)],
  );
  res.json({ user: rows[0], admin: String(req.tgUser.id) === ADMIN_ID });
});
app.get('/api/me', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    'SELECT telegram_id, first_name, last_name, username, photo_url, coins, created_at FROM users WHERE telegram_id=$1',
    [String(req.tgUser.id)],
  );
  res.json({ ...rows[0], admin: String(req.tgUser.id) === ADMIN_ID });
});
app.get('/api/tests', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.id,t.title,t.subject,t.duration_seconds,t.coin_price,
    (SELECT count(*)::int FROM jsonb_object_keys(t.answer_key)) AS question_count,
    EXISTS(SELECT 1 FROM test_attempts a WHERE a.test_id=t.id AND a.telegram_id=$1 AND a.status='in_progress'
      AND a.started_at+t.duration_seconds*interval '1 second'>NOW()) AS resumable,
    (t.coin_price=0 OR EXISTS(SELECT 1 FROM user_test_unlocks u WHERE u.telegram_id=$1 AND u.test_id=t.id)) AS unlocked
    FROM tests t WHERE t.is_active=true AND jsonb_typeof(t.answer_key)='object' AND t.answer_key <> '{}'::jsonb ORDER BY t.id DESC`,
    [String(req.tgUser.id)],
  );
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
      `SELECT id,coin_price,duration_seconds,answer_key,pdf_data IS NOT NULL AS has_pdf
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
      `UPDATE test_attempts SET status='expired',elapsed_seconds=$3,submitted_at=started_at+$3::integer*interval '1 second'
     WHERE telegram_id=$1 AND test_id=$2 AND status='in_progress' AND started_at+$3::integer*interval '1 second'<=clock_timestamp()`,
      [uid, id, t.duration_seconds],
    );
    const {
      rows: [active],
    } = await client.query(
      `SELECT id,started_at,answers,draft_version FROM test_attempts
     WHERE telegram_id=$1 AND test_id=$2 AND status='in_progress' ORDER BY started_at DESC LIMIT 1 FOR UPDATE`,
      [uid, id],
    );
    const a =
      active ||
      (
        await client.query(
          'INSERT INTO test_attempts (telegram_id,test_id,started_at) VALUES ($1,$2,clock_timestamp()) RETURNING id,started_at,draft_version',
          [uid, id],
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
      duration_seconds: t.duration_seconds,
      remaining_ms: Math.max(0, a.started_at.getTime() + t.duration_seconds * 1000 - clock.now.getTime()),
      answers: a.answers || {},
      version: a.draft_version,
      questions: questions(t.answer_key),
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
    `SELECT t.answer_key FROM test_attempts a JOIN tests t ON t.id=a.test_id
 WHERE a.id=$1 AND a.test_id=$2 AND a.telegram_id=$3`,
    args,
  );
  if (!a) return res.sendStatus(404);
  if (!validAnswers(a.answer_key, answers))
    return res.status(400).json({ error: 'Javoblar formati noto‘g‘ri.' });
  const {
    rows: [saved],
  } = await pool.query(
    `UPDATE test_attempts a SET answers=$4::jsonb,draft_version=draft_version+1
 FROM tests t WHERE a.id=$1 AND a.test_id=$2 AND a.telegram_id=$3 AND t.id=a.test_id
 AND a.status='in_progress' AND a.draft_version=$5 AND a.started_at+t.duration_seconds*interval '1 second'>clock_timestamp()
 RETURNING draft_version`,
    [...args, JSON.stringify(answers), version],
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
  const id = Number(req.params.id),
    uid = String(req.tgUser.id),
    attemptId = req.body?.attempt_id;
  if (!validId(attemptId) || typeof req.body.answers !== 'object')
    return res.status(400).json({ error: 'Test urinish ID yoki javoblar topilmadi.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const q = await client.query(
      `SELECT a.*,t.answer_key,t.duration_seconds,clock_timestamp() AS db_now FROM test_attempts a JOIN tests t ON t.id=a.test_id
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
    if (!validAnswers(a.answer_key, req.body.answers)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Javoblar formati noto‘g‘ri.' });
    }
    const elapsed = Math.max(0, Math.floor((a.db_now - a.started_at) / 1000));
    if (elapsed > Number(a.duration_seconds) + 120) {
      await client.query(
        "UPDATE test_attempts SET status='expired',submitted_at=NOW(),elapsed_seconds=$1 WHERE id=$2",
        [elapsed, attemptId],
      );
      await client.query('COMMIT');
      return res.status(410).json({ error: 'Test vaqti tugagan.' });
    }
    const result = grade(a.answer_key, req.body.answers);
    const percent = result.total ? (result.score / result.total) * 100 : 0;
    const earned = coinsFor(percent);
    await client.query(
      `UPDATE test_attempts SET status='completed',submitted_at=NOW(),elapsed_seconds=$1,score=$2,total=$3,percent=$4,coins_earned=$5,answers=$6::jsonb WHERE id=$7`,
      [elapsed, result.score, result.total, percent, earned, JSON.stringify(req.body.answers), attemptId],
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
      FROM test_attempts WHERE status='completed' GROUP BY telegram_id) r WHERE telegram_id=$1`,
      [uid],
    );
    const user = await client.query('SELECT coins FROM users WHERE telegram_id=$1', [uid]);
    await client.query('COMMIT');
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
  const { rows } = await pool.query(`SELECT u.telegram_id,u.first_name,u.username,COUNT(a.id)::int AS tests,
    ROUND(AVG(a.percent),1) AS average_percent,COALESCE(SUM(a.coins_earned),0)::int AS earned
    FROM users u JOIN test_attempts a ON a.telegram_id=u.telegram_id AND a.status='completed'
    GROUP BY u.telegram_id ORDER BY average_percent DESC NULLS LAST, tests DESC LIMIT 50`);
  res.json(rows);
});
app.get('/api/history', requireUser, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT a.id,a.test_id,a.started_at,a.submitted_at,a.elapsed_seconds,a.score,a.total,a.percent,a.coins_earned,
    CASE WHEN a.status='in_progress' AND a.started_at+t.duration_seconds*interval '1 second'<=NOW() THEN 'expired' ELSE a.status END AS status,t.title,t.subject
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
    id = Number(req.params.id),
    client = await pool.connect();
  try {
    await client.query('BEGIN');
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
    const u = await client.query('SELECT coins FROM users WHERE telegram_id=$1 FOR UPDATE', [uid]);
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
  if (!ENABLE_STARS_PAYMENTS || !bot)
    return res.status(503).json({ error: 'Stars to‘lovlari hozircha o‘chiq.' });
  const pack = STAR_PACKAGES.find((x) => x.id === req.body.package_id);
  if (!pack) return res.status(400).json({ error: 'Coin paketi topilmadi.' });
  const uid = String(req.tgUser.id);
  const payload = `ks_${crypto.randomBytes(18).toString('hex')}`;
  await pool.query(
    'INSERT INTO star_payments (telegram_id,payload,package_id,coins,stars) VALUES ($1,$2,$3,$4,$5)',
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
    res.json({ invoice_url: invoice, coins: pack.coins, stars: pack.stars });
  } catch (e) {
    await pool.query("UPDATE star_payments SET status='cancelled' WHERE payload=$1 AND status='pending'", [
      payload,
    ]);
    console.error('Stars invoice error:', e);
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
app.get('/api/admin/users', requireUser, requireAdmin, async (_req, res) => {
  const { rows } =
    await pool.query(`SELECT u.telegram_id,u.first_name,u.last_name,u.username,u.coins,u.created_at,u.last_seen_at,
    COUNT(a.id)::int AS attempts,ROUND(AVG(a.percent),1) AS average_percent
    FROM users u LEFT JOIN test_attempts a ON a.telegram_id=u.telegram_id AND a.status='completed'
    GROUP BY u.telegram_id ORDER BY u.last_seen_at DESC LIMIT 500`);
  res.json(rows);
});
app.get('/api/admin/attempts', requireUser, requireAdmin, async (_req, res) => {
  const { rows } =
    await pool.query(`SELECT a.id,u.telegram_id,u.first_name,u.username,t.title,a.started_at,a.submitted_at,a.elapsed_seconds,a.score,a.total,a.percent,a.coins_earned,
    CASE WHEN a.status='in_progress' AND a.started_at+t.duration_seconds*interval '1 second'<=NOW() THEN 'expired' ELSE a.status END AS status
    FROM test_attempts a JOIN users u ON u.telegram_id=a.telegram_id JOIN tests t ON t.id=a.test_id ORDER BY a.started_at DESC LIMIT 1000`);
  res.json(rows);
});
app.post('/api/admin/tests', requireUser, requireAdmin, async (req, res) => {
  const {
    title,
    subject = 'Matematika',
    answer_key,
    pdf_base64,
    pdf_name,
    duration_seconds = 9000,
    coin_price = 0,
  } = req.body;
  if (!title || !validKey(answer_key))
    return res.status(400).json({ error: 'Test nomi va answer_key kerak.' });
  let pdf = null;
  if (pdf_base64) {
    pdf = Buffer.from(pdf_base64, 'base64');
    if (pdf.length > 15 * 1024 * 1024)
      return res.status(413).json({ error: 'PDF 15 MB dan kichik bo‘lishi kerak.' });
  }
  const { rows } = await pool.query(
    `INSERT INTO tests (title,subject,answer_key,pdf_data,pdf_name,duration_seconds,coin_price)
    VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7) RETURNING id,title`,
    [
      title,
      subject,
      JSON.stringify(answer_key),
      pdf,
      pdf_name || 'test.pdf',
      Math.max(60, Number(duration_seconds) || 9000),
      Math.max(0, Number(coin_price) || 0),
    ],
  );
  res.json(rows[0]);
});
app.post('/api/admin/tests/from-key-text', requireUser, requireAdmin, async (req, res) => {
  const {
    title,
    subject = 'Matematika',
    key_text,
    pdf_base64,
    pdf_name,
    duration_seconds = 9000,
    coin_price = 0,
  } = req.body;
  const key = parseKey(key_text || '');
  if (!title || !Object.keys(key).length)
    return res.status(400).json({ error: 'Test nomi yoki javob kaliti noto‘g‘ri.' });
  const pdf = pdf_base64 ? Buffer.from(pdf_base64, 'base64') : null;
  if (pdf && pdf.length > 15 * 1024 * 1024)
    return res.status(413).json({ error: 'PDF hajmi 15 MB dan oshmasligi kerak.' });
  const { rows } = await pool.query(
    `INSERT INTO tests (title,subject,answer_key,pdf_data,pdf_name,duration_seconds,coin_price) VALUES ($1,$2,$3::jsonb,$4,$5,$6,$7) RETURNING id,title`,
    [
      title,
      subject,
      JSON.stringify(key),
      pdf,
      pdf_name || 'test.pdf',
      Math.max(60, Number(duration_seconds) || 9000),
      Math.max(0, Number(coin_price) || 0),
    ],
  );
  res.json(rows[0]);
});
app.delete('/api/admin/tests/:id', requireUser, requireAdmin, async (req, res) => {
  await pool.query('UPDATE tests SET is_active=false WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Server xatosi. Loglarni tekshiring.' });
});

await migrate();

let bot;
if (TOKEN) {
  bot = new Bot(TOKEN);
  let pendingTestId = null;
  bot.on('pre_checkout_query', async (ctx) => {
    const q = ctx.preCheckoutQuery;
    const { rows } = await pool.query(
      "SELECT telegram_id,stars FROM star_payments WHERE payload=$1 AND status='pending'",
      [q.invoice_payload],
    );
    const payment = rows[0];
    if (
      !payment ||
      String(payment.telegram_id) !== String(q.from.id) ||
      q.currency !== 'XTR' ||
      Number(q.total_amount) !== Number(payment.stars)
    ) {
      return ctx.answerPreCheckoutQuery(false, 'To‘lov ma’lumotlari tasdiqlanmadi.');
    }
    await ctx.answerPreCheckoutQuery(true);
  });
  bot.on('message:successful_payment', async (ctx) => {
    const payment = ctx.msg.successful_payment;
    const uid = String(ctx.from.id);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const q = await client.query(
        'SELECT * FROM star_payments WHERE payload=$1 AND telegram_id=$2 FOR UPDATE',
        [payment.invoice_payload, uid],
      );
      const row = q.rows[0];
      if (
        !row ||
        row.status === 'paid' ||
        payment.currency !== 'XTR' ||
        Number(payment.total_amount) !== Number(row.stars)
      ) {
        await client.query('ROLLBACK');
        return ctx.reply(
          'To‘lov qaydi topilmadi yoki avval qayta ishlangan. Yordam uchun admin bilan bog‘laning.',
        );
      }
      await client.query(
        "UPDATE star_payments SET status='paid',telegram_charge_id=$1,paid_at=NOW() WHERE id=$2",
        [payment.telegram_payment_charge_id, row.id],
      );
      await client.query('UPDATE users SET coins=coins+$1 WHERE telegram_id=$2', [row.coins, uid]);
      await client.query(
        'INSERT INTO coin_ledger (telegram_id,amount,reason,reference_id) VALUES ($1,$2,$3,$4)',
        [uid, row.coins, 'Telegram Stars orqali coin xaridi', String(row.id)],
      );
      await client.query('COMMIT');
      await ctx.reply(
        `To‘lov muvaffaqiyatli! ${row.coins} KAISER Coins balansingizga qo‘shildi. Ilovani yangilang.`,
      );
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('Successful Stars payment processing failed:', e);
      await ctx.reply(
        'To‘lov qabul qilindi, ammo balans yangilanishida xatolik yuz berdi. Admin bilan bog‘laning.',
      );
    } finally {
      client.release();
    }
  });
  const admin = (ctx) => ADMIN_ID && String(ctx.from?.id) === ADMIN_ID;
  bot.command('start', async (ctx) => {
    const kb = WEBAPP_URL.startsWith('https://')
      ? new InlineKeyboard().webApp('KAISER platformasini ochish', WEBAPP_URL)
      : undefined;
    await ctx.reply(
      admin(ctx)
        ? 'KAISER Admin. PDF test yuborishingiz mumkin. Caption: Test nomi | Fan. Keyin javoblar kalitini yuboring. /stats — statistika.'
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
    } catch (error) {
      console.error('Telegram webhook ulanmadi:', webhookFailure(error));
      process.exit(1);
    }
  } else if (process.env.BOT_POLLING !== 'false') {
    bot.start().catch(() => console.error('Botni ishga tushirib bo‘lmadi.'));
  }
} else console.warn('BOT_TOKEN yo‘q: web server ishlaydi, Telegram bot o‘chiq.');

app.listen(PORT, () => console.log(`KAISER 2.2: http://localhost:${PORT}`));
