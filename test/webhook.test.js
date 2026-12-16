import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { Bot } from 'grammy';
import { randomBytes } from 'node:crypto';
import { connectWebhook, webhookFailure } from '../telegram-webhook.js';

test('Render webhook accepts signed updates and keeps unrelated webhooks intact', async (t) => {
  const app = express();
  app.use(express.json());
  const username = 'kaiserr_app_bot';
  const bot = new Bot('123:test', { botInfo: { id: 123, username, is_bot: true, first_name: 'Test' } });
  let existing = 'https://example.org/other',
    calls = 0,
    received = 0,
    secret;
  bot.api.getWebhookInfo = async () => ({ url: existing });
  bot.api.setWebhook = async (url, opts) => {
    assert.equal(url, 'https://example.org/telegram/webhook');
    calls++;
    secret = opts.secret_token;
  };
  bot.on('message', () => {
    received++;
  });
  const opts = {
    app,
    bot,
    username,
    webUrl: 'https://example.org',
    sessionSecret: randomBytes(32).toString('hex'),
  };
  await assert.rejects(connectWebhook(opts), /different webhook/);
  const warn = t.mock.method(console, 'warn', () => {});
  await assert.rejects(connectWebhook({ ...opts, username: 'other_bot' }), /does not match/);
  assert.deepEqual(warn.mock.calls.map(c => c.arguments), [['Telegram getMe public bot: @' + username]]);
  warn.mock.restore();
  assert.equal(calls, 0);
  existing = '';
  await connectWebhook(opts);
  assert.equal(calls, 1);
  assert.equal(secret.length, 64);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const post = (token) =>
    fetch('http://127.0.0.1:' + server.address().port + '/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': token },
      body: JSON.stringify({
        update_id: 12,
        message: { message_id: 1, text: 'test', chat: { id: 99, type: 'private' } },
      }),
    });
  assert.equal((await post('bad')).ok, false);
  assert.equal(received, 0);
  assert.equal((await post(secret)).ok, true);
  assert.equal(received, 1);
});

test('Webhook failures expose only fixed diagnostic labels', () => {
  assert.equal(
    webhookFailure({ method: 'getMe', error_code: 401, message: 'not for logs' }),
    'getMe_HTTP_401',
  );
  assert.equal(webhookFailure(new Error('A different webhook is already configured')), 'EXISTING_WEBHOOK');
  assert.equal(webhookFailure(new Error('BOT_USERNAME does not match the token')), 'USERNAME_MISMATCH');
  assert.equal(webhookFailure({ method: 'not for logs', error: { code: 'not for logs' } }), 'init_UNKNOWN');
  assert.equal(
    webhookFailure({ method: 'setWebhook', error_code: 400, description: 'Failed to resolve host' }),
    'setWebhook_HTTP_400_DNS',
  );
});
