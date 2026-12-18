// Telegram Bot Developer Terms 6.2.4. Estimate only, not a payout quote.
const USD_PER_STAR = 0.013;
export async function liveStars(bot) {
  if (!bot) return null;
  let timer;
  try {
    const result = await Promise.race([
      bot.api.raw.getMyStarBalance(),
      new Promise(resolve => {timer = setTimeout(()=>resolve(null), 6000)})
    ]);
    if (!Number.isSafeInteger(result?.amount)) return null;
    const nano = result.nanostar_amount ?? 0;
    if (!Number.isInteger(nano) || Math.abs(nano)>=1e9) return null;
    const amount = result.amount + nano/1e9;
    return {
      stars: amount.toLocaleString('en-US',{maximumFractionDigits:9}),
      usd: (amount * USD_PER_STAR).toFixed(2),
      checked: new Date().toISOString()
    };
  } catch { return null }
  finally {clearTimeout(timer)}
}

export async function saleTotals(pool) {
  const {rows} = await pool.query(
    "SELECT count(*) orders,coalesce(sum(stars),0) stars FROM star_payments WHERE status='paid' AND refunded_at IS NULL"
  );
  return rows[0];
}

export function registerBalance(bot,pool,admin) {
  bot.command('balance',async ctx=>{
    if (!admin(ctx)) return;
    const [live,total] = await Promise.all([liveStars(bot),saleTotals(pool).catch(()=>null)]);
    await ctx.reply([
      'KAISER · Telegram Stars',
      live ? 'Bot balansi · '+live.stars+' ⭐' : 'Telegram balansini olib bo‘lmadi. /balance ni qayta yuboring.',
      live ? 'Taxminiy qiymat · $'+live.usd+' USD' : '',
      total ? 'Qaytarilmagan xaridlar · '+total.orders+' ta, '+total.stars+' ⭐' : 'Xaridlar hisoboti vaqtincha mavjud emas.',
      'Umumiy balansning hammasi hozir yechishga tayyor bo‘lmasligi mumkin.'
    ].filter(Boolean).join('\n'),{protect_content:true});
  });
}
