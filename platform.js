import crypto from 'node:crypto';
import { parseKey, validKey } from './exam.js';

export async function upgrade(pool) {
  await pool.query(`
 ALTER TABLE tests ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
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
 (SELECT max(percent) best FROM test_attempts WHERE telegram_id=$1 AND status='completed' GROUP BY test_id) s`,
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
export function platform({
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
      `SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM tests WHERE is_active AND answer_key<>'{}'::jsonb) tests, count(*) attempts, round(avg(percent),1) average, (SELECT count(*) FROM payment_support WHERE NOT closed) tickets FROM test_attempts WHERE status='completed'`,
    );
    res.json({ ...counts, days, recent });
  });
  app.get('/api/admin/profiles', async (req, res) => {
    const page = Math.max(0, Math.min(1000000, parseInt(req.query.page) || 0));
    const data = await pool.query(
      `SELECT telegram_id,first_name,last_name,username,display_name,is_blocked,coins,created_at,last_seen_at,count(*) OVER() total,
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
      'SELECT telegram_id,first_name,last_name,username,display_name,is_blocked,coins,created_at,last_seen_at FROM users WHERE telegram_id=$1',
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
    res.json({ ...user, self: id === ADMIN_ID, history, ledger });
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
        await pool.query(`SELECT id,title,subject,duration_seconds,coin_price,is_active,deleted_at,created_at,pdf_name,pdf_data IS NOT NULL AS has_pdf,
 (SELECT count(*) FROM jsonb_object_keys(answer_key)) questions,(SELECT count(*) FROM test_attempts a WHERE a.test_id=t.id AND status='completed') attempts
 FROM tests t ORDER BY id DESC`)
      ).rows,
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
  app.post('/api/admin/key', async (req, res) => {
    const key = parseKey(name(req.body?.key_text, 100000));
    if (!validKey(key)) fail(400, 'Kalitni tekshiring. Har qatorga savol raqami va javobini kiriting.');
    res.json({ count: Object.keys(key).length });
  });
  app.post(['/api/admin/tests', '/api/admin/tests/from-key-text'], async (req, res) => {
    const body = req.body || {},
      values = metadata(body),
      key = req.path.endsWith('from-key-text') ? parseKey(name(body.key_text, 100000)) : body.answer_key;
    if (!validKey(key)) fail(400, 'Javob kaliti noto‘g‘ri.');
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
      AND started_at+($2::int+120)*interval '1 second'>now() LIMIT 1`, [id, duration]))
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
      key = parseKey(name(body.key_text, 100000));
      if (!validKey(key)) fail(400, 'Javob kaliti noto‘g‘ri.');
    }
    res.json(await transaction(pool, async (c) => {
      const t = await one(c, 'SELECT id,title,duration_seconds,coin_price,is_active,deleted_at,answer_key FROM tests WHERE id=$1 FOR UPDATE', [id]);
      if (!t) fail(404, 'Test topilmadi.');
      if (active && !validKey(key || t.answer_key)) fail(409, 'Avval javob kalitini kiriting.');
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
    const tickets = (await pool.query('SELECT * FROM payment_support WHERE NOT closed ORDER BY opened_at'))
      .rows;
    const totals = await one(
      pool,
      `SELECT count(*) orders,coalesce(sum(stars),0) stars FROM star_payments WHERE status='paid' AND refunded_at IS NULL`,
    );
    res.json({ enabled: await sales(pool), ready: botReady(), packages, payments, tickets, totals });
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
