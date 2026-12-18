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
        await fetch('/api/activity',{method:'POST',headers:h,body:JSON.stringify(payload),keepalive:true,signal:controller.signal});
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
