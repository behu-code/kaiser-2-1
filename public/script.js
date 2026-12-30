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
const ieltsSections = [['p1','Passage 1'],['p2','Passage 2'],['p3','Passage 3'],['listening','Listening'],['mock','Mock']];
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
  const read = !options.method || options.method==='GET';
  const retry = read || url==='/api/auth';
  let r;
  for(let attempt=0;attempt<(retry?2:1);attempt++){
    const controller=new AbortController();
    const timeout= setTimeout(()=>controller.abort(),url==='/api/ai/analyze'?270000:read?35000:75000);
    try{
      r=await fetch(url,{ ...options, signal:options.signal||controller.signal,headers:{...headers(),...(options.headers||{})} });
      if(!retry||attempt||![502,503,504].includes(r.status))break;
    }catch(error){
      if(options.signal?.aborted)throw error;
      if(!retry||attempt)throw Error('Server bilan ulanish uzildi. Internetni tekshiring va qayta urinib ko‘ring.');
    }finally{clearTimeout(timeout);}
    await new Promise(resolve=>setTimeout(resolve,900));
  }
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
    } catch (error) {
      if(error.status!==401 && error.status!==403){showLogin(error.message);return;}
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
    const retry=document.createElement('button');
    retry.className='secondary-btn full';retry.textContent='Qayta ulanish';
    retry.onclick=()=>{retry.disabled=true;init();};
    box.appendChild(retry);
  }
  const config = await fetch('/api/config')
    .then((r) => r.json())
    .catch(() => ({}));
  if (!config.bot_username) {
    const failed=document.createElement('p');failed.textContent='Kirish xizmati hozircha javob bermadi.';box.appendChild(failed);
    if(!message){const b=document.createElement('button');b.className='secondary-btn full';b.textContent='Qayta ulanish';b.onclick=()=>init();box.appendChild(b);}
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
  window.startKaiserActivity?.();
  const name = currentUser.first_name || 'Student';
  $('welcomeName').textContent = name;
  $('avatarText');
  $('profileBtn').textContent = (name[0] || 'K').toUpperCase();
  await refreshDashboard();
}
let dashboardFailed=false;
window.addEventListener('online',()=>{
  if($('app').hidden){if(tg?.initData||sessionToken)init();return;}
  if(!$('dashboard').hidden)refreshDashboard();
});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState!=='visible'||$('app').hidden)return;
  if(dashboardFailed&&!$('dashboard').hidden)refreshDashboard();
});
async function refreshDashboard() {
  try {
    const [me, tests, missions, satMocks, official] = await Promise.all([api('/api/me'), api('/api/tests'), api('/api/rewards').catch(()=>[]), api('/api/sat/mocks').catch(()=>null),api('/api/sat/official').catch(()=>null)]);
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
    dashboardFailed=false;
    testsCache = tests;
    renderSubjects();
    $('coinBalance').textContent = me.coins;
    $('statCoins').textContent = me.coins;
    $('statTests').textContent = me.completed || 0;
    $('statAverage').textContent = me.average == null ? '—' : Math.round(me.average) + '%';
    renderTests();
    if (!$('shop').hidden) renderShop();
  } catch (e) {
    dashboardFailed=true;
    if(!testsCache.length){
      const b=document.createElement('button');b.className='secondary-btn full';b.textContent='Testlarni qayta yuklash';
      b.onclick=()=>{b.disabled=true;refreshDashboard();};$('subjectGrid').replaceChildren(b);
    }
    toast(e.message);
  }
}
function availableSubjects() {
  const sat = subjects.key('SAT');
  return subjects.list(testsCache).filter(item =>
    item.count > 0 || (item.key === sat && satMockCount + satOfficialCount > 0)
  );
}
function rustambekEmblem() {
  return `<svg viewBox="-330 -352 660 540" width="100%" height="100%" focusable="false" xmlns="http://www.w3.org/2000/svg">
        <g fill="#104991">
          <path d="M-303 -162 0 -302 303 -162 105 -71 25 125 -85 25 -111 -73Z"/>
          <path d="M-245 -145h20V-4l17 55h-55l18-55Z"/>
        </g>
        <g stroke="#edf5ff" stroke-width="23" stroke-linecap="round" stroke-linejoin="round" fill="none">
          <circle cx="0" cy="-151" r="42"/>
          <path d="M-82 27C-105 -35 -102 -164 -87 -211C-78 -241 -68 -202 -63 -182C-45 -85 12 -68 67 -110C124 -150 203 -217 211 -192C218 -172 152 -144 110 -96C59 -39 34 38 30 117"/>
        </g>
      </svg>`;
}
function brandTestCard(card, subject) {
  const key = subjects.key(subject);
  if (key === subjects.key('Matematika')) {
    card.classList.add('paper-math');
    card.style.setProperty('--math-art','url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rustambekEmblem()) + '")');
  } else if (key === subjects.key('IELTS')) {
    card.classList.add('paper-ielts');
  } else if (key === subjects.key('SAT')) {
    card.classList.add('paper-sat');
  }
}
function renderSubjects() {
  const catalog = availableSubjects();
  const grid = $('subjectGrid');
  if (selectedSubject && !catalog.some(item => item.key === selectedSubject)) selectedSubject = null;
  $('subjectTotal').textContent = (testsCache.length+satMockCount+satOfficialCount) + ' ta test';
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
    if (item.key === subjects.key('Matematika')) {
      icon.title = 'Rustambek Oqiw Orayi';
      icon.style.background = '#edf5ff';
      icon.innerHTML = rustambekEmblem();
    } else if (item.key === subjects.key('IELTS') || item.key === subjects.key('SAT')) {
      const ielts = item.key === subjects.key('IELTS');
      const logo = document.createElement('img');
      logo.alt = ielts ? 'IDP va British Council' : 'College Board';
      logo.src = ielts ? '/subject-ielts.svg' : '/subject-sat.svg';
      logo.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain';
      icon.removeAttribute('aria-hidden');
      icon.style.cssText = 'grid-column:1/-1;background:white;width:100%;height:36px;border-radius:7px;overflow:hidden';
      b.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:7px;align-content:center';
      logo.onerror = () => {icon.textContent = item.glyph;icon.style.color='#104991'};
      icon.append(logo);
    } else {
      icon.textContent = item.glyph;
    }
    const copy = document.createElement('span');
    copy.className = 'subject-copy';
    const name = document.createElement('strong');
    name.textContent = item.name;
    const count = document.createElement('small');
    count.textContent = (item.count + (item.key===subjects.key('SAT')?satMockCount+satOfficialCount:0)) + ' ta test';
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
  const catalog = availableSubjects();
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
      b.textContent=label+' · '+allSubjectTests.filter(t=>(t.ielts_kind==='listening'?'listening':t.ielts_section||'mock')===key).length;
      b.onclick=()=>{ieltsSection=key;$('search').value='';$('filter').value='all';renderTests();};group.append(b);
    }
    const history=document.createElement('button');history.type='button';history.className='ielts-tab';history.textContent='IELTS natijalarim';history.onclick=loadIeltsHistory;group.append(history);
  }
  const subjectTests=isIelts?allSubjectTests.filter(t=>(t.ielts_kind==='listening'?'listening':t.ielts_section||'mock')===ieltsSection):allSubjectTests;
  const tests = subjectTests
    .filter(
      (t) =>
        (t.title + ' ' + t.subject).toLowerCase().includes(query) &&
        (filter === 'all' ||
          (filter === 'resumable' ? t.resumable : filter === 'free' ? t.coin_price === 0 : t.coin_price > 0)),
    )
    .sort((a, b) => Number(b.resumable) - Number(a.resumable));
  $('totalTests').textContent = (selectedSubject===subjects.key('SAT')?satMockCount+' ta adaptiv mock · '+satOfficialCount+' ta rasmiy mashq'+(subjectTests.length?' · '+subjectTests.length+' ta PDF':''):tests.length + ' / ' + subjectTests.length + ' ta test');
  if (!tests.length) {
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
 <h4>${escapeHtml(t.title)}</h4><p>${t.ielts_section ? (t.ielts_kind==='listening'?'Listening':'Reading')+' · HTML'+(t.question_count?' · '+t.question_count+' ta savol':'') : t.question_count+' ta savol'} · ${t.ms_split ? "100 + 80" : Math.round(t.duration_seconds / 60)} daqiqa</p>
 <button class="primary-btn full">${t.unlocked ? (t.resumable ? 'Davom ettirish' : 'Testni boshlash') : `${t.coin_price} coin bilan ochish`} <span aria-hidden="true">→</span></button>`;
    brandTestCard(card, t.subject);
    if(t.rz!=null){
      card.querySelector('p').textContent='Reading Zone · '+(t.ielts_kind==='mixed'?'Full Mock':t.ielts_kind==='listening'?'Listening':'Reading')+' · HTML';
      card.querySelector('button').onclick=async()=>{
        const btn=card.querySelector('button');btn.disabled=true;
        try{
          const data=await api('/api/rz/test/'+t.rz);
          if(data.url){if(tg?.openTelegramLink)tg.openTelegramLink(data.url);else window.location.assign(data.url);return}
          ieltsOpen={id:t.id,fields:[],nonce:crypto.randomUUID()};
          $('ieltsFrame').hidden=false;$('ieltsFrame').setAttribute('sandbox','allow-scripts allow-modals allow-downloads');
          $('ieltsTitle').textContent=t.title;$('ieltsSave').hidden=true;$('ieltsResult').hidden=true;$('ieltsAudio').hidden=true;
          $('ieltsFrame').srcdoc=data.html;showView('ieltsPractice')
        }catch(e){alert(e.message)}finally{btn.disabled=false}
      }
    }else card.querySelector('button').onclick = () => (t.unlocked ? (t.ielts_section?openIelts(t):startTest(t)) : unlockTest(t));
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
  $('ieltsFrame').setAttribute('sandbox','allow-scripts');$('ieltsFrame').srcdoc='';const a=$('ieltsAudio');a.pause();a.removeAttribute('src');a.load();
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
      'Coin testlar va admin tasdiqlaydigan sovrinlar uchun. Sovrinlar budjetga bog‘liq, yuborish kafolatlanmaydi. Pulga almashtirilmaydi. To‘lov tasdiqlangach coin hisobga tushadi. Qaytarish va yordam uchun botga /paysupport yozing. Voyaga yetmaganlar ota-ona roziligi bilan xarid qilishlari kerak.';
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
    const parts=await Promise.allSettled(['/api/history','/api/ielts/history','/api/sat/history','/api/sat/official/history'].map(url=>api(url)));
    if(parts.every(p=>p.status==='rejected'))throw Error('Natijalar yuklanmadi. Qayta urinib ko‘ring.');
    if(parts.some(p=>p.status==='rejected'))toast('Ayrim natijalar vaqtincha yuklanmadi.');
    const [ms,ielts,sat,official]=parts.map(p=>p.status==='fulfilled'?p.value:[]);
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
  window.showMyActivity();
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
    loadPrizes();
    currentUser = me;
    $('coinBalance').textContent = $('statCoins').textContent = me.coins;
    const done = items.filter((x) => x.claimed).length;
    $('missionHero').innerHTML =
      `<div><div class="eyebrow">JAMI BALANS</div><strong>◈ ${me.coins} coin</strong><p>C va C+ · 1 coin, B va B+ · 2 coin, A va A+ · 3 coin. Sertifikatsiz natija · 0. Coin va yutuqlar uchun faqat birinchi yakunlangan urinish hisoblanadi. Arcade bilim o‘yinlari uchun kuniga jami 1 coin.</p></div><div class="coinArt"><svg><use href="#crown"/></svg></div>`;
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




let prizeLoad=0;
async function loadPrizes(){
  const version=++prizeLoad, root=$('prizes');
  root.textContent='Sovrinlar yuklanmoqda…';
  const add=(parent,tag,text,cls='')=>{
    const el=document.createElement(tag);
    el.className=cls;el.textContent=text;parent.append(el);return el
  };
  function action(parent,label,message,url,body,primary=false){
    const b=add(parent,'button',label,(primary?'primary-btn':'secondary-btn')+' full');
    b.style.marginTop='8px';
    b.onclick=async()=>{
      if(!confirm(message))return;
      b.disabled=true;
      try{
        const result=await api(url,{method:'POST',body:JSON.stringify(body)});
        toast(result.state?states[result.state]:'So‘rov #'+result.id+' qabul qilindi. Coin yechilmadi.')
      }catch(e){toast(e.message)}
      await loadRewards()
    }
    return b
  }
  const states={pending:'Tasdiq kutilmoqda',rejected:'Rad etildi',sending:'Coin band qilindi',sent:'Yuborildi',returned:'Coin qaytarildi',review:'Telegram javobi tekshirilmoqda'};
  try{
    const data=await api('/api/prizes');
    if(version!==prizeLoad)return;
    root.replaceChildren();
    const title=t=>{const h=add(root,'div','','section-head');add(h,'h3',t)};
    if(isAdmin){
      title('Admin · Sovrin so‘rovlari');
      add(root,'p','Sovrin budjeti qoldig‘i · '+data.budget+' ⭐. Qaytarilmagan Stars tushumining 30% gacha.','notice');
    }
    if(data.orders.length){
      const list=add(root,'div','','test-grid');
      for(const o of data.orders){
        const card=add(list,'article','','test-card');
        add(card,'h4','#'+o.id+' · '+o.title);
        add(card,'p',o.price+' ◈ · '+states[o.state]+' · '+fmtDate(o.created_at));
        if(!isAdmin)continue;
        add(card,'p','Telegram ID '+o.telegram_id+' · '+o.stars+' ⭐');
        const url='/api/admin/prizes/'+o.id;
        if(o.state==='pending'){
          const wait=o.stars>data.budget;
          action(card,wait?'Budjet yetmaydi':'Tasdiqlash · '+o.stars+' ⭐',o.telegram_id+' ga '+o.title+' yuborilsinmi? Botdan '+o.stars+' ⭐ va foydalanuvchidan '+o.price+' coin yechiladi. Yuborishni bekor qilib bo‘lmaydi.',url,{action:'approve'},true).disabled=wait;
          action(card,'Rad etish','So‘rov rad etilsinmi? Coin yechilmaydi.',url,{action:'reject'})
        }else if(o.manual&&o.state==='sending'){
          add(card,'a','Oluvchi profilini ochish','secondary-btn full').href='tg://user?id='+o.telegram_id;
          action(card,'Yubordim','ID '+o.telegram_id+' ga '+o.title+' yuborganingizni tasdiqlaysizmi? Bot sovrin yubormaydi.',url,{action:'sent'},true);
          action(card,'Yubormadim · coinni qaytarish','Sovrin yuborilmaganmi? Coin qaytariladi.',url,{action:'returned'});
        }else if(o.state==='review'||o.stale){
          add(card,'p','Telegram tranzaksiyasini tekshiring. Qayta yuborilmaydi.');
          action(card,'Yetkazilgan','Sovrin yetkazilgani tekshirildimi?',url,{action:'sent'});
          action(card,'Coinni qaytarish','Sovrin yetkazilmaganiga ishonchingiz komilmi?',url,{action:'returned'})
        }
      }
    }
    add(root,'p','Admin tasdiqlaganda coin band qilinadi. Sovrinni bot yuboradi. Telegram yuborishni rad etsa, coin qaytariladi.','notice');
    for(const [prefix,name] of [['g','Telegram Gifts'],['p','Telegram Premium']]){
      title(name);
      const grid=add(root,'div','','test-grid');
      for(const i of data.items.filter(x=>x.sku.startsWith(prefix))){
        const card=add(grid,'article','','test-card');
        add(card,'h4',i.title);add(card,'p',i.price.toLocaleString('en-US')+' ◈');
        const pending=data.orders.some(o=>String(o.telegram_id)===String(currentUser?.telegram_id)&&['pending','sending','review'].includes(o.state));
        const why=pending?'So‘rov mavjud':currentUser?.coins<i.price?'Coin yetmaydi':'';
        if(!i.available)add(card,'p','So‘rovni admin alohida ko‘rib chiqadi.','muted');
        action(card,why||(i.available?'So‘rov yuborish':'Navbatga yozilish'),i.title+' uchun '+i.price+' coin sarflashga rozimisiz? Tasdiqlash budjetga bog‘liq. Coin hozir yechilmaydi.','/api/prizes',{sku:i.sku,price:i.price},!why).disabled=!!why
      }
      if(!grid.childElementCount)add(grid,'p','Sovg‘alar hozircha mavjud emas.','notice')
    }
  }catch(e){if(version===prizeLoad)root.textContent=e.message}
}

document.querySelectorAll('a[href="https://t.me/mansurov1c09"]').forEach(link=>{
  link.addEventListener('click',event=>{
    const app=window.Telegram?.WebApp;
    if(app?.initData&&app.openTelegramLink){
      try{app.openTelegramLink(link.href);event.preventDefault()}catch{}
    }
  });
});
