(function(){
'use strict';
const el=(tag,cls,str)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(str!=null)x.textContent=str;return x};
const btn=(label,fn,cls='secondary-btn')=>{let b=el('button',cls,label);b.type='button';b.onclick=fn;return b};
const root=()=>$('satOfficialScreen');
let state=null,timer=null,busy=false;
function external(url){if(window.Telegram?.WebApp?.openLink)window.Telegram.WebApp.openLink(url);else window.open(url,'_blank','noopener,noreferrer')}
function links(resource){let wrap=el('div','sat-official-links');wrap.append(btn('Savollar PDF ↗',()=>external(resource.pdf),'primary-btn'),btn('Ball hisoblash ↗',()=>external(resource.scoring)),btn('Javoblar va izohlar ↗',()=>external(resource.explanations)));return wrap}
async function catalog(box,query='',filter='all',valid=()=>true){
 const data=await api('/api/sat/official');if(!valid())return;
 let hero=el('div','official-hero');let top=el('div','official-source','COLLEGE BOARD · RASMIY MANBA');hero.append(top,el('h3','','Original SAT practice'),el('p','','Rasmiy e’lon qilingan 8 ta to‘liq mashq to‘plami. PDF shakli adaptiv emas; real imtihonda tushgan sana tasdiqlanmagan.'),btn('Bluebook’da adaptiv mashq ↗',()=>external(data.bluebook),'secondary-btn full'),btn('Rasmiy savollar banki ↗',()=>external('https://satsuite.collegeboard.org/practice/student-question-bank'),'secondary-btn full'));
 box.append(hero);
 let cards=el('div','official-grid');
 for(let m of data.resources.filter(m=>(m.title.toLowerCase().includes(query)||('rasmiy original '+m.number).includes(query))&&(filter==='free'||filter==='all'||(filter==='resumable'&&m.resume))).sort((a,b)=>Number(!!b.resume)-Number(!!a.resume))){
  let c=el('article','official-card');
  let h=el('div','official-card-top');h.append(el('span','official-number',String(m.number).padStart(2,'0')),el('span','official-tag',m.resume?'DAVOM ETMOQDA':'RASMIY PDF'));c.append(h,el('h3','',m.title),el('small','official-date','Imtihon sanasi: tasdiqlanmagan'),el('p','','4 modul · 164 daqiqa + 10 daqiqa tanaffus'),links(m),btn(m.resume?'Taymerni davom ettirish':'Taymerli mashqni boshlash',()=>start(m),'primary-btn full'));cards.append(c)
 }
 box.append(cards);
 if(!cards.children.length)box.append(el('p','empty','Mos rasmiy mashq topilmadi.'));
 let foot=el('p','official-foot','Tekshirilgan manba: 17.12.2026. PDF va javoblar College Board saytida ochiladi. KAISER materiallarning noshiri emas.');box.append(foot,btn('Rasmiy manbani ko‘rish ↗',()=>external(data.source),'secondary-btn full'));
}
async function start(m){
 if(busy)return;
 if(!m.resume&&!confirm('Rasmiy PDF alohida ochiladi. Javoblaringizni PDF yoki qog‘ozda belgilang. Taymerni boshlaysizmi?'))return;
 busy=true;try{state=m.resume?await api('/api/sat/official/'+m.resume):await api('/api/sat/official/start',{method:'POST',body:JSON.stringify({resourceId:m.id})});open(state)}catch(e){toast(e.message)}finally{busy=false}
}
function leave(){window.KaiserSatTools?.close();clearInterval(timer);timer=null}
function exit(){if(state&&!state.completed&&state.stage&&!confirm('Mashqdan chiqasizmi? Taymer davom etadi.'))return;leave();showView('dashboard');renderTests()}
function open(next){state=next;showView('satOfficial');render()}
function tick(){
 if(!state?.stage||!state.deadline)return;
 const seconds=Math.max(0,Math.ceil((new Date(state.deadline).getTime()-Date.now())/1000));
 let t=$('officialClock');if(t)t.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 if(!seconds){let msg=$('officialTimeNote');if(msg)msg.textContent='Vaqt tugadi. Keyingi bosqichga o‘ting.';let b=$('officialNext');if(b)b.textContent='Keyingi bosqich →'}
}
async function advance(){
 if(busy||!state?.stage)return;
 if(Date.now()<new Date(state.deadline).getTime()&&!confirm('Bosqichni muddatidan oldin tugatasizmi?'))return;
 busy=true;try{open(await api('/api/sat/official/'+state.id+'/next',{method:'POST',body:JSON.stringify({step:state.step})}))}catch(e){toast(e.message)}finally{busy=false}
}
function scoreField(label){
 let wrap=el('label','official-score-field',label);let input=el('input','sat-input');input.type='number';input.min='200';input.max='800';input.step='10';input.placeholder='200–800';input.required=true;wrap.append(input);return {wrap,input}
}
function render(){
 leave();let box=root();box.replaceChildren();
 let head=el('header','sat-head');head.append(btn('← Chiqish',exit),el('strong','',state.resource.title));box.append(head);if(!state.completed&&state.stage&&Number(state.step)>=3)window.KaiserSatTools.add(head);
 let note=el('div','official-hero');note.append(el('span','official-source','RASMIY QOG‘OZ MASHQI'),el('p','','Savollarni manba PDF da o‘qing. Ballni rasmiy hisoblash qo‘llanmasi orqali aniqlaysiz.'));box.append(note);
 if(state.completed){
  let result=el('div','sat-result');result.append(el('span','sat-tag','FOYDALANUVCHI KIRITGAN MASHQ BALLI'),el('div','sat-score',state.score+' / 1600'),el('p','','Reading & Writing: '+state.rw+' · Math: '+state.math),el('small','','Bu KAISER tomonidan avtomatik hisoblangan yoki College Board tomonidan tasdiqlangan natija emas.'));box.append(result,links(state.resource),btn('Bosh sahifa',exit,'primary-btn full'));return
 }
 if(!state.stage){
  let card=el('div','sat-question');card.append(el('h2','','Mashq yakunlandi'),el('p','','Rasmiy javoblar va ball hisoblash qo‘llanmasi bilan natijangizni aniqlang, so‘ng ikki bo‘lim ballini kiriting.'),links(state.resource));
  let form=el('form','official-score-form'),rw=scoreField('Reading & Writing'),math=scoreField('Math');form.append(rw.wrap,math.wrap,el('small','official-foot','Ball qo‘lda kiritiladi va faqat mashqlar tarixida saqlanadi. Coin yoki reytingga ta’sir qilmaydi.'));
  let save=el('button','primary-btn full','Natijani tarixga saqlash');save.type='submit';form.append(save);form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;busy=true;save.disabled=true;try{open(await api('/api/sat/official/'+state.id+'/score',{method:'POST',body:JSON.stringify({rw:Number(rw.input.value),math:Number(math.input.value)})}))}catch(e){toast(e.message)}finally{busy=false;save.disabled=false}};card.append(form);box.append(card);return
 }
 let card=el('div','sat-question');let bar=el('div','official-stagebar');for(let i=0;i<5;i++)bar.append(el('span',i<=state.step?'on':''));let clock=el('div','official-clock');clock.id='officialClock';let desc=el('small','official-foot','Taymer PDF boshqa oynada ochilganda ham davom etadi.');desc.id='officialTimeNote';card.append(bar,el('h2','',state.stage.name),clock,desc);
 if(state.step!==2){card.append(btn('Rasmiy savollar PDF ↗',()=>external(state.resource.pdf),'primary-btn full'),el('p','','PDF ichidan hozirgi modulni oching. Javoblarni PDF yoki qog‘ozda belgilang.'))}
 let next=btn(state.step===2?'Mathni boshlash →':'Bosqichni yakunlash →',advance,'secondary-btn full');next.id='officialNext';card.append(next);box.append(card);tick();timer=setInterval(tick,1000)
}
function historyRow(x){let row=el('div','list-row'),copy=el('div');copy.style.flex='1';copy.append(el('b','',x.title),el('small','',fmtDate(x.created_at)+' · Qo‘lda kiritilgan · RW '+x.rw+' · Math '+x.math));row.append(copy,btn(x.score+' ball',async()=>{try{open(await api('/api/sat/official/'+x.id))}catch(e){toast(e.message)}}));return row}
window.KaiserSatOfficial={catalog,historyRow,leave,exit};
})();
