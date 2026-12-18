import { createHmac } from 'node:crypto';
import { webhookCallback } from 'grammy';

export function webhookFailure(error) {
  // Telegram errors may contain private URLs and request payloads. Only log known codes.
  if (error?.message === 'BOT_USERNAME does not match the token') return 'USERNAME_MISMATCH';
  if (error?.message === 'A different webhook is already configured') return 'EXISTING_WEBHOOK';
  if (error?.message === 'HTTPS required' || error?.code === 'ERR_INVALID_URL') return 'INVALID_WEBAPP_URL';
  const stage = ['getMe', 'getWebhookInfo', 'setWebhook'].includes(error?.method) ? error.method : 'init';
  const status = error?.error_code ?? error?.error?.status;
  if (Number.isInteger(status)) {
    const reason = /resolve host/i.test(error?.description || '') ? '_DNS' : '';
    return stage + '_HTTP_' + status + reason;
  }
  const code = error?.error?.code ?? error?.code;
  if (['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', 'ENETUNREACH'].includes(code))
    return stage + '_' + code;
  return stage + (error?.name === 'HttpError' ? '_NETWORK_ERROR' : '_UNKNOWN');
}

export async function connectWebhook({ app, bot, webUrl, username, sessionSecret }) {
  const url = new URL('/telegram/webhook', webUrl);
  if (url.protocol !== 'https:') throw new Error('HTTPS required');
  await bot.init();
  if (bot.botInfo.username.toLowerCase() !== username.toLowerCase()) {
    // Only an already public Telegram handle may appear in the private service logs.
    const handle = bot.botInfo.username;
    if (bot.botInfo.is_bot && /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/.test(handle)) {
      console.warn('Telegram getMe public bot: @' + handle);
    }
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
    allowed_updates: ['message', 'pre_checkout_query','callback_query'],
  });
}
