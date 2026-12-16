import { createHmac } from 'node:crypto';
import { webhookCallback } from 'grammy';

export async function connectWebhook({ app, bot, webUrl, username, sessionSecret }) {
  const url = new URL('/telegram/webhook', webUrl);
  if (url.protocol !== 'https:') throw new Error('HTTPS required');
  await bot.init();
  if (bot.botInfo.username.toLowerCase() !== username.toLowerCase()) {
    throw new Error('BOT_USERNAME does not match the token');
  }
  const old = await bot.api.getWebhookInfo();
  if (old.url && old.url !== url.href) {
    throw new Error('A different webhook is already configured');
  }
  const secretToken = createHmac('sha256', sessionSecret).update('KAISER telegram webhook').digest('hex');
  const handle = webhookCallback(bot, 'express', { secretToken, timeoutMilliseconds: 30000 });
  app.post(url.pathname, async (req, res) => {
    try {
      await handle(req, res);
    } catch {
      console.error('Telegram xabarini qayta ishlab bo‘lmadi.');
      if (!res.headersSent) res.sendStatus(500);
    }
  });
  await bot.api.setWebhook(url.href, {
    secret_token: secretToken,
    max_connections: 1,
    allowed_updates: ['message', 'pre_checkout_query'],
  });
}
