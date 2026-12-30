(() => {
  const el=id=>document.getElementById(id);
  const result=el('aiResults'),notice=el('aiNotice'),submit=el('aiSubmit');
  let kind='writing',status=null,pending=false,recorder=null,stream=null,recordTimer=null,recordStart=0,clip=null,objectUrl=null,history=[];
  const labels={writing:'Writing tahlil qilish',speaking:'Speaking tahlil qilish',advisor:'Savol yuborish'};
  function element(tag,text,className){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
  function setNotice(t=''){notice.textContent=t;}
  const usesOpenAi=()=>kind==='advisor'&&Boolean(status?.openaiAdvisor);
  let lastProvider='';
  const online=()=>Boolean((usesOpenAi()||status?.enabled)&&status.remaining>0&&(kind!=='speaking'||status.audioRemaining>0));
  const quickLabels={advisor:'Tezkor javob olish',writing:'Matnni tekshirish',speaking:'Ovoz va pauzalarni tekshirish'};
  let worker=null, cancelModel=null, requestNo=0;
  function updateButton(){
    const cloud=online(), recording=Boolean(recorder&&recorder.state==='recording');
    submit.disabled=pending||recording;
    submit.textContent=pending?'Kuting…':cloud?labels[kind]:quickLabels[kind];
    const provider=cloud?(usesOpenAi()?'openai':'cloudflare'):'local';
    if(provider!==lastProvider){
      el('aiConsent').checked=false;
      lastProvider=provider;
    }
    el('aiConsentText').textContent=usesOpenAi()?'Savolim va shu suhbatdagi oxirgi 6 tagacha xabar OpenAI xizmatiga yuborilishiga roziman. Maxfiy ma’lumot kiritmayman.':'Matn, rasm yoki audio Cloudflare xizmatiga tahlil uchun yuborilishiga roziman. Maxfiy ma’lumot kiritmayman.';
    el('aiConsent').parentElement.hidden=!cloud;
    el('aiOffline').hidden=!cloud;
    el('aiImageLabel').hidden=!cloud||kind!=='writing'||el('aiExam').value==='cefr'||el('aiMode').value!=='academic1';
    el('aiLocalModel').hidden=kind==='speaking'||cloud;
    el('aiLocalModel').disabled=pending;
    el('aiLocalInfo').textContent=cloud?'':kind==='advisor'?'Tezkor yordam • IELTS, SAT, grammatika, foizlar va sodda tenglamalar. Erkin savol uchun inglizcha AI tugmasini tanlang.':kind==='writing'?'Qurilmada so‘zlar, gaplar va takrorlar tekshiriladi. AI tavsiyasi uchun inglizcha AI tugmasini tanlang.':'Qurilmada ovoz davomiyligi va jimliklar o‘lchanadi. Talaffuz yoki band baholanmaydi.';
    el('aiState').textContent=cloud?(usesOpenAi()?'OpenAI · ':'Bugun ')+status.remaining+' ta so‘rov':(usesOpenAi()||status?.enabled)?'Limit tugadi · mahalliy rejim':'Mahalliy rejim';
  }
  async function refresh(){
    const n=++requestNo;
    try{const r=await api('/api/ai/status');if(n===requestNo)status=r;}
    catch{if(n===requestNo)status=null;}
    updateButton();
  }
  function quickAnswer(input){
    const q=input.toLowerCase().trim().replace(/[−–]/g,'-').replace(/,/g,'.');
    const eq=q.replace(/\s/g,'').match(/^([+-]?\d*\.?\d*)x([+-]\d+(?:\.\d+)?)?=([+-]?\d+(?:\.\d+)?)[?]?$/);
    if(eq){
      const a=eq[1]==='-'?-1:!eq[1]||eq[1]==='+'?1:Number(eq[1]),b=Number(eq[2]||0),c=Number(eq[3]);
      if(![a,b,c].every(Number.isFinite))return 'Tenglamadagi sonlarni tekshiring.';if(!a)return b===c?'Barcha x qiymatlari mos.':'Yechim yo‘q.';
      return 'Ikkala tomondan ('+b+') ni ayiramiz. '+a+'x = '+(c-b)+'. '+a+' ga bo‘lsak, x = '+Number(((c-b)/a).toPrecision(10))+'.';
    }
    const pct=q.match(/(\d+(?:\.\d+)?)\s*(?:ning|ni)\s*(\d+(?:\.\d+)?)\s*(?:%|foiz)/);
    if(pct)return pct[1]+' × '+pct[2]+' ÷ 100 = '+Number((pct[1]*pct[2]/100).toPrecision(10));
    const calc=q.match(/^(-?\d+(?:\.\d+)?)\s*([+*/÷×-])\s*(-?\d+(?:\.\d+)?)\s*[=?]?$/);
    if(calc){const a=+calc[1],b=+calc[3],op=calc[2];if(!b&&'/÷'.includes(op))return 'Nolga bo‘lish mumkin emas.';return 'Natija: '+Number((op==='+'?a+b:op==='-'?a-b:'*/÷×'.includes(op)&&!'/÷'.includes(op)?a*b:a/b).toPrecision(12));}
    const tips=[
      [/clause|comma|vergul|punctuation|grammar|grammatik/,'Because yoki although bilan boshlangan ergash gap oldin kelsa, undan so‘ng vergul qo‘ying. Masalan, “Although it was late, we kept studying.” Ikki mustaqil gapni bog‘lash uchun “, and” yoki nuqta ishlating.'],
      [/writing|essay|insho/,'Task 2 uchun avval pozitsiyangizni bitta gapda yozing. Har asosiy paragrafga bitta sabab, izoh va aniq misol kiriting. Oxirida savolning barcha qismlariga javob berganingizni tekshiring. Writing bo‘limida matningizni sinab ko‘ring.'],
      [/speaking|gapirish/,'Bir daqiqa davomida “Describe a place you enjoy visiting” savoliga javob yozib oling. Joy, sabab va bitta voqeani ayting. Speaking bo‘limida pauzalarni tekshirib, javobni takrorlang.'],
      [/listening/,'Avval savoldagi so‘z limitini tekshiring. Audio tugagach, matndan xato qilgan joyingizni toping va o‘sha 10 soniyani qayta tinglab yozing.'],
      [/reading|o‘qish/,'Savoldagi kalit fikrni belgilang. Matndan uni boshqa so‘zlar bilan ifodalagan jumlani toping. Javobingizni matndan dalil bilan tekshiring.'],
      [/desmos|tenglama|algebra|matematik/,'Masalan, Desmosga y=2x+3 va y=11 kiriting. Kesishish nuqtasi (4,11), demak x=4. Bu yerga 2x+3=11 kabi tenglama yozsangiz ham yechaman.'],
      [/vocab|lug.at|so.z yod/,'Bugun 8 ta so‘z tanlang. Har biri uchun o‘zingizga oid gap yozing. Ertaga, uch kundan va bir haftadan keyin tarjimaga qaramasdan eslang.'],
      [/\bsat\b/,'Bitta mock ishlang va xatolarni mavzu, vaqt va e’tiborsizlik bo‘yicha ajrating. Eng ko‘p xato bo‘lgan mavzudan 10 ta savol yeching. Keyingi kuni xato savollarni javoblarga qaramasdan takrorlang.'],
      [/ielts/,'Reading va Listening uchun vaqt bilan bittadan bo‘lim ishlang. Writing uchun bitta paragraf yozing. Speaking uchun 60 soniyalik javob yozib oling. Alohida maslahat uchun bo‘lim nomini kiriting.']
    ];
    return tips.find(([re])=>re.test(q))?.[1]||'Tezkor yordamda bu savolga tayyor javob yo‘q. “SAT”, “IELTS Writing”, “Desmos”, “250 ning 12 foizi” yoki “3x+5=20” deb sinang. Erkin savolni inglizcha AI orqali so‘rashingiz mumkin.';
  }
  async function localCheck(){
    if(kind==='writing'){el('aiOffline').onclick();return;}
    if(kind==='advisor'){
      const question=el('aiQuestion').value.trim();if(!question)throw Error('Savol yozing.');
      addBubble('user',question);addBubble('assistant','Tezkor yordam · '+quickAnswer(question));el('aiQuestion').value='';return;
    }
    const samples=await toWav(clip,true);
    let silent=0,pauses=0,run=0,frames=0;
    for(let i=0;i<samples.length;i+=1600){
      let power=0;const end=Math.min(i+1600,samples.length);
      for(let j=i;j<end;j++)power+=samples[j]*samples[j];
      if(power/(end-i)<0.0001){silent++;if(++run===10)pauses++;}else run=0;
      frames++;
    }
    const card=element('article',undefined,'ai-result-card');
    card.append(element('h3','Ovoz tekshiruvi'),element('p',(samples.length/16000).toFixed(1)+' soniya · past ovoz yoki jimlik '+Math.round(silent*100/frames)+'% · kamida 1 soniyalik jimliklar: '+pauses),element('p',silent>frames*0.85?'Mikrofonni yaqinroq tuting va ovozni qayta tekshiring.':'Yozuvni tinglab, uzoq pauzalarda qaysi so‘zlarni topa olmaganingizni belgilang. Bu taxminiy o‘lchov.'));
    result.replaceChildren(card);result.scrollIntoView({block:'nearest'});
  }
  function runLocalModel(prompt){
    return new Promise((resolve,reject)=>{
      if(!worker)worker=new Worker('/kaiser-local-worker.js?v=1',{type:'module'});
      let timeout;
      const stop=()=>{clearTimeout(timeout);worker?.terminate();worker=null;cancelModel=null;reject(Error('Qurilmadagi AI to‘xtadi. Internet, xotira va brauzer mosligini tekshiring. Tezkor yordam ishlaydi.'));};
      cancelModel=stop;
      const reset=()=>{clearTimeout(timeout);timeout=setTimeout(stop,120000)};
      reset();worker.onerror=stop;
      worker.onmessage=({data})=>{
        reset();
        if(data.error)return stop();
        if(data.answer){clearTimeout(timeout);cancelModel=null;resolve(data.answer);return;}
        setNotice(data.running?'AI qurilmada javob tayyorlayapti…':'Model yuklanmoqda… '+data.progress+'%');
      };
      worker.postMessage({prompt});
    });
  }
  el('aiLocalModel').onclick=async()=>{
    if(pending)return;
    const chat=kind==='advisor',input=el(chat?'aiQuestion':'aiEssay').value.trim();
    if(!input)return setNotice(chat?'Inglizcha savol yozing.':'Inglizcha matn kiriting.');
    if(!worker&&!confirm('SmolLM2 inglizcha modeli va dastur fayllari Hugging Face hamda jsDelivr orqali yuklanadi (taxminan 160 MB). Wi-Fi tavsiya etiladi. Matn qurilmada qayta ishlanadi. Davom etasizmi?'))return;
    pending=true;updateButton();setNotice('AI yuklanmoqda…');el('aiStopLocal').hidden=false;
    try{
      const answer=await runLocalModel(chat?input.slice(0,1500):'Give two concrete grammar or clarity suggestions for this English writing sample. Quote phrases from the sample. Do not give a score. Text: '+input.slice(0,2600));
      setNotice('Qurilmadagi kichik AI xato qilishi mumkin. Javobni tekshiring.');
      if(chat){addBubble('user',input);addBubble('assistant',answer);el('aiQuestion').value='';}
      else{const card=element('article',undefined,'ai-result-card');card.append(element('h3','AI tavsiyalari · dastlabki 2600 belgi'),element('p',answer));result.replaceChildren(card);}
    }catch(e){setNotice(e.message);}finally{pending=false;el('aiStopLocal').hidden=true;updateButton();}
  };
  el('aiStopLocal').onclick=()=>cancelModel?.();
  function setMode(){
    const writing=kind==='writing',speaking=kind==='speaking',cefr=el('aiExam').value==='cefr';
    el('aiModeLabel').hidden=!(writing&&!cefr);el('aiImageLabel').hidden=!(writing&&!cefr&&el('aiMode').value==='academic1');
    el('aiTask').placeholder=speaking?'Enter the speaking question or topic…':'Enter the complete exam question and instructions…';
    el('aiAssessmentFields').hidden=kind==='advisor';
    el('aiWritingFields').hidden=!writing;el('aiSpeakingFields').hidden=!speaking;el('aiAdvisorFields').hidden=kind!=='advisor';
    updateButton();
  }
  function switchTab(k){
    if(pending)return;stopRecord(true);kind=k;document.querySelectorAll('[data-ai]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.ai===k)));result.replaceChildren();setNotice('');setMode();
  }
  function open(){showView('kaiserAI');setMode();refresh();}
  function leave(){el('aiConsent').checked=false;stopRecord(true);cancelModel?.();worker?.terminate();worker=null;}
  el('kaiserAiEntry').onclick=open;el('aiBack').onclick=()=>{leave();home();};
  document.querySelectorAll('[data-ai]').forEach(b=>b.onclick=()=>switchTab(b.dataset.ai));
  el('aiExam').onchange=setMode;el('aiMode').onchange=setMode;
  el('aiEssay').oninput=()=>{el('aiWordCount').textContent=(el('aiEssay').value.trim().split(/\s+/).filter(Boolean).length)+' so‘z';};
  function addBubble(role,text){const div=element('div',text,'ai-bubble '+role);el('aiChat').append(div);el('aiChat').scrollTop=el('aiChat').scrollHeight;}
  el('aiClear').onclick=()=>{if(pending)return;history=[];el('aiChat').replaceChildren();};
  function fileData(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Faylni o‘qib bo‘lmadi.'));r.readAsDataURL(file);});}
  function setClip(blob){
    clip=blob;if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(blob);el('aiAudio').src=objectUrl;el('aiAudio').hidden=false;el('aiRecordStatus').textContent='Yozuv tayyor. Tahlildan oldin eshitib ko‘ring.';
  }
  function stopRecord(discard=false){
    if(recordTimer){clearInterval(recordTimer);recordTimer=null;}
    if(recorder&&recorder.state==='recording'){recorder._discard=discard;recorder.stop();}
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    el('aiRecord').textContent='● Ovoz yozishni boshlash';el('aiRecord').classList.remove('recording');updateButton();
  }
  el('aiRecord').onclick=async()=>{
    if(recorder?.state==='recording'){stopRecord();return;}
    if(pending)return;
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setNotice('Qurilmada ovoz yozish mavjud emas. Audio fayl yuklang.');return;}
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});const chunks=[];const current=new MediaRecorder(stream);recorder=current;current.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};current.onstop=()=>{if(!current._discard&&chunks.length)setClip(new Blob(chunks,{type:current.mimeType||'audio/webm'}));if(recorder===current)recorder=null;updateButton();};current.start();recordStart=Date.now();el('aiRecord').textContent='■ Yozishni tugatish';el('aiRecord').classList.add('recording');el('aiRecordStatus').textContent='Yozilmoqda: 00:00';recordTimer=setInterval(()=>{const sec=Math.floor((Date.now()-recordStart)/1000);el('aiRecordStatus').textContent='Yozilmoqda: '+String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');if(sec>=180)stopRecord();},250);updateButton();
    }catch(e){stopRecord(true);setNotice('Mikrofonga ruxsat berilmadi. Ovoz faylini yuklab ko‘ring.');}
  };
  el('aiAudioFile').onchange=()=>{const f=el('aiAudioFile').files[0];if(!f)return;if(f.size>15*1024*1024){setNotice('Audio fayl 15 MB dan oshmasin.');el('aiAudioFile').value='';return;}stopRecord(true);setClip(f);setNotice('');};
  async function toWav(blob,local=false){
    if(!blob)throw Error('Avval audio yozing yoki fayl yuklang.');
    const AudioCtx=window.AudioContext||window.webkitAudioContext,Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    if(!AudioCtx||!Offline)throw Error('Bu brauzer audio tahlilga mos emas. Yangilangan Telegram yoki brauzerdan foydalaning.');
    const ctx=new AudioCtx();let decoded;
    try{decoded=await ctx.decodeAudioData(await blob.arrayBuffer());}catch{throw Error('Audio formatini ochib bo‘lmadi. MP3 yoki WAV ishlating.');}finally{await ctx.close().catch(()=>{});}
    if(decoded.duration<10||decoded.duration>180.1)throw Error('Audio 10 soniyadan 3 daqiqagacha bo‘lishi kerak.');
    const count=Math.min(2880000,Math.floor(decoded.duration*16000));const offline=new Offline(1,count,16000);const source=offline.createBufferSource();source.buffer=decoded;source.connect(offline.destination);source.start();const pcm=(await offline.startRendering()).getChannelData(0);
    if(local)return pcm;
    const buf=new ArrayBuffer(44+pcm.length*2),v=new DataView(buf);
    const write=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
    write(0,'RIFF');v.setUint32(4,buf.byteLength-8,true);write(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);write(36,'data');v.setUint32(40,pcm.length*2,true);
    for(let i=0;i<pcm.length;i++){const s=Math.max(-1,Math.min(1,pcm[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true);}
    return fileData(new Blob([buf],{type:'audio/wav'}));
  }
  el('aiOffline').onclick=()=>{
    const text=el('aiEssay').value.trim();
    const words=text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)||[];
    if(words.length<15){setNotice('Kamida 15 so‘zli inglizcha javob yozing.');return;}
    const paragraphs=text.split(/\n\s*\n/).filter(p=>p.trim()).length;
    const sentences=text.split(/[.!?]+/).filter(p=>p.trim()).length;
    const target=el('aiExam').value==='ielts'?(el('aiMode').value==='task2'?250:150):null;
    const counts=new Map();
    for(const w of words.map(w=>w.toLowerCase()).filter(w=>w.length>=5))counts.set(w,(counts.get(w)||0)+1);
    const repeated=[...counts].filter(([,n])=>n>=4).sort((a,b)=>b[1]-a[1]).slice(0,5);
    result.replaceChildren();
    const card=element('article',undefined,'ai-result-card');
    card.append(element('h3','Tezkor matn diagnostikasi'),element('small','Qurilmangizda hisoblandi. AI bahosi yoki rasmiy band emas.'),element('p',words.length+' so‘z · '+paragraphs+' bo‘lim · '+sentences+' gap'));
    if(target)card.append(element('p',words.length<target?'So‘z soni '+target+' dan kam. Dalillar va misollarni rivojlantiring.':'So‘z soni '+target+' yoki undan ko‘p. G‘oyalarni aniq va izchil ifodalashni tekshiring.'));
    card.append(element('p',paragraphs===1?'Javobni mazmunli paragraflarga ajratishni ko‘rib chiqing.':'Har bir paragrafda bitta asosiy fikr va dalil bo‘lishini tekshiring.'));
    if(repeated.length)card.append(element('p','Takror ishlatilgan so‘zlar: '+repeated.map(([w,n])=>w+' ('+n+')').join(', ')+'. Takrorlar har doim xato emas; kontekstni tekshiring.'));
    card.append(element('p','Grammatika, mazmun va band darajasini ishonchli aniqlash uchun AI ulanishi kerak.'));
    result.append(card);result.scrollIntoView({behavior:'smooth',block:'start'});
  };
  function renderAssessment(r,exam){
    result.replaceChildren();
    let score=exam==='ielts'?(r.band==null?'—':Number(r.band).toFixed(1)):(r.cefr&&r.cefr!=='not_assessable'?r.cefr:'—');
    const scoreBox=element('article',undefined,'ai-result-card ai-score'),info=element('div');info.append(element('h3',exam==='ielts'?'Taxminiy IELTS band':'Taxminiy CEFR daraja'),element('small','Mashq natijasi · rasmiy baho emas'));scoreBox.append(element('b',score),info);result.append(scoreBox);
    const summary=element('article',undefined,'ai-result-card');summary.append(element('h3','Umumiy xulosa'),element('p',r.summary),element('p',r.limitations,'ai-small'));result.append(summary);
    for(const c of r.criteria||[]){const card=element('article',undefined,'ai-result-card'),head=element('div',undefined,'ai-criteria-head');head.append(element('h4',c.name),element('b',c.score==null?'—':c.score+'/9'));const bar=element('div',undefined,'ai-progress'),fill=element('span');fill.style.width=(c.score==null?0:c.score/9*100)+'%';bar.append(fill);card.append(head,bar,element('p',c.feedback));if(c.evidence)card.append(element('p','Dalil: '+c.evidence,'ai-small'));result.append(card);}
    if(r.corrections?.length){const card=element('article',undefined,'ai-result-card');card.append(element('h3','Xatolar va tuzatishlar'));for(const c of r.corrections){const fix=element('div',undefined,'ai-fix');fix.append(element('p',c.original,'ai-original'),element('p',c.improved,'ai-correct'),element('p',c.reason));card.append(fix);}result.append(card);}
    if(r.plan?.length){const card=element('article',undefined,'ai-result-card');card.append(element('h3',exam==='ielts'?'Band 9 sari reja':'Yuqori CEFR darajasiga reja'));const list=element('ol');r.plan.forEach(p=>list.append(element('li',p)));card.append(list);result.append(card);}
    if(r.improved_example){const card=element('article',undefined,'ai-result-card');card.append(element('h3','Yaxshilangan namuna'),element('p',r.improved_example));result.append(card);}
    result.scrollIntoView({behavior:'smooth',block:'start'});
  }
  el('aiForm').onsubmit=async e=>{
    e.preventDefault();if(pending)return;if(!online()){
      pending=true;setNotice('');updateButton();
      try{await localCheck();}catch(error){setNotice(error.message);}finally{pending=false;updateButton();}
      return;
    }if(!el('aiConsent').checked){setNotice('AI orqali tahlilga rozilik belgilanishi kerak.');return;}setNotice('');pending=true;updateButton();
    const active=kind,exam=el('aiExam').value;const payload={kind:active,exam,consent:true,provider:usesOpenAi()?'openai':'cloudflare'};
    try{
      if(active==='advisor'){payload.question=el('aiQuestion').value.trim();if(!payload.question)throw Error('Savol yozing.');payload.history=history.slice(-6);}
      else{payload.task=el('aiTask').value.trim();if(payload.task.length<5)throw Error('Imtihon savolini yozing.');if(active==='writing'){payload.mode=el('aiMode').value;payload.essay=el('aiEssay').value.trim();if(payload.essay.split(/\s+/).length<15)throw Error('Kamida 15 so‘z yozing.');const img=!el('aiImageLabel').hidden&&el('aiImage').files[0];if(img){if(img.size>2500000)throw Error('Rasm 2.5 MB dan oshmasin.');payload.image=await fileData(img);}}else payload.audio=await toWav(clip);}
      const r=await api('/api/ai/analyze',{method:'POST',body:JSON.stringify(payload)});
      if(active==='advisor'){history.push({role:'user',text:payload.question},{role:'assistant',text:r.answer});history=history.slice(-12);addBubble('user',payload.question);addBubble('assistant',r.answer);el('aiQuestion').value='';}
      else renderAssessment(r,exam);
    }catch(e){setNotice(e.message||'Tahlil yakunlanmadi.');if(e.status>=500||e.status===429){status=null;updateButton();return;}}
    finally{pending=false;updateButton();if(status)await refresh();}
  };
  window.KaiserAI={open,leave};setMode();
})();
