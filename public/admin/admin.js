const $ = (id) => document.getElementById(id),
  tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
const key = 'kaiser_admin',
  modal = $('modal'),
  box = $('content');
let token = sessionStorage.getItem(key) || localStorage.getItem('kaiser_session_v2') || '',
  page = 'home',
  generation = 0;
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const date = (d) =>
  d
    ? new Intl.DateTimeFormat('uz-UZ', {
        day: '2-digit',
        month: '2-digit',
        year: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Tashkent',
      }).format(new Date(d))
    : '—';
const money = (n) => Number(n).toLocaleString('fr-FR');
const person = (u) =>
  esc(u.display_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || 'Foydalanuvchi');
const idline = (u) =>
  `<b>${person(u)}</b><small>${u.username ? '@' + esc(u.username) + ' · ' : ''}${u.telegram_id}</small>`;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($('toast').hidden = true), 3300);
}
function gate(message = '') {
  $('toast').hidden = true;
  modal.close();
  $('gate').hidden = false;
  $('layout').hidden = true;
  $('loginError').textContent = message;
}
async function api(path, data, method = data ? 'POST' : 'GET') {
  const headers = { 'Content-Type': 'application/json' };
  if (tg?.initData) headers['x-telegram-init-data'] = tg.initData;
  else if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch('/api/admin/' + path, { headers, method, body: JSON.stringify(data) });
  const r = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      response.status === 403
        ? 'Faqat administrator kirishi mumkin.'
        : r.error || 'So‘rov bajarilmadi. Qayta urinib ko‘ring.';
    if ([401, 403].includes(response.status)) gate(message);
    throw Error(message);
  }
  return r;
}
function table(labels, rows, empty = 'Hozircha ma’lumot yo‘q.') {
  return rows.length
    ? `<div class="panel table"><table><thead><tr>${labels.map((v) => '<th>' + v + '</th>').join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((v, index) => '<td data-label="' + labels[index] + '">' + v + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`
    : '<div class="panel empty">' + empty + '</div>';
}
function metric(icon, label, value) {
  return `<div class="panel metric"><div class="tools"><small>${label}</small><svg><use href="#${icon}"/></svg></div><strong>${value}</strong></div>`;
}
function lines(items, empty = 'Hozircha yozuv yo‘q.') {
  return (
    items
      .map(
        ([title, note, right]) =>
          `<div class="line"><div><b>${esc(title)}</b><small>${esc(note)}</small></div>${right}</div>`,
      )
      .join('') || '<p>' + empty + '</p>'
  );
}
function open(html) {
  $('err').textContent = '';
  $('detail').innerHTML = html;
  if(!modal.open)modal.showModal();
  modal.scrollTop = 0;
}
function bind(form, send) {
  $(form).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.currentTarget,
      button = e.submitter || f.querySelector('button.primary');
    button.disabled = true;
    $('err').textContent = '';
    try {
      await send(Object.fromEntries(new FormData(f)), f);
    } catch (error) {
      $('err').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}
$('close').onclick = () => modal.close();
$('logout').onclick = () => {
  token = '';
  generation++;
  sessionStorage.removeItem(key);
  sessionStorage.removeItem('kaiser_admin_return');
  localStorage.removeItem('kaiser_session_v2');
  box.replaceChildren();
  $('detail').replaceChildren();
  $('code').value = '';
  gate();
  if (tg?.initData) tg.close();
};
$('signin').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await api('login', { code: $('code').value.trim() });
    token = r.token;
    sessionStorage.setItem(key, token);
    $('code').value = '';
    await startAdmin();
  } catch (error) {
    gate(error.message);
  }
};
const titles = {
  home: 'Umumiy holat',
  people: 'Profillar',
  tests: 'Testlar', satPrices:'SAT narxlari',
  results: 'Natijalar',
  prizes: 'Sovrin so‘rovlari',
  help:'KAISER Help',
  stars: 'Telegram Stars',
  ai: 'AI sozlamalari',
};
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => navigate(b.dataset.page)));
async function navigate(next) {
  const run = ++generation;
  page = next;
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  $('title').textContent = titles[page];
  box.innerHTML = '<p>Yuklanmoqda…</p>';
  window.scrollTo(0, 0);
  try {
    const data = await api(
      { home: 'report', people: 'profiles', tests: 'tests', satPrices:'sat-pricing', results: 'attempts', stars: 'sales', help:'sales', prizes:'prizes', ai: 'ai-settings' }[next],
    );
    if (run !== generation) return;
    $('gate').hidden = true;
    $('layout').hidden = false;
    ({ home, people, tests, satPrices, results, stars, help, prizes, ai })[next](data);
  } catch (e) {
    if (run === generation) {
      box.textContent = e.message;
      if ($('layout').hidden) gate(e.message);
    }
  }
}
function home(d) {
  const peak = Math.max(1, ...d.days.map((x) => x.total));
  box.innerHTML = `<div class="metrics">${metric('group', 'Foydalanuvchilar', money(d.users))}${metric('file', 'Faol testlar', money(d.tests))}${metric('stats', 'Yakunlangan', money(d.attempts))}${metric('star', 'O‘rtacha natija', d.average === null ? '—' : d.average + '%')}</div>
 <div class="split"><section class="panel"><h2>Yakunlangan testlar</h2><small>Oxirgi 7 kun · Toshkent vaqti</small><div class="chart">${d.days.map((x) => `<div class="bar">${x.total}<i style="height:${(x.total * 72) / peak}%"></i><small>${x.day}</small></div>`).join('')}</div></section>
 <section class="panel"><h2>Tezkor amallar</h2>${lines([
   ['Testlar bazasi', 'Yuklash va tahrirlash', '<button data-go="tests">Testlar →</button>'],
   ['Foydalanuvchilar', 'Profil va coin balansi', '<button data-go="people">Profillar →</button>'],
   ['To‘lovlar', d.tickets + ' ta ochiq murojaat', '<button data-go="stars">Stars →</button>'],
 ])}</section></div>
 <section class="panel space"><h2>So‘nggi o‘zgarishlar</h2>${lines(
   d.recent.map((r) => [r.action, r.ref, '<small>' + date(r.created_at) + '</small>']),
   'Bu yerda admin bajargan amallar ko‘rinadi.',
 )}</section>`;
  box.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => navigate(b.dataset.go)));
}
const profileButton = (id) => `<button data-id="${id}">Profil →</button>`;
function profileLinks() {
  box
    .querySelectorAll('[data-id]')
    .forEach((b) => (b.onclick = () => profile(b.dataset.id).catch((e) => toast(e.message))));
}
function people(data) {
  box.innerHTML = `<div class="tools"><input aria-label="Profil izlash" id="find" type="search" maxlength="100" placeholder="Ism, @username yoki Telegram ID"><label class="check"><input type="checkbox" id="blocked"> Faqat bloklanganlar</label></div><div id="adminUsers"></div>`;
  let serial = 0,
    timer;
  const draw = (d) => {
    $('adminUsers').innerHTML =
      table(
        ['Foydalanuvchi', 'Holat', 'Coin', 'Test', 'Oxirgi kirish', ''],
        d.rows.map((u) => [
          idline(u),
          u.is_blocked ? '<span class="chip warn">Bloklangan</span>' : '<span class="chip">Faol</span>',
          money(u.coins),
          u.attempts,
          date(u.app_opened_at)+'<small>Faollik · '+date(u.last_seen_at)+'</small>',
          profileButton(u.telegram_id),
        ]),
        'Profil topilmadi.',
      ) +
      `<div class="tools space"><small>Jami ${d.total} ta · ${d.page + 1}-sahifa</small><div><button id="prev" ${d.page === 0 ? 'disabled' : ''}>←</button> <button id="next" ${(d.page + 1) * 25 >= d.total ? 'disabled' : ''}>→</button></div></div>`;
    profileLinks();
    $('prev').onclick = () => load(d.page - 1);
    $('next').onclick = () => load(d.page + 1);
  };
  const run = generation;
  async function load(n = 0) {
    if (run !== generation) return;
    const index = ++serial;
    try {
      const result = await api(
        'profiles?' +
          new URLSearchParams({ page: n, q: $('find').value, blocked: $('blocked').checked ? 1 : 0 }),
      );
      if (index === serial && run === generation) draw(result);
    } catch (e) {
      toast(e.message);
    }
  }
  $('find').oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(() => load(), 250);
  };
  $('blocked').onchange = () => load();
  draw(data);
}
async function profile(id) {
  const u = await api('profiles/' + id);
  const request_id = crypto.randomUUID();
  open(`<h2>Profilni boshqarish</h2>${idline(u)}<p>Ro‘yxatdan o‘tgan kun · ${date(u.created_at)}<br>Balans · <b class="gold">${money(u.coins)} coin</b></p>
 <button id="contactUser" class="primary">Xabar yuborish</button> ${telegramProfile(u)}
 <h3>Haftalik faollik</h3>
 <p>Ilovaga oxirgi kirish · ${date(u.app_opened_at)}<br>Bot yoki ilovadagi oxirgi faollik · ${date(u.last_seen_at)}<br>Eslatmalar · ${u.reminders_on?'yoqilgan':'o‘chirilgan'}</p>
 <section id="activityWeek"></section>
 <form id="profileForm">
 <label>Ilovada ko‘rinadigan ism<input name="alias" maxlength="50" placeholder="${esc(u.first_name)}" value="${esc(u.display_name)}"></label>
 <small>Bo‘sh qoldirsangiz, Telegramdagi ism ko‘rinadi.</small>
 <label>Coin amali<select name="coin_action"><option value="add">+ Coin qo‘shish</option><option value="subtract">− Coin ayirish</option></select></label><label>Coin miqdori<input type="number" inputmode="numeric" name="amount" min="0" max="100000" step="1" placeholder="Masalan, 50"></label>
 <label>Balansni o‘zgartirish sababi<input name="reason" maxlength="120" placeholder="Foydalanuvchiga ham ko‘rinadi"></label>
 ${u.self ? '' : '<label class="check"><input type="checkbox" name="blocked" ' + (u.is_blocked ? 'checked' : '') + '> Ilovaga kirishni bloklash</label>'}
 <button class="primary">Saqlash</button></form>
 <h3>So‘nggi natijalar</h3>${lines(u.history.map((h) => [h.title, date(h.submitted_at), '<b>' + (h.value?esc(h.value):Number(h.percent)+'%') + '</b>']))}
 <h3>Coin tarixi</h3>${lines(u.ledger.map((h) => [h.reason, date(h.created_at), '<b class="gold">' + (h.amount > 0 ? '+' : '') + h.amount + '</b>']))}`);
  activityView(id);
  $('contactUser').onclick=()=>conversation(id);
  bind('profileForm', async (d) => {
    const quantity = Number(d.amount || 0);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 100000) throw Error("Coin miqdori 0–100000 oralig‘ida butun son bo‘lishi kerak.");
    const amount = d.coin_action === "subtract" ? -quantity : quantity;
    if (u.coins + amount < 0) throw Error("Balansda yetarli coin yo‘q.");
    if (amount && !d.reason.trim()) throw Error('Coin o‘zgarishi sababini yozing.');
    if (
      (amount || !!d.blocked !== u.is_blocked) &&
      !confirm('Profil o‘zgarishlarini tasdiqlaysizmi? Yangi balans ' + (u.coins + amount) + ' coin.')
    )
      return;
    await api(
      'profiles/' + id,
      { amount, reason: d.reason, display_name: d.alias, is_blocked: !!d.blocked, request_id },
      'PATCH',
    );
    modal.close();
    toast('Profil saqlandi');
    navigate(page);
  });
}
function results(data) {
  box.innerHTML =
    '<div class="tools"><input type="search" id="find" placeholder="Ism, ID yoki test nomi"><small>Oxirgi 1 000 ta urinish</small></div><div id="rows"></div>';
  function draw() {
    $('rows').innerHTML = table(
      ['Profil', 'Test', 'Boshlangan', 'Natija', 'Vaqt', 'Coin', ''],
      data
        .filter((r) =>
          [r.telegram_id, r.first_name, r.username, r.title]
            .join(' ')
            .toLowerCase()
            .includes($('find').value.toLowerCase()),
        )
        .map((r) => [
          idline(r),
          esc(r.title),
          date(r.started_at),
          r.score === null
            ? r.status === 'expired'
              ? 'Vaqt tugadi'
              : 'Jarayonda'
            : r.score + '/' + r.total + ' · ' + Number(r.percent) + '%',
          r.elapsed_seconds === null
            ? '—'
            : Math.floor(r.elapsed_seconds / 60) + 'm ' + (r.elapsed_seconds % 60) + 's',
          '+' + r.coins_earned,
          profileButton(r.telegram_id),
        ]),
    );
    profileLinks();
  }
  $('find').oninput = draw;
  draw();
}

function tests(data) {
  box.innerHTML =
    '<div class="tools"><input type="search" id="find" placeholder="Test nomi yoki fan"><label class="check"><input id="archive" type="checkbox"> Arxiv (' +
    data.filter((t) => !t.is_active && !t.deleted_at).length +
    ')</label><label class="check"><input id="deleted" type="checkbox"> O‘chirilgan (' + data.filter(t => t.deleted_at).length + ')</label></div><div id="rows"></div>';
  function draw() {
    const shown = data.filter(
      (t) =>
        ($('deleted').checked ? !!t.deleted_at : !t.deleted_at && !t.is_active === $('archive').checked) &&
        [t.title, t.subject].join(' ').toLowerCase().includes($('find').value.toLowerCase()),
    );
    $('rows').innerHTML = table(
      ['Test', 'Savol', 'Daqiqa', 'Narx', 'Yakunlangan', ''],
      shown.map((t) => [
        `<b>${esc(t.title)}</b><small>${esc(t.subject)} · ${t.ielts_section ? 'HTML · '+esc(t.ielts_section)+' · '+esc(t.ielts_kind) : t.has_pdf ? 'PDF' : 'Kalit'}</small>`,
        Number(t.questions) || (t.ielts_section?'HTML ichida':'Kalit kutilmoqda'),
        Math.round(t.duration_seconds / 60),
        t.coin_price ? money(t.coin_price) + ' coin' : 'Bepul',
        t.attempts,
        `<button data-edit="${t.id}">Tahrirlash</button> ${t.deleted_at ? `<button data-state="${t.id}">Tiklash</button>` : `<button data-state="${t.id}">${t.is_active ? "Arxivlash" : "Faollashtirish"}</button> <button data-delete="${t.id}">O‘chirish</button>`}`,
      ]),
      'Test topilmadi. Yangi test uchun “Test yuklash”ni bosing.',
    );
    box
      .querySelectorAll('[data-edit]')
      .forEach((b) => (b.onclick = () => editor(shown.find((t) => String(t.id) === b.dataset.edit))));
    box.querySelectorAll('[data-state]').forEach(b => b.onclick = async () => {
      const t = shown.find(t => String(t.id) === b.dataset.state);
      if (!t || !confirm('Test holati o‘zgartirilsinmi? Eski natijalar saqlanadi.')) return;
      b.disabled=true;
      try { await api('tests/'+t.id,{title:t.title,subject:t.subject,duration_seconds:t.duration_seconds,coin_price:t.coin_price,is_active:!t.is_active},'PATCH'); toast('Test holati saqlandi'); await navigate('tests'); } catch(e) {toast(e.message);b.disabled=false;}
    });
    box.querySelectorAll('[data-delete]').forEach(b => b.onclick=async()=>{
      if(!confirm('Test o‘chirilsinmi? Natijalar saqlanadi, testni O‘chirilgan bo‘limidan tiklash mumkin.'))return;
      b.disabled=true;
      try{await api('tests/'+b.dataset.delete,undefined,'DELETE');toast('Test o‘chirildi');await navigate('tests');}catch(e){toast(e.message);b.disabled=false;}
    });
  }
  $('find').oninput = $('archive').onchange = $('deleted').onchange = draw;
  draw();
}
$('add').onclick = () => {open('<h2>Test yuklash</h2><div class="line"><button id="pdfChoice" class="primary">PDF / Milliy sertifikat</button><button id="htmlChoice" class="primary">IELTS HTML</button></div>');$('pdfChoice').onclick=()=>{modal.close();editor();};$('htmlChoice').onclick=()=>{modal.close();ieltsEditor();};};
function editor(t) {
  if(t?.ielts_section)return ieltsEditor(t);
  open(`<h2>${t ? 'Testni tahrirlash' : 'Test yuklash'}</h2><form id="editor">
 <label>Test nomi<input required name="title" maxlength="120" value="${esc(t?.title)}" placeholder="Algebra · 01"></label>
 <label>Fan<input required name="subject" maxlength="50" list="subjects" value="${esc(t?.subject || 'Matematika')}"></label><datalist id="subjects">${window.KaiserSubjects.list().map(item => `<option value="${esc(item.name)}"></option>`).join('')}</datalist><small>Ro‘yxatdan fan tanlang yoki yangi fan nomini kiriting.</small>
 <div class="fields"><label>Vaqt · daqiqa<input name="minutes" type="number" min="1" max="1440" required value="${t ? Math.round(t.duration_seconds / 60) : 60}"></label>
 <label>Narx · coin<input name="price" type="number" min="0" max="100000" required value="${t?.coin_price || 0}"></label></div>
 <small>0 coin — bepul test.</small>
 ${
   t
     ? `<label class="check"><input type="checkbox" name="active" ${t.is_active ? 'checked' : ''}> Testni ilovada ko‘rsatish</label>
 <label>Yangi PDF (ixtiyoriy, 15 MB gacha)<input type="file" accept=".pdf,application/pdf" name="pdf"></label>
 <label>Yangi javoblar kaliti (ixtiyoriy)<textarea rows="5" name="key_text" maxlength="100000" placeholder="1. A&#10;2. B&#10;36. 2 | 0.5"></textarea></label>
 <p>Bo‘sh qoldirilsa, PDF va kalit o‘zgarmaydi. Ishlangan testda yangi PDF yoki kalit alohida versiya yaratadi. Eski test arxivlanadi, natijalar va sotib olingan ruxsatlar saqlanadi.</p>`
     : `<label>Savollar · PDF (15 MB gacha)<input type="file" accept=".pdf,application/pdf" name="pdf"></label>
 <small>Savollar alohida tarqatilgan bo‘lsa, PDF shart emas.</small>
 <label>Javoblar kaliti<textarea rows="5" required name="key_text" maxlength="100000" placeholder="1-3. ABC&#10;4. D&#10;33. AC&#10;36. 2 | 0.5"></textarea></label>
 <small>1–32 uchun bitta A–D, 33–35 uchun bir yoki bir nechta harf, 36 dan boshlab yozma javob. Ikki qismni | bilan ajrating.</small>
 <div class="line"><button type="button" id="verify">Kalitni tekshirish</button><span id="verified"></span></div>`
 }
 <button class="primary">${t ? 'Saqlash' : 'Testni e’lon qilish'}</button>
 </form>`);
  async function verify() {
    const r = await api('key', { key_text: $('editor').elements.key_text.value });
    $('verified').textContent = '✓ ' + r.count + ' ta savol';
    $('err').textContent = '';
    return r.count;
  }
  if (!t) {
    $('verify').onclick = () => verify().catch((e) => ($('err').textContent = e.message));
    $('editor').elements.key_text.oninput = () => {
      $('verified').textContent = '';
      $('err').textContent = '';
    };
  }
  bind('editor', async (d) => {
    const body = {
      title: d.title,
      subject: window.KaiserSubjects.canonical(d.subject),
      duration_seconds: Number(d.minutes) * 60,
      coin_price: Number(d.price),
    };
    if (t) {
      if (d.pdf.size) {
        if (d.pdf.size > 15 * 1024 * 1024) throw Error('Fayl 15 MB dan katta.');
        body.pdf_name=d.pdf.name;
        body.pdf_base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('PDF o‘qilmadi.'));reader.readAsDataURL(d.pdf);});
      }
      if(d.key_text.trim()) { await api('key',{key_text:d.key_text}); body.key_text=d.key_text; }
      if((body.pdf_base64 || body.key_text) && !confirm('PDF yoki kalit almashtirilsinmi? Ishlangan testning eski versiyasi saqlanadi.')) return;
      const r=await api('tests/' + t.id, { ...body, is_active: !!d.active }, 'PATCH');
      if(r.version_created) { modal.close(); toast('Yangi test versiyasi yaratildi. Eski natijalar saqlandi.'); return navigate('tests'); }
    } else {
      const count = await verify();
      if (d.pdf.size > 15 * 1024 * 1024) throw Error('Fayl 15 MB dan katta.');
      if (
        !confirm(
          count +
            ' ta savol · ' +
            (d.pdf.size ? d.pdf.name : 'PDF biriktirilmagan') +
            ' · ' +
            d.price +
            ' coin. E’lon qilinsinmi?',
        )
      )
        return;
      if (d.pdf.size) {
        body.pdf_name = d.pdf.name;
        body.pdf_base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result.split(',')[1]);
          reader.onerror = () => reject(Error('PDF o‘qilmadi.'));
          reader.readAsDataURL(d.pdf);
        });
      }
      await api('tests/from-key-text', { ...body, key_text: d.key_text });
    }
    modal.close();
    toast(t ? 'Test saqlandi' : 'Test e’lon qilindi');
    navigate('tests');
  });
}
function ieltsEditor(t){
  open(`<h2>${t?'IELTS testini tahrirlash':'IELTS HTML yuklash'}</h2><form id="ieltsEditor">
    <label>Test nomi<input name="title" required maxlength="120" value="${esc(t?.title||'')}" placeholder="Passage nomi"></label>
    ${t?'<p>HTML mazmunini almashtirish uchun yangi test yuklang. Eski natijalar saqlanadi.</p><label class="check"><input type="checkbox" name="active" '+(t.is_active?'checked':'')+'> Ilovada ko‘rsatish</label>':
    '<label>Bo‘lim<select name="section" id="ieltsAdminSection"><option value="p1">Passage 1</option><option value="p2">Passage 2</option><option value="p3">Passage 3</option><option value="mock">Mock — to‘liq test</option></select></label><label>Test turi<select name="kind" id="ieltsAdminKind"><option value="reading">Reading</option><option value="listening">Listening</option></select></label><label>HTML fayl (1 MB gacha)<input name="html" type="file" accept=".html,.htm,text/html" required></label><label>Listening audio (ixtiyoriy, 12 MB gacha)<input name="audio" type="file" accept=".mp3,.m4a,.wav,.ogg,.webm,audio/*"></label><label>Server uchun javoblar kaliti (ixtiyoriy)<textarea name="key_text" rows="5" placeholder="q1: TRUE&#10;q2: answer | alternative"></textarea></label><small>Oddiy q1/q2 kalitli HTML fayllardan tizim kalitni avtomatik aniqlashi mumkin. Boshqa fayllarda o‘z Check Answers tugmasi ishlaydi; serverga natija saqlash uchun maydon nomlari mos kalit kiriting. HTML ichidagi tashqi internet resurslari bloklanadi.</small>'}
    <label>Javoblar tahlili (ixtiyoriy, har qatorda q1: izoh)<textarea name="explanation_text" rows="6" placeholder="q1: Matnning B paragrafida sabab tushuntirilgan.">${esc(Object.entries(t?.ielts_explanations||{}).map(([k,v])=>k+": "+v).join("\n"))}</textarea></label><small>Izohlar test yakunlangandan keyin ko‘rinadi. Izoh kiritilmagan savollar uchun javob kaliti bilan taqqoslash beriladi.</small>
    <div class="fields"><label>Vaqt (daqiqa)<input id="ieltsMinutes" type="number" name="minutes" min="1" max="1440" value="${t?Math.round(t.duration_seconds/60):20}" required></label><label>Narx (coin)<input name="price" type="number" min="0" max="100000" value="${t?.coin_price||0}" required></label></div>
    <button class="primary">Saqlash</button></form>`);
  if(!t){
    const sync=()=>{const section=$('ieltsAdminSection'),kind=$('ieltsAdminKind');if(kind.value==='listening')section.value='mock';$('ieltsMinutes').value=section.value==='mock'?(kind.value==='listening'?40:60):20;};
    $('ieltsAdminSection').onchange=()=>{if($('ieltsAdminSection').value!=='mock')$('ieltsAdminKind').value='reading';sync();};$('ieltsAdminKind').onchange=sync;
  }
  bind('ieltsEditor',async d=>{
    const body={title:d.title,subject:'IELTS',duration_seconds:Number(d.minutes)*60,coin_price:Number(d.price),explanation_text:d.explanation_text||''};
    if(t){await api('tests/'+t.id,{...body,is_active:!!d.active},'PATCH');}
    else{
      if(!d.html.size||d.html.size>1024*1024)throw Error('HTML fayl 1 MB gacha bo‘lishi kerak.');
      body.html=await d.html.text();body.section=d.section;body.kind=d.kind;body.key_text=d.key_text;
      if(d.audio.size){
        if(d.audio.size>12*1024*1024)throw Error('Audio 12 MB dan katta.');
        const mime={'mp3':'audio/mpeg','m4a':'audio/mp4','wav':'audio/wav','ogg':'audio/ogg','webm':'audio/webm'}[d.audio.name.split('.').pop().toLowerCase()];
        if(!mime)throw Error('MP3, M4A, WAV, OGG yoki WEBM fayl tanlang.');
        body.audio_mime=mime;body.audio_base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(Error('Audio o‘qilmadi.'));reader.readAsDataURL(d.audio);});
      }
      const r=await api('ielts',body);toast(r.question_count?'IELTS yuklandi · '+r.question_count+' ta javob kaliti':'IELTS yuklandi · HTML ichida tekshiriladi');
    }
    modal.close();await navigate('tests');
  });
}
function stars(d) {
  const balance=d.live
    ? `<h2 class="gold">${esc(d.live.stars)} ⭐</h2><b>Taxminan $${esc(d.live.usd)} USD</b>
       <small>${date(d.live.checked)} · Toshkent</small>
       <p>1 ⭐ ≈ $0.013. Balansning bir qismi hali yechishga tayyor bo‘lmasligi mumkin.</p>`
    : '<p>Telegram balansini olib bo‘lmadi. Qayta yangilang.</p>';
  box.innerHTML = `<section class="panel"><div class="tools"><b>Botning Stars balansi</b>
    <button id="refreshStars">Yangilash</button></div>${balance}</section>
 <section class="panel"><div class="tools"><div><span class="chip ${d.enabled ? '' : 'warn'}">${d.enabled ? 'Xaridlar faol' : 'Xaridlar o‘chiq'}</span><h3>${d.totals.orders} ta qaytarilmagan xarid · ${money(d.totals.stars)} ★</h3></div><button id="toggle" class="primary" ${!d.ready && !d.enabled ? 'disabled' : ''}>${d.enabled ? 'Xaridlarni o‘chirish' : 'Xaridlarni yoqish'}</button></div>
 <p>${d.ready ? 'Yoqilganda foydalanuvchilar haqiqiy Telegram Stars sarflaydi. Avval doimiy baza va zaxira nusxalarini sozlang.' : 'Avval Telegram botni ulang.'}</p>
 ${lines(d.packages.map((p) => [p.title, p.coins + ' coin', '<b class="gold">' + p.stars + ' ★</b>']))}</section>
 ${ticketList(d)}
 <h3>Oxirgi 100 ta buyurtma</h3>${table(
   ['Xarid', 'Profil', 'Stars', 'Coin', 'Holat', 'Sana', ''],
   d.payments.map((p) => [
     '#' + p.id,
     idline(p)+contactButtons(p),
     p.stars,
     p.coins,
     p.refunded_at
       ? 'Qaytarilgan'
       : p.status === 'paid'
         ? 'To‘langan'
         : p.status === 'cancelled' || Date.now() - Date.parse(p.created_at) > 1800000
           ? 'Yopilgan'
           : 'Kutilmoqda',
     date(p.created_at),
     p.status === 'paid' && !p.refunded_at ? '<button data-refund="' + p.id + '">Qaytarish</button>' : '',
   ]),
 )}`;
  $('refreshStars').onclick=()=>navigate('stars');
  box.querySelectorAll('[data-refund]').forEach(
    (b) =>
      (b.onclick = async () => {
        const p = d.payments.find((x) => x.id === b.dataset.refund);
        const answer = prompt(
          `${p.first_name} (ID ${p.telegram_id}) hisobidan ${p.coins} coin ayirilib, ${p.stars} Stars qaytariladi. Buni bekor qilib bo‘lmaydi. Tasdiqlash uchun ${p.id} raqamini kiriting.`,
        );
        if (answer !== p.id) return;
        b.disabled = true;
        try {
          await api('refund/' + p.id, { confirm: answer });
          toast('Stars qaytarildi.');
          navigate('stars');
        } catch (e) {
          b.disabled = false;
          toast(e.message);
        }
      }),
  );
  $('toggle').onclick = async (e) => {
    if (
      !confirm(
        d.enabled
          ? 'Yangi Stars xaridlari o‘chirilsinmi?'
          : 'Haqiqiy Telegram Stars to‘lovlarini shu narxlarda yoqasizmi?',
      )
    )
      return;
    e.target.disabled = true;
    try {
      await api('sales', { enabled: !d.enabled });
      navigate('stars');
    } catch (err) {
      toast(err.message);
      e.target.disabled = false;
    }
  };
  bindSupport(d);
}
function bindSupport(d){
  profileLinks();
  box.querySelectorAll('[data-chat]').forEach(b=>b.onclick=()=>conversation(b.dataset.chat));
  box.querySelectorAll('[data-resolve]').forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm('Murojaat hal bo‘ldimi?')) return;
        try {
          await api('support/' + b.dataset.resolve, {
            opened_at: d.tickets.find((x) => x.telegram_id === b.dataset.resolve).opened_at,
          });
          navigate(page);
        } catch (e) {
          toast(e.message);
        }
      }),
  );
}
$('return').onclick = () => {
  if (token) sessionStorage.setItem('kaiser_admin_return', token);
};
if (tg?.initData || token) startAdmin();


function ai(d) {
  box.innerHTML=`<section class="panel"><h2>KAISER AI · Cloudflare Free</h2>
    <p><b>${d.enabled?'Bepul token saqlangan':'Bepul AI ulanmagan'}</b></p><small>So‘nggi sozlash: ${date(d.updated_at)}</small>
    <p>Quyidagi sozlamalar Cloudflare Workers Free uchun. OpenAI maslahatchisi Render serverida alohida boshqariladi. Pullik tarif aniqlansa yoki tarifni tekshirib bo‘lmasa, AI so‘rov yubormaydi.</p>
    <p><a href="https://dash.cloudflare.com/" target="_blank" rel="noopener noreferrer">Cloudflare dashboard</a> → Workers AI → Use REST API. Account ID va token oling. Token faqat kerakli hisobga cheklansin: Workers AI Read/Edit va Billing Read (tarifni tekshirish uchun). Billing Write kerak emas. To‘lov kartasi va Paid rejani ulamang.</p>
    <p id="ai-notice" role="status" aria-live="polite"></p>
    <form id="ai-config" autocomplete="off"><label for="ai-account">Cloudflare Account ID</label><input id="ai-account" required autocomplete="off" spellcheck="false" maxlength="32" placeholder="32 belgili Account ID"><label for="ai-key">Workers AI API token</label><input id="ai-key" type="password" required autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="256" placeholder="API token"><label><input id="ai-free-plan" type="checkbox" required> Workers Free tarifidan foydalanaman, pullik tarifga o‘tmayman.</label><button class="primary" type="submit">Bepul AI ulash va tekshirish</button></form>
    <div class="tools">${d.configured?'<button id="ai-check">Ulanishni tekshirish</button>':''}${d.stored?'<button id="ai-remove">Saqlangan tokenni o‘chirish</button>':''}</div><small>Token shifrlangan holda serverda saqlanadi va qayta ko‘rsatilmaydi.</small></section>`;
  const run=generation;
  const action=async(work)=>{
    const buttons=Array.from(box.querySelectorAll('button'));buttons.forEach(b=>b.disabled=true);
    const notice=$('ai-notice');notice.textContent='Tekshirilmoqda…';
    try{const r=await work();if(run!==generation)return;if(r.refresh){ai(r.data);$('ai-notice').textContent=r.message;}else notice.textContent=r.message;}
    catch(e){if(run===generation)notice.textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}
  };
  $('ai-config').onsubmit=e=>{
    e.preventDefault();const field=$('ai-key'),key=field.value.trim(),account=$('ai-account').value.trim(),freePlan=$('ai-free-plan').checked;field.value='';
    action(async()=>{const r=await api('ai-settings',{account,key,freePlan});return {refresh:true,data:r,message:r.check.message};});
  };
  if($('ai-check'))$('ai-check').onclick=()=>action(async()=>({message:(await api('ai-settings/check',{})).message}));
  if($('ai-remove'))$('ai-remove').onclick=()=>{if(!confirm('Bepul AI tokenini o‘chirasizmi?'))return;action(async()=>({refresh:true,data:await api('ai-settings',undefined,'DELETE'),message:'Token o‘chirildi. AI to‘xtatildi.'}));};
}

function prizes(d){
  const state={pending:'Kutilmoqda',sending:'Coin band qilingan',review:'Tekshiring',returned:'Coin qaytarildi',sent:'Yuborildi',rejected:'Rad etildi'};
  const rows=d.orders.map(o=>{
    const wait=o.stars>d.budget;
    const action=(key,label,disabled=false)=>`<button data-order="${o.id}" data-action="${key}" ${disabled?'disabled':''}>${label}</button>`;
    const buttons=o.state==='pending'
      ?action('approve',wait?'Budjet yetmaydi':'Tasdiqlash · '+o.stars+' ⭐',wait)+action('reject','Rad etish')
      :o.manual&&o.state==='sending'?`<a href="tg://user?id=${o.telegram_id}">Profilni ochish</a> `+action('sent','Yubordim')+action('returned','Yubormadim · qaytarish')
      :o.stale||o.state==='review'?action('sent','Yetkazilgan')+action('returned','Coinni qaytarish'):'';
    const notice=o.notified===true?'Adminga xabar berildi':o.notified===false?'Telegramga yetmadi':'Xabar tasdiqlanmagan';
    return ['#'+o.id+'<small>'+date(o.created_at)+'</small>',idline(o),esc(o.title)+'<small>'+o.price+' coin · '+o.stars+' ⭐</small>',state[o.state]+'<small>'+notice+'</small>',buttons]
  });
  box.innerHTML=`<section class="panel"><div class="tools"><b>Budjet · ${d.budget} ⭐</b><button id="reloadOrders">Yangilash</button></div><p>Limit qaytarilmagan Stars tushumining 30% ini tashkil etadi. Tasdiqlasangiz, bot sovrinni o‘z balansidan yuboradi. Eski qo‘lda band qilingan so‘rovlarni alohida yakunlang.</p></section>`+
    table(['So‘rov','Foydalanuvchi','Sovrin','Holat','Amal'],rows,'Hali so‘rov kelmagan.');
  $('reloadOrders').onclick=()=>navigate('prizes');
  box.querySelectorAll('[data-order]').forEach(b=>b.onclick=async()=>{
    const {order,action}=b.dataset,o=d.orders.find(v=>String(v.id)===order);
    const prompt={approve:o.telegram_id+' ga '+o.title+' yuborilsinmi? Botdan '+o.stars+' ⭐ va foydalanuvchidan '+o.price+' coin yechiladi. Yuborishni bekor qilib bo‘lmaydi.',reject:'So‘rov rad etilsinmi? Coin yechilmaydi.',sent:'ID '+o.telegram_id+' ga '+o.title+' yuborganingizni tasdiqlaysizmi? Bot hech narsa yubormaydi.',returned:'Sovrin yuborilmaganmi? Coin qaytariladi.'};
    if(!confirm('#'+order+' · '+prompt[action]))return;
    b.disabled=true;
    try{const r=await api('prizes/'+order,{action});toast(state[r.state]);if(page==='prizes')await navigate('prizes')}
    catch(e){toast(e.message);b.disabled=false}
  })
}

async function startAdmin(){
  const query=new URLSearchParams(location.search),id=query.get('help');
  if(!/^[1-9]\d{0,17}$/.test(id||''))return navigate(query.has('prizes')?'prizes':'home');
  await navigate('help');
  if(!$('layout').hidden)await conversation(id);
}
function telegramProfile(u){
  if(!/^[a-z0-9_]{4,32}$/i.test(u.username||''))return '';
  return `<a href="https://t.me/${u.username}" target="_blank" rel="noopener">@${u.username} ↗</a>`
}
function contactButtons(u){
  return `<div class="tools" style="flex-wrap:wrap">${telegramProfile(u)} ${profileButton(u.telegram_id)}
    <button class="primary" data-chat="${u.telegram_id}">Javob yozish</button></div>`;
}
function ticketList(d){
  return '<h3>Ochiq murojaatlar · '+d.tickets.length+'</h3><section class="panel">'+
    (d.tickets.map(t=>`<article style="padding:14px 0;border-bottom:1px solid #344356;overflow-wrap:anywhere">
    <b>ID ${t.telegram_id}</b><small>${date(t.opened_at)}</small><p>${esc(t.message)}</p>
    ${contactButtons(t)}<button data-resolve="${t.telegram_id}">Yopish</button></article>`).join('')||'Ochiq murojaat yo‘q.')+'</section>'
}
function help(d){
  box.innerHTML='<button id="refreshHelp">Yangilash</button>'+ticketList(d);
  $('refreshHelp').onclick=()=>navigate('help');
  bindSupport(d)
}
async function conversation(id){
  try{
    const d=await api('help/'+id);
    const log=d.history.map(m=>`<div style="padding:10px;overflow-wrap:anywhere;white-space:pre-wrap"><small>${m.outgoing?'Admin':'Foydalanuvchi'} · ${date(m.created_at)}</small>${esc(m.body)}</div>`).join('');
    open(`<h2>KAISER Help</h2><b>ID ${id}</b> ${telegramProfile(d.user||{})}
      <div id="thread" style="max-height:36vh;overflow:auto">${log||esc(d.ticket?.message||'Yangi suhbat')}</div>
      <form id="replyForm"><label>Bot nomidan xabar<textarea name="text" required rows="4" maxlength="3000"></textarea></label>
      <button class="primary" type="submit">Telegramga yuborish</button>
      <button type="button" id="reloadThread">Yangilash</button></form>`);
    $('thread').scrollTop=$('thread').scrollHeight;
    $('reloadThread').onclick=()=>conversation(id);
    bind('replyForm',async data=>{
      const r=await api('help/'+id,{text:data.text});
      $('replyForm').reset();
      toast(r.logged?'Telegramga yuborildi':'Yuborildi, tarixga saqlanmadi');
      if(modal.open)await conversation(id);
    })
  }catch(e){toast(e.message)}
}

document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="https://t.me/"]');
  if(link&&tg?.initData&&tg.openTelegramLink){
    try{tg.openTelegramLink(link.href);e.preventDefault()}catch{}
  }
});

function satPrices(data) {
 box.innerHTML='<section class="panel" style="padding:16px"><h2>KAISER SAT · 69–100</h2><p>Admin sifatida barcha mocklarni bepul ishlaysiz. Bu yerda o‘zgartirilgan narx barcha foydalanuvchilarga amal qiladi. Sotib olingan mock doim ochiq qoladi.</p><p id="satCount"></p><div id="satRows"></div></section>';
 const count=()=>{$('satCount').textContent=data.filter(m=>m.price===0).length+' ta bepul · '+data.filter(m=>m.price===30).length+' ta pullik'};
 count();
 for(const m of data){
   const row=document.createElement('div'),label=document.createElement('strong'),button=document.createElement('button');
   row.style.cssText='display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid #8296ad44';
   const show=()=>{label.textContent='Mock '+m.id.slice(4)+' · '+(m.price?'30 tanga':'Bepul');button.textContent=m.price?'Bepul ochish':'30 tanga qilish';button.className=m.price?'primary':''};
   show(); row.append(label,button);$('satRows').append(row);
   button.onclick=async()=>{
     const price=m.price?0:30;
     if(!confirm(m.title+' — '+(price?'yangi xaridorlar uchun 30 tanga qilinsinmi?':'hamma uchun bepul ochilsinmi?')))return;
     button.disabled=true;
     try{const saved=await api('sat-pricing',{mockId:m.id,price});m.price=saved.price;show();if(page==='satPrices')count();toast('Mock '+m.id.slice(4)+' narxi saqlandi')}
     catch(e){toast(e.message)}finally{button.disabled=false}
   };
 }
}
