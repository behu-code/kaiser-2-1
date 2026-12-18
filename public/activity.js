(()=>{
  let started=false,active=false,last='',paused=false,queued=Promise.resolve();
  function mode(){
    if(!$('exam').hidden)return ['ms',$('examTitle').textContent];
    if(!$('ieltsPractice').hidden&&ieltsOpen&&!ieltsOpen.saved)return ['ielts',$('ieltsTitle').textContent];
    if(!$('satExam').hidden&&document.querySelector('#satScreen .sat-module'))return ['sat',document.querySelector('#satScreen .sat-head strong')?.textContent];
    if(!$('satOfficial').hidden&&$('officialClock')&&!/tanaffus/i.test(document.querySelector('#satOfficialScreen .sat-question h2')?.textContent||''))return ['paper',document.querySelector('#satOfficialScreen .sat-head strong')?.textContent];
    return ['app',''];
  }
  function beat(force=false){
    if(!started)return;
    const visible=!paused&&!document.hidden&&!$('app').hidden;
    const [kind,label]=visible?mode():['hidden',''];
    const signature=kind+'|'+label;
    if((!visible&&!active)||(!force&&signature===last))return;
    const payload={mode:kind,label,opening:visible&&!active};
    active=visible;last=signature;
    const h=headers();
    queued=queued.catch(()=>{}).then(async()=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
      try{
        const response=await fetch('/api/activity',{method:'POST',headers:h,body:JSON.stringify(payload),keepalive:true,signal:controller.signal});
      if(response.ok&&visible)window.refreshMyActivity?.();
      }catch{}finally{clearTimeout(timer)}
    })
  }
  window.startKaiserActivity=()=>{
    if(started)return;
    started=true;
    beat();
    setInterval(()=>beat(true),30000);
    document.addEventListener('visibilitychange',()=>beat());
    window.addEventListener('pagehide',()=>{paused=true;beat()});
    window.addEventListener('pageshow',()=>{paused=false;beat()});
    tg?.onEvent?.('deactivated',()=>{paused=true;beat()});
    tg?.onEvent?.('activated',()=>{paused=false;beat()});
    const observer=new MutationObserver(()=>beat());
    observer.observe($('app'),{subtree:true,attributes:true,attributeFilter:['hidden']});
    for(const id of ['satScreen','satOfficialScreen'])observer.observe($(id),{childList:true});
  }
})();

(()=>{
  const weekdays=['Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba','Yakshanba'];
  const types={app:'Ilova',ms:'MS',sat:'SAT',paper:'SAT PDF',ielts:'IELTS'};
  const local=v=>new Date(Date.parse(v)+18000000).toISOString();
  const date=v=>local(v).slice(0,10).split('-').reverse().join('.');
  const time=v=>local(v).slice(11,16);
  function elapsed(ms){
    const sec=Math.floor(ms/1000);
    if(sec<60)return sec+' son';
    const min=Math.floor(sec/60);
    return (min>=60?Math.floor(min/60)+' soat ':'')+min%60+' daq'
  }
  let current=0,sequence=0,pending=false;
  function renderDay(d,i,expanded,today){
    const spans=d.spans.map(s=>`<p><b>${time(s.start)} – ${time(s.finish)}</b> · ${elapsed(Date.parse(s.finish)-Date.parse(s.start))}
      <small>${types[s.mode]} ${escapeHtml(s.label||'')}</small></p>`).join('');
    const tests=d.tests.map(t=>{
      const end=t.finish?(date(t.finish)===date(t.start)?'':date(t.finish)+' ')+time(t.finish):'';
      const at=t.kind==='ielts'?'Natija saqlandi · '+time(t.start):time(t.start)+(end?' – '+end:' · boshlangan');
      return `<p>${escapeHtml(t.title)}<small>${at}${t.seconds!=null?' · Taymer '+elapsed(t.seconds*1000):''}${t.kind==='expired'?' · Vaqt tugagan':''}</small></p>`
    }).join('');
    const key=date(d.date);
    return `<details data-day="${key}" ${expanded.has(key)?'open':''}>
      <summary class="ma-flex"><span><b class="${key===today?'ma-today':''}">${weekdays[i]} · ${key.slice(0,5)}</b>
        <small>${d.spans.length?'Ilova '+elapsed(d.ms)+' · Test '+elapsed(d.testMs):d.tests.length?'Vaqt qayd etilmagan':key===today?'Bugun':'—'}</small></span>
        ${d.tests.length?'<small>'+d.tests.length+' ta test</small>':''}</summary>
      <div class="ma-detail">${spans?'<b>Kirish va foydalanish vaqtlari</b>'+spans:''}
      ${tests?'<b>Testlar</b>'+tests:''}${spans||tests?'':'Bu kun uchun qayd yo‘q.'}</div></details>`
  }
  async function load(n,quiet=false){
    const root=$('myActivity');
    if(!root||$('profile').hidden||document.hidden)return;
    const token=++sequence;
    current=n;pending=true;
    if(!quiet)root.textContent='Faollik yuklanmoqda…';
    try{
      const {days,opened,now}=await api('/api/me/activity?week='+n);
      if(sequence!==token||$('profile').hidden)return;
      const today=date(now);
      const expanded=quiet?new Set([...root.querySelectorAll('details[open]')].map(x=>x.dataset.day)):new Set([today]);
      const sum=k=>elapsed(days.reduce((total,d)=>total+d[k],0));
      root.innerHTML=`<h3>Mening faolligim</h3>
        <small>Oxirgi kirish · ${opened?date(opened)+' '+time(opened):'Qayd kutilmoqda'}</small>
        <div class="ma-totals"><div><small>Hafta · ilovada</small><b>${sum('ms')}</b></div><div><small>Shundan testda</small><b>${sum('testMs')}</b></div></div>
        <div class="ma-flex"><button type="button" data-prev aria-label="Oldingi hafta" ${n>=520?'disabled':''}>←</button>
        <b>${date(days[0].date).slice(0,5)} – ${date(days[6].date)}</b>
        <button type="button" data-next aria-label="Keyingi hafta" ${n===0?'disabled':''}>→</button></div>
        ${days.map((d,i)=>renderDay(d,i,expanded,today)).join('')}
        <small class="ma-note">Toshkent vaqti · Kun ustiga bosib tafsilotlarni ko‘ring. Ilova ekranda ko‘rinib turgan vaqt taxminan hisoblanadi. Test taymeri tanaffuslarni ham hisoblay oladi.</small>`;
      root.querySelector('[data-prev]').onclick=()=>load(n+1);
      root.querySelector('[data-next]').onclick=()=>load(n-1);
    }catch{
      if(sequence!==token||quiet)return;
      root.innerHTML='<p>Faollikni yuklab bo‘lmadi.</p><button type="button">Qayta urinish</button>';
      root.querySelector('button').onclick=()=>load(n)
    }finally{if(sequence===token)pending=false}
  }
  window.showMyActivity=()=>load(0);
  window.refreshMyActivity=()=>{if(!pending&&current===0)load(0,true)};
})();
