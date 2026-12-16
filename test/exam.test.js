import { accessCode, checkout, settle, refund } from '../platform.js';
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
    const server = spawn(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `
      import {Api} from 'grammy';
      import assert from 'node:assert/strict';
      Api.prototype.getMe=async()=>({id:123456,is_bot:true,username:'kaiserr_app',first_name:'KAISER'})
      Api.prototype.getWebhookInfo=async()=>({url:''})
      Api.prototype.setWebhook=async()=>true
      Api.prototype.sendMessage=async()=>({message_id:10})
      Api.prototype.answerPreCheckoutQuery=async(id,ok)=>{assert.equal(ok,true);return true}
      Api.prototype.createInvoiceLink=async(title,description,payload,provider,currency,prices)=>{
        assert.equal(provider,'');assert.equal(currency,'XTR');assert.equal(prices.length,1);assert.equal(prices[0].amount,25)
        return 'https://example.org/test/'+payload
      }
      Api.prototype.refundStarPayment=async(id,charge)=>{assert.equal(id,101);assert.equal(charge,'qa-refund');return true}
      await import('./server.js')
      `,
      ],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          BOT_TOKEN: botToken,
          BOT_USERNAME: '',
          BOT_POLLING: 'false',
          BOT_WEBHOOK: 'true',
          WEBAPP_URL: 'https://example.org',
          ADMIN_ID: '100',
          SESSION_SECRET: secret,
          DATABASE_URL: db,
          PGOPTIONS: '-c search_path=' + schema,
          PORT: port,
          DATABASE_SSL: 'false',
          ENABLE_STARS_PAYMENTS: 'false',
        },
      },
    );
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
    assert.equal(config.bot_username, 'kaiserr_app');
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

    await t.test('Mukofot faqat bir marta beriladi, takroriy va bo‘sh urinishlar coin bermaydi', async () => {
      const claim = '/rewards/start/claim';
      await request(claim, {}, 409, 101);
      const retry = await request(url + '/submit', { ...draft, attempt_id: e.attempt_id, version: 0 });
      assert.equal(retry.coins_earned, 0);
      const blank = await request(url + '/start', {}, 200, 101);
      const skipped = await request(url + '/submit', { attempt_id: blank.attempt_id, answers: {} }, 200, 101);
      assert.equal(skipped.coins_earned, 0);
      const first = await request(url + '/start', {}, 200, 102);
      const partial = await request(
        url + '/submit',
        { attempt_id: first.attempt_id, answers: { 1: 'B' } },
        200,
        102,
      );
      assert.equal(partial.coins_earned, 5);
      const rewards = await request('/rewards');
      assert.equal(rewards.length, 6);
      assert.equal(rewards.filter((x) => x.target === x.progress).length, 2);
      const outcomes = await Promise.allSettled([request(claim, {}), request(claim, {})]);
      assert.equal(outcomes.filter((x) => x.status === 'fulfilled').length, 1);
      assert.equal((await request('/me')).coins, 45);
      assert.equal((await request('/coins')).filter((x) => x.reason.includes('Mukofot')).length, 1);
      await request(claim, {}, 409);
    });
    await t.test('Admin kirishi, qidiruv, bloklash, balans va PDF tekshiruvi', async () => {
      for (const path of ['profiles', 'profiles/100', 'report', 'tests', 'sales'])
        await request('/admin/' + path, undefined, 403, 101);
      await request('/admin/session', {}, 403, 101);
      const code = await accessCode(pool, 100);
      const login = await request('/admin/login', { code });
      assert.equal(
        (await fetch(base + '/admin/report', { headers: { Authorization: 'Bearer ' + login.token } })).status,
        200,
      );
      await request('/admin/login', { code }, 401);
      const expired = await accessCode(pool, 100);
      await pool.query('UPDATE admin_access SET expires=now()');
      await request('/admin/login', { code: expired }, 401);
      const edit = (body, code = 200, actor = 100, id = 101) =>
        request('/admin/profiles/' + id, body, code, actor, 'PATCH');
      const block = {
        display_name: 'Azizbek',
        is_blocked: true,
        amount: 55,
        reason: 'Tanlov',
        request_id: crypto.randomUUID(),
      };
      await edit(block, 403, 101);
      await edit(block, 400, 100, 100);
      await edit(block);
      await edit(block, 409);
      await request('/me', undefined, 403, 101);
      assert.equal((await request('/admin/profiles?q=aziz&blocked=1')).total, 1);
      await edit({ ...block, is_blocked: false, amount: -56, request_id: crypto.randomUUID() }, 409);
      await edit({ ...block, is_blocked: false, amount: -5, request_id: crypto.randomUUID() });
      const me = await request('/me', undefined, 200, 101);
      assert.equal(me.first_name, 'Azizbek');
      assert.equal(me.coins, 50);
      assert.equal((await request('/admin/profiles/101')).ledger.length, 2);
      await request(
        '/admin/tests/from-key-text',
        { title: 'invalid', key_text: '1. A', pdf_base64: 'aW52YWxpZA==' },
        400,
      );
      await request('/admin/key', { key_text: '1. X' }, 400);
      const meta = { title: 'Paid', is_active: false, duration_seconds: 600, coin_price: 50 };
      const path = '/admin/tests/' + premium.id;
      await request(path, meta, 200, 100, 'PATCH');
      assert.equal(
        (await request('/tests')).some((x) => x.id === premium.id),
        false,
      );
      await request(path, { ...meta, is_active: true }, 200, 100, 'PATCH');
      await request('/shop/unlock/' + premium.id, { price: 45 }, 409, 101);
      await Promise.all([1, 2].map(() => request('/shop/unlock/' + premium.id, { price: 50 }, 200, 101)));
      assert.equal((await request('/me', undefined, 200, 101)).coins, 0);
      await request('/tests/' + premium.id + '/start', {}, 200, 101);
      await request(path, meta, 409, 100, 'PATCH');
    });
    await t.test(
      'Stars xaridi, summa va foydalanuvchi tekshiruvi, takroriy webhook va qaytarish',
      async () => {
        const q = {
          from: { id: 101 },
          id: 'query',
          currency: 'XTR',
          invoice_payload: 'synthetic',
          total_amount: 25,
        };
        const p = { ...q, telegram_payment_charge_id: 'qa-charge' };
        const order = (
          await pool.query(
            "INSERT INTO star_payments(telegram_id,payload,package_id,coins,stars) VALUES (101,'synthetic','starter',100,25) RETURNING id",
          )
        ).rows[0];
        await request('/stars/create', { accepted: true, package_id: 'starter' }, 503, 101);
        assert.equal(await checkout(pool, q), false);
        await request('/admin/sales', { enabled: true }, 403, 101);
        await request('/admin/sales', { enabled: true });
        assert.equal((await request('/config')).stars_enabled, true);
        await request('/stars/create', { package_id: 'starter' }, 400);
        await request('/stars/create', { package_id: 'bad', accepted: true }, 400);
        for (const bad of [{ from: { id: 102 } }, { currency: 'USD' }, { total_amount: 1 }])
          assert.equal(await checkout(pool, { ...q, ...bad }), false);
        assert.equal(await checkout(pool, q), true);
        assert.equal(await checkout(pool, { ...q, id: 'different' }), false);
        await request('/admin/sales', { enabled: false });
        assert.equal(await settle(pool, 102, p), null);
        assert.equal(await settle(pool, 101, { ...p, total_amount: 1 }), null);
        assert.equal(await settle(pool, 101, { ...p, currency: 'USD' }), null);
        const orders = await Promise.all([settle(pool, 101, p), settle(pool, 101, p)]);
        assert.equal(orders.filter(Boolean).length, 1);
        assert.equal((await request('/me', undefined, 200, 101)).coins, 100);
        await request('/stars/orders/' + order.id, undefined, 404, 102);
        assert.equal((await request('/stars/orders/' + order.id, undefined, 200, 101)).status, 'paid');
        assert.equal(Number((await request('/admin/sales')).totals.stars), 25);
        await Promise.all([refund(pool, p), refund(pool, p)]);
        assert.equal((await request('/me', undefined, 200, 101)).coins, 0);
        assert.equal(Number((await request('/admin/sales')).totals.stars), 0);
      },
    );

    await t.test('Telegram simulyatsiyasi — admin, yordam, invoice va qaytarish', async () => {
      const webhook = async (body) => {
        const r = await fetch('http://127.0.0.1:' + port + '/telegram/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Telegram-Bot-Api-Secret-Token': crypto
              .createHmac('sha256', secret)
              .update('KAISER telegram webhook')
              .digest('hex'),
          },
          body: JSON.stringify({ update_id: 111, ...body }),
        });
        assert.equal(r.status, 200);
      };
      const message = (id, content) =>
        webhook({
          message: {
            message_id: 123,
            from: { id, first_name: 'Ali' },
            chat: { id, type: 'private' },
            ...content,
          },
        });
      const command = (id, text) =>
        message(id, {
          text,
          entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }],
        });
      await command(101, '/code');
      assert.equal((await pool.query('SELECT * FROM admin_access WHERE admin_id=101')).rowCount, 0);
      await command(100, '/admin');
      await command(100, '/code');
      assert.equal(
        (await pool.query('SELECT * FROM admin_access WHERE admin_id=100 AND expires>now()')).rowCount,
        1,
      );
      await command(101, '/paysupport #2 coin');
      const ticket = (await request('/admin/sales')).tickets[0];
      assert.equal(ticket.message, '#2 coin');
      await request('/admin/support/101', { opened_at: ticket.opened_at });
      assert.equal((await request('/admin/sales')).tickets.length, 0);
      await request('/admin/sales', { enabled: true });
      const invoice = await request(
        '/stars/create',
        { package_id: 'starter', accepted: true, stars: 1, coins: 999 },
        200,
        101,
      );
      assert.equal(invoice.stars, 25);
      assert.equal(invoice.coins, 100);
      const payment = {
        currency: 'XTR',
        total_amount: 25,
        invoice_payload: invoice.invoice_url.split('/').pop(),
        telegram_payment_charge_id: 'qa-refund',
      };
      await webhook({ pre_checkout_query: { ...payment, id: 'test', from: { id: 101 } } });
      await message(101, { successful_payment: payment });
      await message(101, { successful_payment: payment });
      assert.equal((await request('/me', undefined, 200, 101)).coins, 100);
      const path = '/admin/refund/' + invoice.order_id;
      await request(path, { confirm: invoice.order_id }, 403, 101);
      await request(path, { confirm: 'wrong' }, 409);
      await request(path, { confirm: invoice.order_id });
      await message(101, { refunded_payment: payment });
      assert.equal((await request('/me', undefined, 200, 101)).coins, 0);
      await request(path, { confirm: invoice.order_id }, 409);
      await request('/admin/sales', { enabled: false });
    });
  },
);
