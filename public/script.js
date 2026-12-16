const $ = (id) => document.getElementById(id);
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
const TOKEN_KEY = 'kaiser_session_v2';
let sessionToken = localStorage.getItem(TOKEN_KEY) || '';
let currentUser = null,
  isAdmin = false;
let testsCache = [];
const views = ['dashboard', 'leaderboard', 'history', 'shop', 'profile', 'admin', 'exam', 'result'];
function showView(id) {
  $('profileBtn').disabled = id === 'exam';
  if (tg?.BackButton && tg.isVersionAtLeast?.('6.1')) {
    if (id === 'dashboard') tg.BackButton.hide();
    else tg.BackButton.show();
  }
  views.forEach((v) => {
    const el = $(v);
    if (el) el.hidden = v !== id;
  });
  $('bottomNav').hidden = ['exam', 'result'].includes(id);
  document
    .querySelectorAll('.bottom-nav button')
    .forEach((b) => b.classList.toggle('active', b.dataset.view === id));
  window.scrollTo(0, 0);
}
function headers() {
  const h = { 'Content-Type': 'application/json' };
  if (tg?.initData) h['x-telegram-init-data'] = tg.initData;
  else if (sessionToken) h.Authorization = `Bearer ${sessionToken}`;
  return h;
}
async function api(url, options = {}) {
  const r = await fetch(url, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  let data = {};
  try {
    data = await r.json();
  } catch {}
  if (!r.ok) throw Object.assign(new Error(data.error || `Xatolik (${r.status})`), { status: r.status });
  return data;
}
function fmtTime(s) {
  s = Math.max(0, Number(s) || 0);
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = s % 60;
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`
    : `${m}:${String(x).padStart(2, '0')}`;
}
function fmtDate(d) {
  return d
    ? new Date(d).toLocaleString('uz-UZ', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';
}
function escapeHtml(s) {
  return String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}
async function init() {
  if (tg?.initData) {
    $('logout').hidden = true;
    try {
      const r = await api('/api/auth', { method: 'POST', body: '{}' });
      currentUser = r.user;
      isAdmin = r.admin;
      enterApp();
      return;
    } catch (e) {
      showLogin(e.message);
      return;
    }
  }
  if (sessionToken) {
    try {
      currentUser = await api('/api/me');
      isAdmin = Boolean(currentUser.admin);
      enterApp();
      return;
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      sessionToken = '';
    }
  }
  showLogin();
}
async function showLogin(message = '') {
  $('login').hidden = false;
  $('app').hidden = true;
  const box = $('telegramLogin');
  box.innerHTML = '';
  if (message) {
    const p = document.createElement('p');
    p.textContent = message;
    box.appendChild(p);
  }
  const config = await fetch('/api/config')
    .then((r) => r.json())
    .catch(() => ({}));
  if (!config.bot_username) {
    box.innerHTML =
      '<p>Telegram bot username server sozlamalarida kiritilmagan. Hozircha botdagi Open tugmasidan kiring.</p>';
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://telegram.org/js/telegram-widget.js?22';
  script.setAttribute('data-telegram-login', config.bot_username);
  script.setAttribute('data-size', 'large');
  script.setAttribute('data-userpic', 'false');
  script.setAttribute('data-request-access', 'write');
  script.setAttribute('data-onauth', 'onTelegramAuth(user)');
  box.appendChild(script);
}
window.onTelegramAuth = async (user) => {
  try {
    const r = await fetch('/api/auth/widget', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Login xatosi');
    sessionToken = d.token;
    localStorage.setItem(TOKEN_KEY, sessionToken);
    currentUser = d.user;
    isAdmin = d.admin;
    enterApp();
  } catch (e) {
    showLogin(e.message);
  }
};
async function enterApp() {
  $('login').hidden = true;
  $('app').hidden = false;
  const name = currentUser.first_name || 'Student';
  $('welcomeName').textContent = name;
  $('avatarText');
  $('profileBtn').textContent = (name[0] || 'K').toUpperCase();
  await refreshDashboard();
}
async function refreshDashboard() {
  try {
    const [me, history, tests] = await Promise.all([api('/api/me'), api('/api/history'), api('/api/tests')]);
    currentUser = me;
    testsCache = tests;
    $('coinBalance').textContent = me.coins;
    $('statCoins').textContent = me.coins;
    $('statTests').textContent = history.filter((x) => x.status === 'completed').length;
    const complete = history.filter((x) => x.status === 'completed' && x.percent !== null);
    $('statAverage').textContent = complete.length
      ? `${Math.round(complete.reduce((s, x) => s + Number(x.percent), 0) / complete.length)}%`
      : '—';
    renderTests();
    renderShop();
    if (isAdmin) document.querySelector('[data-view="admin"]')?.classList.remove('hidden');
  } catch (e) {
    toast(e.message);
  }
}
function renderTests() {
  const box = $('testList'),
    query = $('search').value.trim().toLowerCase(),
    filter = $('filter').value;
  box.replaceChildren();
  const count = testsCache.filter((t) => t.resumable).length;
  $('welcomeHint').textContent = count
    ? `${count} ta testni davom ettirishingiz mumkin.`
    : 'Bugun qaysi testni ishlaysiz?';
  const tests = testsCache
    .filter(
      (t) =>
        (t.title + ' ' + t.subject).toLowerCase().includes(query) &&
        (filter === 'all' ||
          (filter === 'resumable' ? t.resumable : filter === 'free' ? t.coin_price === 0 : t.coin_price > 0)),
    )
    .sort((a, b) => Number(b.resumable) - Number(a.resumable));
  $('totalTests').textContent = tests.length + ' TA TEST';
  if (!tests.length) {
    box.innerHTML =
      '<div class="empty">' +
      (testsCache.length ? 'Mos test topilmadi. Qidiruv yoki filtrni o‘zgartiring.' : 'Hozircha test yo‘q.') +
      '</div>';
    return;
  }
  tests.forEach((t) => {
    const card = document.createElement('article');
    card.className = 'test-card' + (t.resumable ? ' resume' : '');
    card.innerHTML = `<div class="test-top"><span class="subject-tag">${escapeHtml(t.subject)}</span><span class="price-tag">${t.resumable ? '● Davom etmoqda' : t.coin_price > 0 ? (t.unlocked ? 'Ochilgan' : `◈ ${t.coin_price} coin`) : 'Bepul'}</span></div>
 <h4>${escapeHtml(t.title)}</h4><p>${t.question_count} ta savol · ${Math.round(t.duration_seconds / 60)} daqiqa</p>
 <button class="primary-btn full">${t.unlocked ? (t.resumable ? 'Davom ettirish' : 'Testni boshlash') : `${t.coin_price} coin bilan ochish`} <span aria-hidden="true">→</span></button>`;
    card.querySelector('button').onclick = () => (t.unlocked ? startTest(t) : unlockTest(t));
    box.appendChild(card);
  });
}
$('search').oninput = renderTests;
$('filter').onchange = renderTests;
async function unlockTest(t) {
  if (!confirm(`${t.coin_price} coin evaziga “${t.title}” testini ochasizmi?`)) return;
  try {
    await api(`/api/shop/unlock/${t.id}`, { method: 'POST', body: '{}' });
    toast('Test ochildi!');
    await refreshDashboard();
  } catch (e) {
    toast(e.message);
  }
}
async function renderShop() {
  const box = $('shopList'),
    packs = $('starPackages'),
    notice = $('starsNotice');
  box.innerHTML = '';
  packs.innerHTML = '';
  const locked = testsCache.filter((t) => !t.unlocked);
  if (!locked.length) box.innerHTML = '<div class="empty">Hozircha sotib olinadigan test yo‘q.</div>';
  locked.forEach((t) => {
    const c = document.createElement('article');
    c.className = 'test-card';
    c.innerHTML = `<span class="subject-tag">${escapeHtml(t.subject)}</span><h4>${escapeHtml(t.title)}</h4><p>Premium testga kirish</p><button class="primary-btn full">${t.coin_price} ◈ — Ochish</button>`;
    c.querySelector('button').onclick = () => unlockTest(t);
    box.appendChild(c);
  });
  try {
    const config = await fetch('/api/config').then((r) => r.json());
    if (!config.stars_enabled) {
      notice.textContent =
        'Telegram Stars xaridi server egasi tomonidan hali yoqilmagan. Coinlarni bepul testlar orqali yig‘ishingiz mumkin.';
      packs.innerHTML = '<div class="empty">Stars to‘lovlari hozircha faol emas.</div>';
      return;
    }
    notice.textContent =
      'To‘lov faqat Telegram ichida Stars orqali amalga oshadi. Xarid qilishdan oldin ota-ona yoki vasiy roziligini oling.';
    (config.star_packages || []).forEach((pack) => {
      const c = document.createElement('article');
      c.className = 'test-card';
      c.innerHTML = `<span class="subject-tag">COIN PACKAGE</span><h4>${pack.coins.toLocaleString()} KAISER Coins</h4><p>${pack.stars} Telegram Stars</p><button class="primary-btn full">Telegram Stars bilan olish</button>`;
      c.querySelector('button').onclick = async () => {
        try {
          const r = await api('/api/stars/create', {
            method: 'POST',
            body: JSON.stringify({ package_id: pack.id }),
          });
          if (tg?.openInvoice) tg.openInvoice(r.invoice_url, () => refreshDashboard());
          else window.open(r.invoice_url, '_blank', 'noopener');
        } catch (e) {
          toast(e.message);
        }
      };
      packs.appendChild(c);
    });
  } catch (e) {
    notice.textContent = 'To‘lov sozlamalarini yuklab bo‘lmadi.';
    packs.innerHTML = '<div class="empty">Keyinroq urinib ko‘ring.</div>';
  }
}
function showResult(r) {
  showView('result');
  $('resultScore').textContent = `${r.score}/${r.total}`;
  $('resultPercent').textContent = `${Math.round(r.percent)}%`;
  $('earnedCoins').textContent = `+${r.coins_earned}`;
  $('resultMeta').textContent =
    `Sarflangan vaqt: ${fmtTime(r.elapsed_seconds)} · Global reyting: ${r.global_rank ? `#${r.global_rank}` : '—'} · Balans: ${r.coins_balance} coin`;
  $('coinBalance').textContent = r.coins_balance;
  currentUser.coins = r.coins_balance;
  const box = $('wrongAnswers');
  box.innerHTML = '';
  if (!r.wrong.length) box.innerHTML = '<p class="muted">Xato javob yo‘q. Ajoyib!</p>';
  else
    r.wrong.forEach((w) => {
      const d = document.createElement('div');
      d.className = 'wrong-item';
      d.textContent = `${w.n}-savol · Javobingiz: ${w.given} · To‘g‘ri javob: ${w.right}`;
      box.appendChild(d);
    });
}
async function loadLeaderboard() {
  showView('leaderboard');
  const box = $('leaderList');
  box.textContent = 'Yuklanmoqda...';
  try {
    const rows = await api('/api/leaderboard');
    box.innerHTML = rows.length
      ? rows
          .map(
            (u, i) =>
              `<div class="list-row"><span class="rank">#${i + 1}</span><div style="flex:1"><b>${escapeHtml(u.first_name)} ${u.username ? `@${escapeHtml(u.username)}` : ''}</b><small>${u.tests} ta test · o‘rtacha ${u.average_percent ?? 0}%</small></div><span class="pill">${u.earned} ◈</span></div>`,
          )
          .join('')
      : '<div class="empty">Reyting hozircha bo‘sh.</div>';
  } catch (e) {
    box.textContent = e.message;
  }
}
async function loadHistory() {
  showView('history');
  const box = $('historyList');
  box.textContent = 'Yuklanmoqda...';
  try {
    const rows = await api('/api/history');
    box.innerHTML = rows.length
      ? rows
          .map(
            (x) =>
              `<div class="list-row"><div style="flex:1"><b>${escapeHtml(x.title)}</b><small>${fmtDate(x.started_at)} · ${x.status === 'completed' ? `${x.score}/${x.total} (${Math.round(x.percent)}%)` : x.status === 'expired' ? 'Vaqt tugagan' : 'Davom etmoqda'}</small></div><span class="pill">${x.elapsed_seconds === null ? '—' : fmtTime(x.elapsed_seconds)}</span><span class="price-tag">+${x.coins_earned} ◈</span></div>`,
          )
          .join('')
      : '<div class="empty">Hali test ishlamagansiz.</div>';
  } catch (e) {
    box.textContent = e.message;
  }
}
async function loadProfile() {
  showView('profile');
  const p = $('profileCard');
  p.innerHTML = `<div class="list-row"><b>Ism</b><span>${escapeHtml(currentUser.first_name)} ${escapeHtml(currentUser.last_name)}</span></div><div class="list-row"><b>Telegram username</b><span>${currentUser.username ? '@' + escapeHtml(currentUser.username) : '—'}</span></div><div class="list-row"><b>Telegram ID</b><span>${currentUser.telegram_id}</span></div><div class="list-row"><b>Coin balans</b><span>${currentUser.coins} ◈</span></div><div class="list-row"><b>Ro‘yxatdan o‘tgan</b><span>${fmtDate(currentUser.created_at)}</span></div>${isAdmin ? '<button id="openAdmin" class="primary-btn full">Admin panel</button>' : ''}`;
  $('openAdmin')?.addEventListener('click', loadAdmin);
}
async function loadAdmin() {
  showView('admin');
  try {
    const [o, u, a] = await Promise.all([
      api('/api/admin/overview'),
      api('/api/admin/users'),
      api('/api/admin/attempts'),
    ]);
    $('adminStats').innerHTML = [
      ['Foydalanuvchilar', o.users],
      ['Testlar', o.tests],
      ['Urinishlar', o.attempts],
      ['O‘rtacha natija', `${o.average}%`],
    ]
      .map((x) => `<article class="stat-card"><span>${x[0]}</span><b>${x[1]}</b></article>`)
      .join('');
    $('adminUsers').innerHTML = table(
      ['Telegram ID', 'Ism', 'Coin', 'Test', 'O‘rtacha'],
      u.map((x) => [
        x.telegram_id,
        `${x.first_name} ${x.username ? '@' + x.username : ''}`,
        x.coins,
        x.attempts,
        x.average_percent ?? '—',
      ]),
    );
    $('adminAttempts').innerHTML = table(
      ['Foydalanuvchi', 'Test', 'Boshladi', 'Yakunladi', 'Vaqt', 'Natija', 'Coin'],
      a.map((x) => [
        x.first_name,
        x.title,
        fmtDate(x.started_at),
        fmtDate(x.submitted_at),
        x.elapsed_seconds === null ? '—' : fmtTime(x.elapsed_seconds),
        x.score === null
          ? x.status === 'expired'
            ? 'Vaqt tugagan'
            : 'Davom etmoqda'
          : `${x.score}/${x.total}`,
        x.coins_earned,
      ]),
    );
  } catch (e) {
    toast(e.message);
  }
}
function table(head, rows) {
  return `<table class="table"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${escapeHtml(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function toast(msg) {
  let el = $('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText =
      'position:fixed;top:82px;left:50%;transform:translateX(-50%);z-index:99;background:#253953;border:1px solid #4b7096;padding:12px 16px;border-radius:12px;color:white;font-size:12px;max-width:90vw';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.hidden = true), 3500);
}
$('bottomNav').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (!b) return;
  const v = b.dataset.view;
  if (v === 'leaderboard') loadLeaderboard();
  else if (v === 'history') loadHistory();
  else if (v === 'shop') {
    showView('shop');
    renderShop();
  } else if (v === 'dashboard') home();
  else showView(v);
});
$('profileBtn').onclick = loadProfile;
$('logout').onclick = () => {
  localStorage.removeItem(TOKEN_KEY);
  sessionToken = '';
  location.reload();
};
$('addTestForm').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.currentTarget,
    fd = new FormData(f),
    file = fd.get('pdf');
  try {
    let pdf_base64 = '';
    if (file && file.size) {
      if (file.size > 15 * 1024 * 1024) throw new Error('PDF 15 MB dan kichik bo‘lishi kerak.');
      pdf_base64 = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
      });
    }
    const d = await api('/api/admin/tests/from-key-text', {
      method: 'POST',
      body: JSON.stringify({
        title: fd.get('title'),
        subject: fd.get('subject'),
        duration_seconds: Number(fd.get('duration')) * 60,
        coin_price: Number(fd.get('price')),
        key_text: fd.get('key'),
        pdf_base64,
        pdf_name: file?.name || 'test.pdf',
      }),
    });
    $('addTestMessage').textContent = `Test #${d.id} saqlandi.`;
    f.reset();
    await refreshDashboard();
  } catch (err) {
    $('addTestMessage').textContent = err.message;
  }
};
