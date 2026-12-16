import test from 'node:test';
import assert from 'node:assert/strict';
import { parseKey, grade, questions, validAnswers } from '../exam.js';
import { Pool } from 'pg';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const key = parseKey('1-3. ABC\n33. C, A\n36. 2√3 | -π/12\n38. 0,5');
test('Savollar va yozma javoblar', () => {
  assert.deepEqual(
    questions(key).map((q) => [q.n, q.parts]),
    [
      [1, 1],
      [2, 1],
      [3, 1],
      [33, 1],
      [36, 2],
      [38, 1],
    ],
  );
  const a = { 1: 'A', 2: 'B', 3: 'C', 33: 'CA', 36: ['sqrt(12)', '-pi/12'], 38: ['1/2'] };
  assert.ok(validAnswers(key, a));
  assert.equal(grade(key, a).score, 6);
  assert.equal(grade(key, { 38: [' '] }).score, 0);
  assert.equal(grade(key, { 36: ['2√3', ''] }).score, 0);
  assert.equal(grade(key, { 1: 'B' }).wrong[0].given, 'B');
});
test('Noto‘g‘ri kalitlar va javoblar', () => {
  for (const x of ['1. Z', '1. AA', '1-3. AB', '1. A\n1. B', '1. A\nfoo', '36. a |', '33. AA'])
    assert.deepEqual(parseKey(x), {});
  for (const a of [
    null,
    [],
    { 1: 'AB' },
    { 5: 'D' },
    { 36: 'A' },
    { 33: 'AA' },
    { 36: ['a'] },
    { 38: ['X'.repeat(129)] },
  ])
    assert.equal(validAnswers(key, a), false);
});
test(
  'PostgreSQL — urinish, saqlash, vaqt, coin va ruxsatlar',
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const db = process.env.TEST_DATABASE_URL,
      schema = 'kaiser_test_' + crypto.randomBytes(8).toString('hex');
    const port = process.env.TEST_PORT || '37313';
    const pool = new Pool({ connectionString: db, options: '-c search_path=' + schema });
    await pool.query('CREATE SCHEMA ' + schema);
    const secret = crypto.randomBytes(32).toString('hex');
    const botToken = '123456:' + crypto.randomBytes(25).toString('base64url');
    const server = spawn(process.execPath, ['server.js'], {
      stdio: 'inherit',
      env: {
        ...process.env,
        BOT_TOKEN: botToken,
        BOT_USERNAME: '',
        BOT_POLLING: 'false',
        BOT_WEBHOOK: 'false',
        ADMIN_ID: '100',
        SESSION_SECRET: secret,
        DATABASE_URL: db,
        PGOPTIONS: '-c search_path=' + schema,
        PORT: port,
        DATABASE_SSL: 'false',
        ENABLE_STARS_PAYMENTS: 'false',
      },
    });
    t.after(async () => {
      server.kill();
      await pool.query('DROP SCHEMA ' + schema + ' CASCADE');
      await pool.end();
    });
    const base = 'http://127.0.0.1:' + port + '/api';
    let ready = false;
    for (let i = 0; i < 100; i++) {
      if (server.exitCode !== null) break;
      try {
        if ((await fetch(base + '/health')).ok) {
          ready = true;
          break;
        }
      } catch {}
      await delay(100);
    }
    assert.ok(ready);
    const config = await (await fetch(base + '/config')).json();
    assert.equal(config.bot_username, 'kaiserr_app_bot');
    assert.ok(!JSON.stringify(config).includes(botToken));
    const request = async (path, body, code = 200, id = 100, method = body ? 'POST' : 'GET') => {
      const payload = Buffer.from(
        JSON.stringify({ user: { id, first_name: 'Ali' }, exp: Date.now() / 1000 + 600 }),
      ).toString('base64url');
      const mac = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
      const r = await fetch(base + path, {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + payload + '.' + mac },
      });
      const txt = await r.text();
      assert.equal(r.status, code, path + ' ' + txt);
      try {
        return JSON.parse(txt);
      } catch {
        return txt;
      }
    };
    assert.equal((await fetch(base + '/tests')).status, 401);
    const auth = async (age = 0, tamper = false) => {
      const params = new URLSearchParams({
        auth_date: String(Math.floor(Date.now() / 1000) - age),
        query_id: 'qa',
        user: JSON.stringify({ id: 102, first_name: 'Malika' }),
      });
      const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
      const check = [...params.entries()].map(([k, v]) => k + '=' + v).join('\n');
      params.set('hash', crypto.createHmac('sha256', secretKey).update(check).digest('hex'));
      if (tamper) params.set('query_id', 'changed');
      return fetch(base + '/auth', {
        method: 'POST',
        headers: { 'x-telegram-init-data': params.toString() },
      });
    };
    assert.equal((await (await auth()).json()).user.first_name, 'Malika');
    assert.equal((await auth(0, true)).status, 401);
    assert.equal((await auth(90000)).status, 401);
    await request('/admin/overview', undefined, 403, 101);
    const add = (coin_price = 0) =>
      request('/admin/tests/from-key-text', {
        title: 'Algebra',
        key_text: '1. A\n33. AC\n36. 1/2',
        coin_price,
        duration_seconds: 60,
      });
    const { id } = await add();
    const premium = await add(100);
    await request('/tests/' + premium.id + '/start', {}, 402);
    const url = '/tests/' + id,
      start = () => request(url + '/start', {});
    const [a, b] = await Promise.all([start(), start()]);
    assert.equal(a.attempt_id, b.attempt_id);
    assert.notEqual(a.resumed, b.resumed);
    assert.equal(a.questions.length, 3);
    assert.equal(a.questions[0].right, undefined);
    const draft = { attempt_id: a.attempt_id, version: 0, answers: { 1: 'A', 33: 'AC', 36: ['0.5'] } };
    const save = (code, user = 100) => request(url + '/draft', draft, code, user, 'PUT');
    await save(404, 101);
    assert.equal((await save(200)).version, 1);
    assert.equal((await save(200)).version, 1);
    await request(url + '/draft', { ...draft, answers: { 1: 'B' } }, 409, 100, 'PUT');
    await request(url + '/submit', draft, 409);
    const c = await start();
    assert.deepEqual(c.answers, draft.answers);
    assert.equal(c.started_at, a.started_at);
    assert.ok(c.remaining_ms < a.remaining_ms);
    assert.ok((await request('/tests')).find((x) => x.id === id).resumable);
    draft.version = 1;
    const submit = () => request(url + '/submit', draft);
    const results = await Promise.all([submit(), submit()]);
    assert.ok(results.every((r) => r.score === 3 && r.coins_earned === 120));
    assert.equal((await request('/me')).coins, 120);
    await request('/shop/unlock/' + premium.id, {});
    assert.equal((await request('/me')).coins, 20);
    const d = await start();
    await pool.query("UPDATE test_attempts SET started_at=now()-interval '5 minutes' WHERE id=$1", [
      d.attempt_id,
    ]);
    assert.equal((await request('/history')).find((x) => x.id === d.attempt_id).status, 'expired');
    const e = await start();
    assert.notEqual(d.attempt_id, e.attempt_id);
    assert.equal(e.version, 0);
    assert.deepEqual(e.answers, {});
    await request(url + '/submit', { ...draft, attempt_id: d.attempt_id, version: 0 }, 410);
  },
);
