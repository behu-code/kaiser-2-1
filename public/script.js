const $ = (id) => document.getElementById(id);
const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
const TOKEN_KEY = 'kaiser_session_v2';
let sessionToken = sessionStorage.getItem('kaiser_admin_return') || localStorage.getItem(TOKEN_KEY) || '';
let currentUser = null,
  isAdmin = false;
let testsCache = [];
let satMockCount = 0;
let satOfficialCount = 0;
let selectedSubject = null;
let ieltsSection = 'p1';
let ieltsOpen = null;
const ieltsSections = [['p1','Passage 1'],['p2','Passage 2'],['p3','Passage 3'],['mock','Mock · Reading / Listening']];
const subjects = window.KaiserSubjects;
const views = ['dashboard', 'leaderboard', 'history', 'shop', 'profile', 'rewards', 'exam', 'ieltsPractice', 'result', 'games', 'gameplay', 'satExam', 'satOfficial', 'kaiserAI'];
function showView(id) {
  if (id !== 'kaiserAI' && !$('kaiserAI').hidden) window.KaiserAI?.leave();
  if (id !== 'satOfficial' && !$('satOfficial').hidden) window.KaiserSatOfficial?.leave();
  if (id !== 'satExam' && !$('satExam').hidden) window.KaiserSat?.leave();
  if (id !== 'gameplay' && !$('gameplay').hidden) window.KaiserArcade?.leave();
  $('profileBtn').disabled = ['exam','ieltsPractice','gameplay','satExam','satOfficial'].includes(id);
  if (tg?.BackButton && tg.isVersionAtLeast?.('6.1')) {
    if (id === 'dashboard') tg.BackButton.hide();
    else tg.BackButton.show();
  }
  views.forEach((v) => {
    const el = $(v);
    if (el) el.hidden = v !== id;
  });
  $('bottomNav').hidden = ['exam', 'ieltsPractice', 'result', 'gameplay', 'satExam', 'satOfficial'].includes(id);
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
    sessionStorage.removeItem('kaiser_admin_return');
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
      sessionStorage.removeItem('kaiser_admin_return');
      sessionStorage.removeItem('kaiser_admin');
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
      '<p>Telegram orqali kirish hozircha ishlamayapti. Birozdan keyin qayta urinib ko‘ring.</p>';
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
    const [me, tests, missions, satMocks, official] = await Promise.all([api('/api/me'), api('/api/tests'), api('/api/rewards'), api('/api/sat/mocks').catch(()=>null),api('/api/sat/official').catch(()=>null)]);
    if(Array.isArray(official?.resources))satOfficialCount=official.resources.length;
    if(Array.isArray(satMocks))satMockCount=satMocks.length;
    const available = missions
      .filter((x) => !x.claimed && x.progress === x.target)
      .reduce((n, x) => n + x.coins, 0);
    $('bonusHint').textContent = available
      ? 'Sizga +' + available + ' coin tayyor. Mukofotni oling!'
      : 'Mukofotlar va coin tarixi';
    $('welcomeName').textContent = me.first_name || 'O‘quvchi';
    currentUser = me;
    testsCache = tests;
    renderSubjects();
    $('coinBalance').textContent = me.coins;
    $('statCoins').textContent = me.coins;
    $('statTests').textContent = me.completed || 0;
    $('statAverage').textContent = me.average == null ? '—' : Math.round(me.average) + '%';
    renderTests();
    if (!$('shop').hidden) renderShop();
  } catch (e) {
    toast(e.message);
  }
}
function renderSubjects() {
  const catalog = subjects.list(testsCache);
  const grid = $('subjectGrid');
  if (selectedSubject && !catalog.some(item => item.key === selectedSubject)) selectedSubject = null;
  $('subjectTotal').textContent = (testsCache.length+msArchive().length+satMockCount+satOfficialCount) + ' ta test';
  grid.replaceChildren();
  for (const item of catalog) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'subject-card subject-' + item.accent;
    b.dataset.subject = item.key;
    b.setAttribute('aria-pressed', String(selectedSubject === item.key));
    const icon = document.createElement('span');
    icon.className = 'subject-icon';
    icon.setAttribute('aria-hidden','true');
    icon.textContent = item.glyph;
    const copy = document.createElement('span');
    copy.className = 'subject-copy';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const count = document.createElement('small');
    count.textContent = (item.count + msArchive().filter(r=>subjects.key(r[0])===item.key).length + (item.key===subjects.key('SAT')?satMockCount+satOfficialCount:0)) + ' ta test';
    copy.append(name,count);
    const arrow = document.createElement('span');
    arrow.className = 'subject-arrow';
    arrow.setAttribute('aria-hidden','true');
    arrow.textContent = '›';
    b.append(icon,copy,arrow);
    b.onclick = () => {
      selectedSubject = item.key;
      $('search').value = '';
      $('filter').value = 'all';
      for (const card of grid.querySelectorAll('button')) card.setAttribute('aria-pressed',String(card.dataset.subject === selectedSubject));
      renderTests();
      const heading = $('subjectTests');
      if (heading.getBoundingClientRect().top > innerHeight - 180) heading.scrollIntoView({behavior:'smooth',block:'start'});
    };
    grid.appendChild(b);
  }
}
$('changeSubject').onclick = () => {
  selectedSubject = null;
  renderSubjects();
  renderTests();
  $('subjectCatalog').scrollIntoView({behavior:'smooth',block:'start'});
  $('subjectGrid').querySelector('button')?.focus({preventScroll:true});
};
function renderTests() {
  const box = $('testList'),
    query = $('search').value.trim().toLowerCase(),
    filter = $('filter').value;
  box.replaceChildren();
  const count = testsCache.filter((t) => t.resumable).length;
  $('welcomeHint').textContent = count
    ? `${count} ta testni davom ettirishingiz mumkin.`
    : 'Bugun qaysi testni ishlaysiz?';
  const catalog = subjects.list(testsCache);
  const selected = catalog.find(item => item.key === selectedSubject);
  $('subjectTests').hidden = !selected;
  $('satCatalog').hidden = selectedSubject!==subjects.key('SAT');
  if (!$('satCatalog').hidden) window.KaiserSat?.catalog(query,filter);
  if (!selected) { $('totalTests').textContent = ''; $('ieltsSections').hidden=true; $('ieltsHistory').hidden=true; return; }
  $('selectedSubjectTitle').textContent = selected.name + ' testlari';
  const isIelts=selectedSubject===subjects.key('IELTS');
  $('ieltsSections').hidden=!isIelts;
  $('ieltsHistory').hidden=true;
  const allSubjectTests=testsCache.filter(t => subjects.key(t.subject) === selectedSubject);
  if(isIelts) {
    const group=$('ieltsSections');group.replaceChildren();
    for(const [key,label] of ieltsSections){
      const b=document.createElement('button');b.type='button';b.className='ielts-tab';b.setAttribute('aria-pressed',String(key===ieltsSection));
      b.textContent=label+' · '+allSubjectTests.filter(t=>(t.ielts_section||'mock')===key).length;
      b.onclick=()=>{ieltsSection=key;$('search').value='';$('filter').value='all';renderTests();};group.append(b);
    }
    const history=document.createElement('button');history.type='button';history.className='ielts-tab';history.textContent='IELTS natijalarim';history.onclick=loadIeltsHistory;group.append(history);
  }
  const subjectTests=isIelts?allSubjectTests.filter(t=>(t.ielts_section||'mock')===ieltsSection):allSubjectTests;
  const tests = subjectTests
    .filter(
      (t) =>
        (t.title + ' ' + t.subject).toLowerCase().includes(query) &&
        (filter === 'all' ||
          (filter === 'resumable' ? t.resumable : filter === 'free' ? t.coin_price === 0 : t.coin_price > 0)),
    )
    .sort((a, b) => Number(b.resumable) - Number(a.resumable));
  const archive=msArchive().filter(r=>subjects.key(r[0])===selectedSubject);
  const visible=archive.filter(r=>['all','free'].includes(filter)&&[r[0],r[1],r[4]||'MS mini-mock','milliy sertifikat norasmiy'].join(' ').toLowerCase().includes(query));
  msCards(box,visible);
  $('totalTests').textContent = (selectedSubject===subjects.key('SAT')?satMockCount+' ta adaptiv mock · '+satOfficialCount+' ta rasmiy mashq'+(subjectTests.length?' · '+subjectTests.length+' ta PDF':''):(tests.length+visible.length) + ' / ' + (subjectTests.length+archive.length) + ' ta test');
  if (!tests.length) {
    if(visible.length)return;
    if(selectedSubject===subjects.key('SAT'))return;
    box.innerHTML =
      '<div class="empty">' +
      (subjectTests.length
        ? 'Mos test topilmadi. Qidiruv yoki filtrni o‘zgartiring.'
        : isAdmin
          ? 'Bu fan uchun hali test yuklanmagan. Admin panel orqali test qo‘shing.'
          : 'Bu fan uchun hali test yuklanmagan.') +
      '</div>';
    return;
  }
  tests.forEach((t) => {
    const card = document.createElement('article');
    card.className = 'test-card' + (t.resumable ? ' resume' : '');
    card.innerHTML = `<div class="test-top"><span class="subject-tag">${escapeHtml(subjects.canonical(t.subject))}</span><span class="price-tag">${t.resumable ? '● Davom etmoqda' : t.coin_price > 0 ? (t.unlocked ? 'Ochilgan' : `◈ ${t.coin_price} coin`) : 'Bepul'}</span></div>
 <h4>${escapeHtml(t.title)}</h4><p>${t.ielts_section ? (t.ielts_kind==='listening'?'Listening':'Reading')+' · HTML'+(t.question_count?' · '+t.question_count+' ta savol':'') : t.question_count+' ta savol'} · ${Math.round(t.duration_seconds / 60)} daqiqa</p>
 <button class="primary-btn full">${t.unlocked ? (t.resumable ? 'Davom ettirish' : 'Testni boshlash') : `${t.coin_price} coin bilan ochish`} <span aria-hidden="true">→</span></button>`;
    card.querySelector('button').onclick = () => (t.unlocked ? (t.ielts_section?openIelts(t):startTest(t)) : unlockTest(t));
    box.appendChild(card);
  });
}
$('search').oninput = renderTests;
$('filter').onchange = renderTests;
function ieltsResultLabel(r){
  const band=r.band!=null?' · Taxminiy Band '+Number(r.band).toFixed(1):'';
  return r.score+'/'+r.total+' · '+Number(r.percent??(r.total?r.score/r.total*100:0)).toFixed(1)+'%'+band;
}
function ieltsReviewContent(container,r){
  container.replaceChildren();
  const stats=document.createElement('div');stats.className='review-summary';stats.textContent=ieltsResultLabel(r);container.append(stats);
  if(!Array.isArray(r.review)){const note=document.createElement('p');note.className='muted';note.textContent='Bu eski natijada javoblar tafsiloti saqlanmagan.';container.append(note);return;}
  const wrong=r.review.filter(w=>!w.correct),right=r.review.filter(w=>w.correct);
  function group(title,rows,open){
    const details=document.createElement('details');details.className='review-group';details.open=open;
    const summary=document.createElement('summary');summary.textContent=title+' ('+rows.length+')';details.append(summary);
    for(const row of rows){
      const card=document.createElement('article');card.className='review-answer '+(row.correct?'review-right':'review-wrong');
      const head=document.createElement('b');head.textContent=(row.field.match(/^q(\d+)$/i)?.[1]||row.field)+'-savol · '+(row.correct?'To‘g‘ri':row.given?'Xato':'Javobsiz');
      const given=document.createElement('p');given.textContent='Sizning javobingiz: '+(row.given||'—');
      const expected=document.createElement('p');expected.textContent='To‘g‘ri javob: '+row.right;
      const explanation=document.createElement('p');explanation.className='review-explanation';explanation.textContent=(row.has_explanation?'Izoh: ':'Tekshiruv: ')+row.explanation;
      card.append(head,given,expected,explanation);details.append(card);
    }
    if(!rows.length){const empty=document.createElement('p');empty.className='muted';empty.textContent=open?'Xato javob yo‘q. Ajoyib!':'Hozircha to‘g‘ri javob yo‘q.';details.append(empty);}
    container.append(details);
  }
  group('Xato va javobsiz savollar',wrong,true);group('To‘g‘ri javoblar va izohlar',right,false);
}
function ieltsHistoryRow(r){
  const row=document.createElement('div');row.className='history-ielts-row';
  const top=document.createElement('div');top.className='list-row';
  const info=document.createElement('div');const title=document.createElement('b');title.textContent=r.title;
  const small=document.createElement('small');small.textContent=fmtDate(r.created_at)+' · IELTS '+(r.ielts_section==='mock'?'Mock':r.ielts_section?.replace('p','Passage ')||'')+' · '+(r.ielts_kind==='listening'?'Listening':'Reading');
  const results=document.createElement('small');results.className='history-band';results.textContent=ieltsResultLabel(r);info.append(title,small,results);top.append(info);row.append(top);
  if(r.has_review){const details=document.createElement('details');details.className='history-review';const summary=document.createElement('summary');summary.textContent='Javoblar tahlili';const content=document.createElement('div');details.append(summary,content);let loaded=false;details.addEventListener('toggle',async()=>{if(!details.open||loaded)return;loaded=true;content.textContent='Yuklanmoqda…';try{ieltsReviewContent(content,await api('/api/ielts/history/'+encodeURIComponent(r.id)));}catch(e){loaded=false;content.textContent=e.message;}});row.append(details);}
  return row;
}
async function loadIeltsHistory(){
  const box=$('ieltsHistory');box.hidden=false;box.textContent='Yuklanmoqda…';
  try{const rows=await api('/api/ielts/history');if(box.hidden)return;
    box.replaceChildren(...rows.map(ieltsHistoryRow));if(!rows.length)box.textContent='Hozircha saqlangan IELTS natijalari yo‘q.';
  }catch(e){box.textContent=e.message;}
}
async function openIelts(t){
  if(ieltsOpen)return;
  const state={id:t.id,nonce:crypto.randomUUID(),fields:[],pending:false};ieltsOpen=state;
  try{
    const data=await api('/api/tests/'+t.id+'/ielts');
    if(ieltsOpen!==state)return;
    state.fields=data.fields;
    $('ieltsFrame').hidden=false;
    $('ieltsTitle').textContent=data.title;
    $('ieltsSave').hidden=!data.fields.length;$('ieltsSave').disabled=false;
    $('ieltsResult').hidden=true;$('ieltsResult').replaceChildren();
    const audio=$('ieltsAudio');audio.hidden=!data.audio;
    if(data.audio)audio.src='data:'+data.audio_mime+';base64,'+data.audio;
    // The uploaded document gets an opaque origin, no app tokens/storage or network access.
    const policy='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\'">';
    const config=JSON.stringify({nonce:state.nonce,fields:state.fields});
    const bridge='<script>(function(){const cfg='+config+';addEventListener("message",function(e){if(e.source!==parent||e.data?.nonce!==cfg.nonce||e.data?.type!=="kaiser-collect")return;const answers={};let matched=0;for(const field of cfg.fields){const nodes=[...document.getElementsByName(field)];const n=nodes[0]||document.getElementById(field);if(!n)continue;matched++;if(n.type==="radio")answers[field]=nodes.find(x=>x.checked)?.value||"";else if(n.type==="checkbox")answers[field]=nodes.filter(x=>x.checked).map(x=>x.value).join(", ");else answers[field]=String(n.value??"").slice(0,300);}parent.postMessage({type:"kaiser-answers",nonce:cfg.nonce,answers,matched},"*");});function watchResult(){const box=document.getElementById("result");if(!box)return;let sent=false;const notify=()=>{if(!sent&&box.classList.contains("show")&&box.textContent.trim()){sent=true;parent.postMessage({type:"kaiser-finished",nonce:cfg.nonce},"*")}};new MutationObserver(notify).observe(box,{attributes:true,childList:true,subtree:true,characterData:true});notify()}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",watchResult,{once:true});else watchResult();})();<\/script>';
    $('ieltsFrame').srcdoc='<!doctype html>'+policy+bridge+data.html;
    showView('ieltsPractice');
  }catch(e){if(ieltsOpen===state){ieltsOpen=null;toast(e.message);}}
}
function closeIelts(){
  if(!ieltsOpen)return;
  clearTimeout(ieltsOpen.timeout);ieltsOpen=null;
  $('ieltsFrame').srcdoc='';const a=$('ieltsAudio');a.pause();a.removeAttribute('src');a.load();
  showView('dashboard');renderTests();
}
$('ieltsExit').onclick=closeIelts;
function finishIelts(){
  if(!ieltsOpen||ieltsOpen.pending||ieltsOpen.submitting||ieltsOpen.saved||!ieltsOpen.fields.length)return;
  const state=ieltsOpen;state.pending=true;$('ieltsSave').disabled=true;
  $('ieltsFrame').contentWindow.postMessage({type:'kaiser-collect',nonce:state.nonce},'*');
  state.timeout=setTimeout(()=>{if(ieltsOpen===state){state.pending=false;$('ieltsSave').disabled=false;toast('HTML javoblarini o‘qib bo‘lmadi.');}},4000);
}
$('ieltsSave').onclick=()=>{if(confirm('Testni yakunlab, javoblarni tekshirasizmi?'))finishIelts();};
window.addEventListener('message',async e=>{
  const state=ieltsOpen;
  if(!state||e.source!==$('ieltsFrame').contentWindow||e.origin!=='null'||e.data?.nonce!==state.nonce)return;
  if(e.data.type==='kaiser-finished'){finishIelts();return;}
  if(!state.pending||state.saved||state.submitting||e.data.type!=='kaiser-answers')return;
  state.submitting=true;clearTimeout(state.timeout);
  try{
    if(e.data.matched!==state.fields.length)throw Error('HTML javob maydonlari kalitga mos emas. Faylning o‘z tekshiruv tugmasidan foydalaning.');
    const r=await api('/api/tests/'+state.id+'/ielts-result',{method:'POST',body:JSON.stringify({answers:e.data.answers})});
    if(ieltsOpen!==state)return;
    state.saved=true;const box=$('ieltsResult');box.hidden=false;ieltsReviewContent(box,r);$('ieltsFrame').hidden=true;$('ieltsAudio').pause();$('ieltsAudio').hidden=true;$('ieltsSave').hidden=true;toast('Natija saqlandi');window.scrollTo(0,0);
  }catch(err){if(ieltsOpen===state){toast(err.message);$('ieltsSave').disabled=false;}}
  finally{state.pending=false;state.submitting=false;}
});
async function unlockTest(t) {
  if (!confirm(`${t.coin_price} coin evaziga “${t.title}” testini ochasizmi?`)) return;
  try {
    await api(`/api/shop/unlock/${t.id}`, { method: 'POST', body: JSON.stringify({ price: t.coin_price }) });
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
      notice.textContent = 'Bepul testlarni yeching va mukofotlar bo‘limidan qo‘shimcha coin oling.';
      packs.innerHTML = '<div class="empty">Stars to‘lovlari hozircha faol emas.</div>';
      return;
    }
    notice.textContent =
      'Coin faqat KAISER testlarini ochish uchun ishlatiladi. Pulga almashtirilmaydi. To‘lov tasdiqlangach coin hisobga tushadi. Qaytarish va yordam uchun botga /paysupport yozing. Voyaga yetmaganlar ota-ona roziligi bilan xarid qilishlari kerak.';
    (config.star_packages || []).forEach((pack) => {
      const c = document.createElement('article');
      c.className = 'test-card';
      c.innerHTML = `<span class="subject-tag">${escapeHtml(pack.title)}</span><h4>${pack.coins.toLocaleString()} KAISER Coins</h4><p>${pack.stars} Telegram Stars</p><button class="primary-btn full">★ ${pack.stars} bilan olish</button>`;
      c.querySelector('button').onclick = async (e) => {
        if (!tg?.initData || !tg?.isVersionAtLeast?.('6.1') || !tg.openInvoice)
          return toast('Xarid uchun ilovani Telegram bot orqali oching.');
        if (
          !confirm(
            `${pack.stars} ⭐ evaziga ${pack.coins} coin olasiz. ${notice.textContent} Shartlarga rozimisiz?`,
          )
        )
          return;
        const b = e.currentTarget;
        b.disabled = true;
        try {
          const r = await api('/api/stars/create', {
            method: 'POST',
            body: JSON.stringify({ package_id: pack.id, accepted: true }),
          });
          tg.openInvoice(r.invoice_url, (status) => {
            b.disabled = false;
            if (status === 'paid' || status === 'pending')
              confirmOrder(r.order_id).catch((e) => toast(e.message));
            else toast(status === 'cancelled' ? 'Xarid bekor qilindi.' : 'To‘lov bajarilmadi.');
          });
        } catch (e) {
          b.disabled = false;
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
function kaiserScore(correct,total) {
  const table=[0,12.4,18.1,22.3,25.6,28.3,30.6,32.6,34.3,35.8,37.2,38.9,40.5,42,43.5,44.9,46.3,47.7,49.1,50.4,51.7,53,54.3,55.6,56.9,58.1,59.3,60.5,61.6,62.55,63.42,64.2,64.97,65.21,66.1,67,67.9,68.85,69.9,70.85,71.9,73,74.2,75.5,76.9,78.4,80,81.8,83.7,85.8,88.1,90.6,93.3,96.4,99,100];
  const x=total>0?Math.max(0,Math.min(55,total===45?(correct<=39?correct:39+(correct-39)*16/6):55*correct/total)):0;
  const a=Math.floor(x),b=Math.ceil(x);
  const score=Number((table[a]+(table[b]-table[a])*(x-a)).toFixed(2));
  const percent=score>=65?100:score>=46?70+(score-46)*30/19:score*70/46;
  const level=score>=70?'A+':score>=65?'A':score>=60?'B+':score>=55?'B':score>=50?'C+':score>=46?'C':'Sertifikat yo‘q';
  return {score:score.toFixed(2),percent:percent.toFixed(2),level};
}
function kaiserLabel(correct,total) {
  const k=kaiserScore(correct,total);
  return k.score+' ball · '+k.percent+'% · '+k.level;
}
async function practiceCertificate(r){const k=kaiserScore(r.score,r.total);if(Number(k.score)<46){toast('Sertifikat uchun kamida 46 ball kerak.');return}if(!confirm('QR havolasini olgan odam fan, test sanasi va natijani ko‘ra oladi. Davom etasizmi?'))return;try{const v=await api('/api/practice-certificate/'+encodeURIComponent(r.certificateId),{method:'POST',body:'{}'});const url=new URL(v.url,location.origin).href;const d=document.createElement('dialog');d.style.cssText='width:min(94vw,700px);max-height:90dvh;overflow:auto;background:white;color:#202020;padding:16px;border:1px solid #b18b40;border-radius:12px';const controls=document.createElement('div');const paper=document.createElement('article');paper.style.cssText='padding:20px;border:3px double #b18b40;text-align:center;font:16px/1.5 Georgia,serif;background:white;color:#202020';const add=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;paper.append(e);return e};const logo=document.querySelector('.brand-mini svg')?.cloneNode(true);if(logo){logo.setAttribute('width','48');logo.setAttribute('height','48');paper.append(logo)}add('h2','KAISER');add('h3','PRACTICE CERTIFICATE');add('p','Rasmiy davlat sertifikati emas');const photo=document.createElement('img');photo.hidden=true;photo.style.cssText='width:100px;height:125px;object-fit:cover;border:1px solid #b18b40';paper.append(photo);add('h2',[currentUser.first_name,currentUser.last_name].filter(Boolean).join(' '));add('p',r.certificateSubject||'');add('p',r.certificateTitle||'');add('h2',k.score+' ball · '+k.level);add('p',k.percent+'%');add('p','Direktor: M. KAISER');const qr=document.createElement('img');qr.alt='Natijani tekshirish QR kodi';qr.width=140;qr.height=140;qr.src='https://api.qrserver.com/v1/create-qr-code/?size=180x180&data='+encodeURIComponent(url);paper.append(qr);const link=document.createElement('a');link.href=url;link.textContent='Natijani tekshirish';link.style.display='block';paper.append(link);add('small','QR faqat test natijasini tasdiqlaydi, rasm va shaxsni emas.');for(const [label,camera] of [['Galereya',false],['Kamera',true]]){const input=document.createElement('input');input.type='file';input.accept='image/*';if(camera)input.setAttribute('capture','user');input.hidden=true;input.onchange=()=>{const f=input.files[0];if(!f||!f.type.startsWith('image/')||f.size>15000000)return;const reader=new FileReader();reader.onload=()=>{photo.src=reader.result;photo.hidden=false};reader.readAsDataURL(f)};const b=document.createElement('button');b.textContent=label;b.onclick=()=>input.click();controls.append(b,input)}const print=document.createElement('button');print.textContent='PDF / Chop etish';print.onclick=()=>{paper.id='practicePrint';const style=document.createElement('style');style.textContent='@media print{body *{visibility:hidden!important}#practicePrint,#practicePrint *{visibility:visible!important}dialog:has(#practicePrint){position:absolute;inset:0;width:100%;max-width:none;max-height:none;border:0;padding:0;overflow:visible}#practicePrint{position:absolute;top:0;left:0;width:100%;box-sizing:border-box}}';document.head.append(style);try{window.print()}finally{style.remove()}};const close=document.createElement('button');close.textContent='Yopish';close.onclick=()=>d.close();controls.append(print,close);d.append(controls,paper);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()}catch(e){toast(e.message)}}
function showResult(r) {
  showView('result');
  $('resultScore').textContent = kaiserScore(r.score,r.total).score+' ball';
  document.getElementById('practiceCertBtn')?.remove();
  if(r.certificateId&&Number(kaiserScore(r.score,r.total).score)>=46){const b=document.createElement('button');b.id='practiceCertBtn';b.className='primary-btn full';b.textContent='KAISER sertifikatini olish';b.onclick=()=>practiceCertificate(r);$('resultMeta').after(b);}
  $('resultPercent').textContent = kaiserLabel(r.score,r.total);
  $('earnedCoins').textContent = `+${r.coins_earned}`;
  $('resultMeta').textContent =
    `Sarflangan vaqt: ${fmtTime(r.elapsed_seconds)} · Global reyting: ${r.global_rank ? `#${r.global_rank}` : '—'} · Balans: ${r.coins_balance} coin`;
  if (!r.coins_earned)
    $('resultMeta').textContent +=
      ' · Coin faqat birinchi yakunlangan urinishda C yoki undan yuqori daraja uchun beriladi.';
  $('coinBalance').textContent = $('statCoins').textContent = r.coins_balance;
  currentUser.coins = r.coins_balance;
  const box = $('wrongAnswers');
  box.innerHTML = '';
  if (!r.wrong.length) box.innerHTML = '<p class="muted">Xato javob yo‘q. Ajoyib!</p>';
  else
    r.wrong.forEach((w) => {
      const d = document.createElement('div');
      d.className = 'wrong-item';
      d.textContent = `${w.n}-savol · Javobingiz: ${w.given} · To‘g‘ri javob: ${w.right} · ${w.given==='—'?'Savol javobsiz qolgan.':'Javob kalitiga mos kelmagan.'}`;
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
    const [ms,ielts,sat,official]=await Promise.all([api('/api/history'),api('/api/ielts/history'),api('/api/sat/history').catch(()=>[]),api('/api/sat/official/history').catch(()=>[])]);
    const rows=[...ms.map(x=>({...x,entryType:'ms',date:x.submitted_at||x.started_at})),...ielts.map(x=>({...x,entryType:'ielts',date:x.created_at})),...sat.map(x=>({...x,entryType:'sat',date:x.created_at})),...official.map(x=>({...x,entryType:'officialSat',date:x.created_at}))].sort((a,b)=>new Date(b.date)-new Date(a.date));
    box.replaceChildren();
    for(const x of rows){
      if(x.entryType==='officialSat'){box.append(window.KaiserSatOfficial.historyRow(x));continue;}
      if(x.entryType==='sat'){box.append(window.KaiserSat.historyRow(x));continue;}
      if(x.entryType==='ielts'){box.append(ieltsHistoryRow(x));continue;}
      const row=document.createElement('div');row.className='list-row';
      row.innerHTML=`<div style="flex:1"><b>${escapeHtml(x.title)}</b><small>${fmtDate(x.started_at)} · ${x.status==='completed'?`${x.score}/${x.total} · ${kaiserLabel(x.score,x.total)}`:x.status==='expired'?'Vaqt tugagan':'Davom etmoqda'}</small></div><span class="pill">${x.elapsed_seconds===null?'—':fmtTime(x.elapsed_seconds)}</span><span class="price-tag">+${x.coins_earned} ◈</span>`;
      box.append(row);
    }
    if(!rows.length)box.textContent='Hali test ishlamagansiz.';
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
  try {
    const r = await api('/api/admin/session', { method: 'POST', body: '{}' });
    sessionStorage.setItem('kaiser_admin', r.token);
    location.assign('/admin/');
  } catch (e) {
    toast(e.message);
  }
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
  if (v === 'games') window.KaiserArcade.openHub();
  else if (v === 'leaderboard') loadLeaderboard();
  else if (v === 'rewards') loadRewards();
  else if (v === 'history') loadHistory();
  else if (v === 'shop') {
    showView('shop');
    refreshDashboard();
  } else if (v === 'dashboard') home();
  else showView(v);
});
$('profileBtn').onclick = loadProfile;
$('logout').onclick = () => {
  sessionStorage.removeItem('kaiser_admin_return');
  sessionStorage.removeItem('kaiser_admin');
  localStorage.removeItem(TOKEN_KEY);
  sessionToken = '';
  location.reload();
};

async function confirmOrder(id) {
  toast('Xarid #' + id + ' tekshirilmoqda…');
  for (let i = 0; i < 10; i++) {
    const order = await api('/api/stars/orders/' + id);
    if (order.status === 'paid' && !order.refunded_at) {
      await refreshDashboard();
      return toast('+' + order.coins + ' coin hisobingizga qo‘shildi!');
    }
    if (order.status === 'cancelled' || order.refunded_at) return toast('Xarid yopildi.');
    await new Promise((r) => setTimeout(r, 1500));
  }
  toast('Xarid #' + id + ' tasdiqlanishi kutilmoqda. Yordam uchun /paysupport');
}
const medal = (
  i,
) => `<svg class="medal" viewBox="0 0 70 78" aria-hidden="true" style="color:${['#65bcff', '#ffcf67', '#ac97ff', '#5fecce', '#ff9376', '#ffcd51'][i]}">
<path d="M10 68 22 36 37 42 25 77 21 65Z M60 68 48 36 33 42 45 77 49 65Z" fill="currentColor" opacity=".7"/>
<path fill="currentColor" d="M35 1 46 6 58 9 61 21 66 32 61 43 58 55 46 58 35 63 24 58 12 55 9 43 4 32 9 21 12 9 24 6Z"/>
<circle cx="35" cy="32" r="23" fill="#0b1b37"/><circle cx="35" cy="32" r="19.5" fill="none" stroke="currentColor" opacity=".5"/>
<use href="#crown" x="22" y="21" width="26" height="22"/></svg>`;
async function loadRewards() {
  showView('rewards');
  $('missionHero').textContent = 'Yuklanmoqda…';
  $('missions').replaceChildren();
  $('ledger').replaceChildren();
  try {
    const [items, ledger, me] = await Promise.all([api('/api/rewards'), api('/api/coins'), api('/api/me')]);
    currentUser = me;
    $('coinBalance').textContent = $('statCoins').textContent = me.coins;
    const done = items.filter((x) => x.claimed).length;
    $('missionHero').innerHTML =
      `<div><div class="eyebrow">JAMI BALANS</div><strong>◈ ${me.coins} coin</strong><p>Har bir testning birinchi yakunlangan urinishida darajaga qarab 2–12 coin. Arcade bilim o‘yinlari uchun kuniga jami 1 coin.</p></div><div class="coinArt"><svg><use href="#crown"/></svg></div>`;
    $('claimTotal').textContent = done + ' / ' + items.length + ' OLINDI';
    items.forEach((item, i) => {
      const ready = item.progress === item.target && !item.claimed;
      const c = document.createElement('article');
      c.className = 'test-card badgeCard' + (ready ? ' ready' : '');
      c.innerHTML = `<div class="badgeHead">${medal(i)}<div><h4>${escapeHtml(item.title)}</h4><b>+${item.coins} coin</b></div></div><p>${escapeHtml(item.description)}</p>
 <div class="meter"><progress value="${item.progress}" max="${item.target}"></progress><small>${item.progress} / ${item.target}</small></div>
 <button class="${ready ? 'primary-btn' : 'secondary-btn'} full" ${ready ? '' : 'disabled'}>${ready ? 'Mukofotni olish' : item.claimed ? '✓ Olindi' : 'Davom etmoqda'}</button>`;
      const b = c.querySelector('button');
      b.onclick = async () => {
        b.disabled = true;
        try {
          await api('/api/rewards/' + item.key + '/claim', { method: 'POST', body: '{}' });
          toast('+' + item.coins + ' coin · ' + item.title);
          if (tg?.isVersionAtLeast?.('6.1')) tg.HapticFeedback?.notificationOccurred('success');
          if (!$('rewards').hidden) await loadRewards();
        } catch (e) {
          toast(e.message);
          b.disabled = false;
        }
      };
      $('missions').appendChild(c);
    });
    $('ledger').innerHTML =
      ledger
        .map(
          (r) =>
            `<div class="list-row"><div><b>${escapeHtml(r.reason)}</b><small>${fmtDate(r.created_at)}</small></div><b class="delta ${r.amount < 0 ? 'debit' : ''}">${r.amount > 0 ? '+' : ''}${r.amount} ◈</b></div>`,
        )
        .join('') || '<div class="empty">Birinchi testingizdan keyin coinlar shu yerda ko‘rinadi.</div>';
  } catch (e) {
    $('missionHero').textContent = e.message;
  }
}
$('bonus').onclick = $('resultRewards').onclick = loadRewards;




function msArchive() {
  const physics='https://www.scribd.com/document/951926531/fizika-milliy-sertifikat';
  const chemistry='https://www.scribd.com/document/943288430/Milliy-Sertifikat-Kitobcha-Kimyosvs';
  const biology='https://www.scribd.com/document/';
  return [
    ['Fizika','13.05.2025 · II smena',physics,[
      ['Atmosfera bosimi 100 kPa. Chuchuk suv sathidan 40 m pastda absolut bosim necha kPa? g = 10 m/s².','500','400','140','100','100 + 1000 × 10 × 40 / 1000 = 500 kPa.'],
      ['30° qiyalikda 2,5 kg yuk sirpanmay turibdi. g = 10 m/s² bo‘lsa, ishqalanish kuchi necha N?','12,5','25','5','0','Muvozanatda F = mg sin 30° = 12,5 N.'],
      ['5 kg yuk 1,6 kN/m bikrlikdagi prujinani necha cm uzaytiradi? g = 10 m/s².','3,125','6,25','0,3125','31,25','x = 50/1600 m = 3,125 cm.']
    ]],
    ['Fizika','13.05.2025 · I smena',physics,[
      ['x(t) = A cos(ωt). Oniy tezlikni belgilang.','−Aω sin(ωt)','Aω sin(ωt)','A cos(ωt)','−Aω² cos(ωt)','Tezlik koordinataning vaqt bo‘yicha hosilasi.'],
      ['Bir xil boshlang‘ich tezlikda sirpanish ishqalanishi koeffitsiyenti 4 baravar bo‘ldi. Gorizontal yo‘ldagi tormoz masofasi qanday o‘zgaradi?','4 marta qisqaradi','4 marta uzayadi','2 marta qisqaradi','O‘zgarmaydi','s = v²/(2μg).'],
      ['x(t) = −10 + 12t − 2t² (SI). t = 0 dan ilk to‘xtashgacha yo‘l necha metr?','18','8','12','36','v = 12 − 4t. Uch sekundda x koordinatasi −10 dan 8 ga yetadi.'],
      ['Bor modelida vodorod elektroni 4 baravar katta radiusli orbitaga o‘tdi. Yangi tezlik qancha?','v/2','v/4','2v','4v','v² radiusga teskari proporsional.']
    ]],
    ['Fizika','22.02.2025',physics,[
      ['Nolga teng bo‘lmagan normal va tangensial tezlanishlar uchun to‘liq tezlanish moduli qanday?','Har ikkala moduldan katta','Kichigiga teng','Kattasiga teng','Ikkalasidan kichik','O‘zaro tik vektorlar uchun a² = aₙ² + aₜ².'],
      ['G‘arbga 5/13 m/s va shimolga 12/13 m/s bilan ketayotgan jismlarning nisbiy tezligi necha m/s?','1','7/13','17/13','13','√(5² + 12²) / 13 = 1.']
    ]],
    ['Fizika','12.10.2024',physics,[
      ['18 km yo‘lni 30 m/s tezlikda o‘tish uchun necha daqiqa kerak?','10','6','60','600','18000 / 30 = 600 sekund.'],
      ['Avtobus 70 km/soat o‘rniga yo‘lning oxirini 50 km/soatda o‘tib, 10 daqiqa kechikdi. Sekin yurish necha daqiqa davom etdi?','35','25','20','50','t − 50t/70 = 10.'],
      ['Bir jinsli prujina yuk ostida x ga cho‘ziladi. Uzunligining 2/3 qismi alohida olinib, unga o‘sha yuk osilsa, cho‘zilish qancha?','2x/3','3x/2','x/3','x','O‘zgarmas kuchda uzayish prujina uzunligiga mutanosib.']
    ]],
    ['Kimyo','28.12.2025 · I smena','https://www.scribd.com/document/1001305526/28-DeKABR-1-SMENA-Original-Savollar',[
      ['Yopiq idishda 3O₂ → 2O₃ jarayoni ketdi. Qaysi kattalik kamayadi?','Molekulalar soni','Atomlar soni','Umumiy massa','Kislorod yadrolari soni','Olti atom saqlanadi, uch molekula o‘rniga ikkita hosil bo‘ladi.'],
      ['Fe₃(PO₄)₂·8H₂O ning molyar massasini g/mol da hisoblang. Fe = 56, P = 31.','502','358','484','520','3 × 56 + 2 × 95 + 8 × 18 = 502.'],
      ['25 °C da 0,6 L 0,2 M HCl ga 0,5 M KOH qo‘shildi. pH 13 bo‘lishi uchun necha mL ishqor kerak? Hajmlar qo‘shiladi.','450','240','360','600','(0,5V − 0,12)/(0,6 + V) = 0,1. V = 0,45 L.'],
      ['Qaysi molekulaning doimiy dipol momenti nolga teng emas?','ClF','SF₆','CS₂','CCl₄','ClF da bog‘ dipolini muvozanatlovchi ikkinchi bog‘ yo‘q.']
    ]],
    ['Kimyo','15.03.2025 · II smena',chemistry,[
      ['K₂SiO₃ ning suvdagi gidrolizini qaysi qo‘shimcha susaytiradi?','NaOH','HCl','HNO₃','HBr','OH⁻ ortishi gidroliz muvozanatini chapga siljitadi.'],
      ['KNO₃ qizdirilganda KNO₂ hosil bo‘ldi. Azot oksidlanish darajasi necha birlik pasaydi?','2','1','3','5','+5 dan +3 ga tushadi.'],
      ['Nisbiy molekulyar massasi 6720 bo‘lgan polipropilenda takroriy bo‘g‘inlar soni qancha?','160','120','240','320','C₃H₆ bo‘g‘ini uchun 6720 / 42 = 160.'],
      ['Biuret sinovi qaysi bog‘lar mavjudligini ko‘rsatadi?','Peptid','Glikozid','Ion','Metall','Ishqoriy muhitda peptid guruhlari Cu²⁺ bilan binafsha kompleks beradi.']
    ]],
    ['Kimyo','28.01.2024',chemistry,[
      ['X₂H₆ dan 0,2 mol olinganda massa 12,4 g chiqdi. XH₄ ning 0,3 moli necha gramm?','9,6','6,4','12,8','3,2','2Ar(X) + 6 = 62. Ar(X) = 28. 0,3 × 32 = 9,6.'],
      ['100 g 18% li osh tuzi eritmasini 0,9% gacha suyultirishga necha gramm suv ketadi?','1900','2000','900','1800','18 / 0,009 − 100 = 1900.'],
      ['0,6 mol C₄Hₓ da 18Nₐ ta proton bor. To‘liq yonishga necha mol O₂ kerak?','3,3','3,6','2,4','5,5','24 + x = 30. C₄H₆ ning bir moliga 5,5 mol O₂ sarflanadi.']
    ]],
    ['Biologiya','29.03.2026 · I smena',biology+'1020376399/2026-Yil-29-Mart-1-Smena-Orginal-Savollari',[
      ['5000 ta sichqonda A, b va C allellari chastotalari mos ravishda 0,7, 0,4 va 0,5. Mustaqil lokuslar va Hardi–Vaynberg muvozanatida Aabbcc genotipining kutilgan soni qancha?','84','168','42','210','5000 × 2 × 0,7 × 0,3 × 0,4² × 0,5² = 84.']
    ]],
    ['Biologiya','28.03.2026 · II smena',biology+'1032747196/2026-YIL-28-MART-2-SMENA-ORGINAL-SAVOLLARI',[
      ['Ikkita ikki zanjirli DNKda jami 2200 vodorod bog‘idan 1452 tasi G–C juftlariga tegishli. Ikkala molekulada jami nechta adenin bor?','374','748','484','242','A–T juftlari soni (2200 − 1452)/2 = 374.']
    ]],
    ['Biologiya','29.11.2025 · II smena',biology+'1018169102/29-11-2025-Sertifikat-Savol-%D0%B0%D0%BD%D0%BD%D0%BE%D1%82%D0%B8%D1%80%D0%BE%D0%B2%D0%B0%D0%BD',[
      ['Teng uzunlikdagi uchta ikki zanjirli DNKda mos ravishda T = 15%, C = 20%, A = 10%. Jami 110 ta A bo‘lsa, vodorod bog‘lari jami nechta?','790','690','810','900','Har bir DNKda 110 / (0,15 + 0,30 + 0,10) = 200 nukleotid. 110 × 2 + 190 × 3 = 790.'],
      ['3240 g glyukoza parchalandi. Aerob bosqichdagi ATF glikolizdagidan 9 baravar ko‘p. Maktab modelida glikoliz 2 ATF, aerob bosqich 36 ATF va 1160 kJ issiqlik beradi (1 mol uchun). Aerob issiqlik jami necha kJ?','10440','20880','5220','9360','18 × 2 × 9 / 36 = 9 mol to‘liq parchalangan. 9 × 1160 = 10440.']
    ]],
    ['Ona tili va adabiyot','26.04.2026 · II smena','https://t.me/s/samgin_qurbonov/5935',[
      'Butun faoliyatini bir ish joyida o‘tkazish va ish joyini tez-tez almashtirishning afzalliklarini solishtiring. Siz qaysi yo‘lni ma’qul ko‘rasiz? Misollar bilan asoslang.'
    ],'Esse'],
    ['Ona tili va adabiyot','25.04.2026 · II smena','https://t.me/s/ona_tili_va_adabiyot_bmba?before=6611',[
      'Davlat mablag‘ini tarixiy merosni asrashga yoki dolzarb ijtimoiy va iqtisodiy masalalarga yo‘naltirish kerakmi? Har ikki qarashni tahlil qilib, o‘z fikringizni dalillang.'
    ],'Esse'],
    ['Ingliz tili','26.08.2026','https://t.me/s/MultiLevelRecord?before=43031',[
      'What is your home like?','How do you usually unwind?','Compare working out in a gym with exercising outdoors.','Talk about an occasion when you felt particularly happy.','Should schools encourage students to join after-school activities? Discuss both sides.'
    ],'Multilevel Speaking'],
    ['Ingliz tili','02.06.2026','https://t.me/s/MultiLevelRecord?before=40622',[
      'What does your room look like?','Describe a typical meal in your country.','Compare buying groceries at a supermarket and at an open-air market.','What benefits do small shops offer?','Do you enjoy shopping in large stores? Why?','Describe something you did successfully.','What are the arguments for and against encouraging extracurricular activities at school?'
    ],'Multilevel Speaking']
  ];
}
function msCards(box, rows) {
  for (const row of rows) {
    const [subject,date,url,qs,kind] = row;
    const card = document.createElement('article');
    card.className = 'test-card';
    card.innerHTML = '<span class="subject-tag">Norasmiy · qayta tiklangan</span><h4>'+date+'</h4><p>'+(kind || 'MS mini-mock')+' · '+qs.length+' ta topshiriq · Bepul</p><p>Tanlangan savollar moslashtirilgan. BBA tasdiqlamagan.</p><a target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline" href="'+url+'">Manba ↗</a><button class="primary-btn full" style="margin-top:12px">Boshlash</button>';
    card.querySelector('button').onclick=()=>msRun(row);
    box.append(card);
  }
}
function msRun([subject,date,url,qs,kind]) {
  const essay=kind==='Esse', speaking=kind==='Multilevel Speaking';
  const d=document.createElement('dialog');
  d.style.cssText='margin:auto;width:min(94vw,620px);max-height:90dvh;border:0;border-radius:20px;padding:0 18px 20px;background:#f6f9ff;color:#132541;line-height:1.5;overflow:auto';
  function add(tag,txt,parent=d){
    const node=document.createElement(tag);node.textContent=txt;parent.append(node);return node;
  }
  const top=add('div','');
  top.style.cssText='position:sticky;top:0;background:#f6f9ff;display:flex;justify-content:space-between;align-items:center;padding:14px 0;z-index:1';
  const timer=add('strong','',top), close=add('button','Yopish',top);
  close.style.cssText='background:#e2ebfb;color:#163663;border:none;border-radius:10px;padding:10px';
  add('h3',subject+' · '+date);
  add('small','Norasmiy · '+(kind||'MS mini-mock')+' · Mashq uchun coin va sertifikat berilmaydi.');
  const result=add('h3','');
  const items=qs.map((q,i)=>{
    const block=add('section','');
    block.style.cssText='padding:16px;margin:12px 0;background:white;border-radius:14px;border:1px solid #dce6f4';
    add('strong',(i+1)+'. '+(kind?q:q[0]),block);
    if(essay){
      const field=add('textarea','',block);
      field.placeholder='Esseni shu yerga yozing…';
      field.style.cssText='width:100%;box-sizing:border-box;margin:12px 0;min-height:35vh;padding:10px;color:#132541;background:white;font-size:16px';
      const words=add('small','0 so‘z',block);
      field.oninput=()=>words.textContent=(field.value.match(/\S+/g)||[]).length+' so‘z';
      return {block,field};
    }
    if(speaking){
      const b=add('button','Javob berdim',block);
      b.className='primary-btn full';b.style.marginTop='12px';
      b.onclick=()=>{b.dataset.done=b.dataset.done?'':'1';b.textContent=b.dataset.done?'✓ Javob berildi':'Javob berdim';};
      return {block,b};
    }
    const options=q.slice(1,5);
    for(let n=3;n>0;n--){const j=Math.floor(Math.random()*(n+1));[options[n],options[j]]=[options[j],options[n]];}
    const inputs=options.map(value=>{
      const label=add('label','',block);
      label.style.cssText='display:flex;gap:10px;align-items:center;padding:10px 4px;cursor:pointer';
      const radio=add('input','',label);radio.type='radio';radio.name='ms'+i;radio.value=value;radio.style.cssText='width:18px;height:18px;flex-shrink:0';
      add('span',value,label);return radio;
    });
    return {block,inputs};
  });
  const end=add('button',kind?'Mashqni yakunlash':'Javoblarni tekshirish');
  end.className='primary-btn full';
  let done=false,handle;
  function finish(expired){
    if(done)return;
    done=true;clearInterval(handle);end.hidden=true;end.style.display='none';
    timer.textContent=expired?'Vaqt tugadi':'Yakunlandi';
    if(kind){
      result.textContent=essay?'Esse tahlili':items.filter(x=>x.b.dataset.done).length+' / '+qs.length+' ta javob belgilandi';
      if(essay)items[0].field.readOnly=true;else items.forEach(x=>x.b.disabled=true);
      const review=document.createElement('p');review.textContent=essay?'Har ikki fikrga dalil keltirdingizmi? Pozitsiyangiz va xulosangiz mosmi? Imlo va tinish belgilarini tekshiring. Yopishdan oldin matnni nusxalang.':'Javoblaringizni baholang. Fikringizga sabab va misol keltirdingizmi? Ravon gapirdingizmi? Talaffuzingiz tushunarlimi? Ovoz yozilmadi.';
      result.after(review);
    }else{
      let score=0;
      items.forEach(({block,inputs},i)=>{
        const q=qs[i],ok=inputs.some(r=>r.checked&&r.value===q[1]);
        inputs.forEach(r=>r.disabled=true);if(ok)score++;
        const note=add('p',(ok?'✓ ':'To‘g‘ri javob — ')+q[1]+' · '+q[5],block);
        note.style.color=ok?'#087048':'#96351d';
      });
      result.textContent=score+' / '+items.length+' to‘g‘ri · '+Math.round(score*100/items.length)+'%';
    }
    const retry=add('button','Qayta ishlash');retry.className='primary-btn full';retry.onclick=()=>{d.close();msRun([subject,date,url,qs,kind]);};
    d.scrollTop=0;
  }
  end.onclick=()=>finish(false);
  function leave(){if(done||confirm('Mashq yopilsa, javoblar saqlanmaydi. Chiqasizmi?'))d.close();}
  d.oncancel=e=>{e.preventDefault();leave();};close.onclick=leave;
  d.onclose=()=>{clearInterval(handle);d.remove();};
  document.body.append(d);d.showModal();
  const limit=Date.now()+(essay?40:speaking?10:qs.length*3)*60000;
  function tick(){const left=Math.max(0,Math.ceil((limit-Date.now())/1000));timer.textContent=fmtTime(left);if(!left)finish(true);}
  handle=setInterval(tick,1000);tick();
}
