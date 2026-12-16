(() => {
'use strict';
const $a=id=>document.getElementById(id);
const root=$a('arcadePlay'),hub=$a('arcadeHub');
const games=[
 {id:'runner',name:'NEON SKYWAY',tag:'ACTION',desc:'Kelajak shahri osmon yo‘llarida yugur. To‘siqlardan qoch, kristallar yig‘.',icon:'➤',color:'cyan'},
 {id:'math',name:'MATH RUSH',tag:'BILIM',desc:'60 soniyada 10 ta matematik savolga javob ber.',icon:'∑',color:'blue'},
 {id:'word',name:'WORD LAB',tag:'ENGLISH',desc:'Inglizcha so‘zlarning ma’nosini top.',icon:'Aa',color:'purple'},
 {id:'merge',name:'FUSION GRID',tag:'PUZZLE',desc:'Sonlarni birlashtir. Eng katta blokni hosil qil.',icon:'2⁴',color:'gold'},
 {id:'memory',name:'MEMORY VAULT',tag:'XOTIRA',desc:'Yashiringan belgilar juftligini eslab top.',icon:'◇',color:'mint'},
 {id:'duel',name:'KAISER DUEL',tag:'2 O‘YINCHI',desc:'Do‘sting bilan bir xil savollarda bellash.',icon:'⚔',color:'rose'}
];
let cleanup=()=>{},generation=0,active=false,starting=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const post=(url,data={})=>api(url,{method:'POST',body:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
const button=(text,fn,cls='ag-primary')=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.onclick=fn;return b};
const playbox=()=>root.querySelector('.ag-stage');
function stop(){generation++;try{cleanup()}catch{}cleanup=()=>{};active=false;starting=false}
function leave(){stop()}
function open(type){
 stop();showView('gameplay');const g=games.find(x=>x.id===type);active=true;
 root.innerHTML='<div class="ag-top"><button class="ag-back" aria-label="Arcadega qaytish">‹</button><div><small>'+g.tag+'</small><h2>'+g.name+'</h2></div><span class="ag-mini">KAISER</span></div><div class="ag-stage"></div>';
 root.querySelector('.ag-back').onclick=()=>openHub();
 const stage=playbox();if(type==='runner')runner(stage);else if(type==='merge')merge(stage);else if(type==='memory')memory(stage);else if(type==='duel')duelLobby(stage);else startQuiz(type,stage);
}
async function openHub(){
 stop();showView('games');const id=generation;
 hub.innerHTML='<div class="ag-hero"><div class="ag-hero-copy"><small>KAISER ARCADE</small><h2>O‘YINNI<br> BOSHLANG.</h2><p>Rekord o‘rnatish. Bilimni sinash. Do‘stlar bilan bellashish.</p><button class="ag-primary" id="arcadeLaunch">NEON SKYWAY <span>→</span></button></div><div class="ag-hero-art" aria-hidden="true"><div class="ag-orbit"></div><div class="ag-moon"></div><div class="ag-buildings"></div><div class="ag-road"></div><div class="ag-ship">➤</div></div></div><div class="ag-reward"><span class="ag-reward-coin">◈</span><div><b>Kunlik mukofot · 1 coin</b><small>Math Rush, Word Lab yoki Duel: kamida 8/10. Barchasi uchun jami 1 coin.</small></div></div><div class="ag-heading"><h3>O‘yinlar</h3><span>6 TA</span></div><div class="ag-grid"></div><div class="ag-heading"><h3>Haftalik bilim reytingi</h3><button id="arcadeRefresh" class="ag-link">Yangilash</button></div><div class="ag-leaders" id="arcadeLeaders">Yuklanmoqda…</div><div id="arcadeDuels"></div>';
 hub.querySelector('#arcadeLaunch').onclick=()=>open('runner');
 const grid=hub.querySelector('.ag-grid');
 games.forEach(g=>{const card=document.createElement('button');card.className='ag-card ag-'+g.color;card.type='button';card.innerHTML='<div class="ag-card-art"><span>'+g.icon+'</span><i></i><small>'+g.tag+'</small></div><div class="ag-card-copy"><b>'+g.name+'</b><p>'+g.desc+'</p><div class="ag-card-bottom"><span data-record="'+g.id+'">REKORD —</span><b>O‘YNASH →</b></div></div>';card.onclick=()=>open(g.id);grid.append(card)});
 hub.querySelector('#arcadeRefresh').onclick=()=>openHub();
 try{
  const d=await api('/api/games/catalog');if(generation!==id||$a('games').hidden)return;
  for(const r of d.records||[]){const el=hub.querySelector('[data-record="'+r.kind+'"]');if(el)el.textContent='REKORD '+Number(r.best).toLocaleString()}
  const l=hub.querySelector('#arcadeLeaders');l.replaceChildren();
  if(!d.leaders.length)l.textContent='Hali natijalar yo‘q. Birinchi bo‘ling!';
  d.leaders.forEach((v,i)=>{const row=document.createElement('div');row.className='ag-rank';row.innerHTML='<b>#'+(i+1)+'</b><span>'+esc(v.name)+'<small>'+ (v.kind==='math'?'Math Rush':'Word Lab')+'</small></span><strong>'+v.score+'/10</strong>';l.append(row)});
  if(d.duels.length){const box=hub.querySelector('#arcadeDuels');box.innerHTML='<div class="ag-heading"><h3>Duel xonalari</h3></div>';d.duels.forEach(d=>box.append(button('Xona '+d.code+' · natijani ko‘rish',()=>{open('duel');showDuel(d.code,playbox())},'ag-secondary ag-wide')))}
 }catch(e){if(generation===id){const l=hub.querySelector('#arcadeLeaders');if(l)l.textContent='Reyting vaqtincha yuklanmadi. O‘yinlarni davom ettirishingiz mumkin.'}}
}
function result(stage,title,score,lines,again,extra){
 stage.innerHTML='<div class="ag-result"><div class="ag-medal">✦</div><small>'+esc(title)+'</small><strong>'+esc(score)+'</strong><p>'+esc(lines)+'</p><div class="ag-result-buttons"></div><div class="ag-extra"></div></div>';
 const controls=stage.querySelector('.ag-result-buttons');controls.append(button('Qayta o‘ynash',again),button('O‘yinlar',openHub,'ag-secondary'));if(extra)extra(stage.querySelector('.ag-extra'));
}
function personal(stage,kind,score,again,description){
 cleanup();cleanup=()=>{};const id=generation;result(stage,'O‘YIN YAKUNLANDI',score.toLocaleString('uz-UZ'),description+' · 0 coin',again);
 post('/api/games/arcade',{kind,score}).then(r=>{if(id===generation){const el=stage.querySelector('.ag-extra');if(el)el.textContent='Shaxsiy rekord: '+r.best.toLocaleString()}}).catch(()=>{if(id===generation){const el=stage.querySelector('.ag-extra');if(el)el.textContent='Rekord serverga saqlanmadi.'}});
}
async function startQuiz(kind,stage,route,body){
 if(starting)return;starting=true;const id=generation;
 stage.innerHTML='<div class="ag-loading">Savollar tayyorlanmoqda…</div>';
 try{
  const r=await post(route||'/api/games/round',body||{kind});if(id!==generation)return;starting=false;quiz(stage,r);
 }catch(e){if(id!==generation)return;starting=false;stage.innerHTML='<div class="ag-result"><p>'+esc(e.message)+'</p><div class="ag-result-buttons"></div></div>';stage.querySelector('.ag-result-buttons').append(button('Qayta urinish',()=>open(kind)),button('O‘yinlar',openHub,'ag-secondary'))}
}
function quiz(stage,r){
 const id=generation;let index=0,answers=Array(r.questions.length).fill(-1),deadline=Date.now()+r.seconds*1000,finishing=false,timer,started=Date.now();
 const render=()=>{
  if(index>=r.questions.length)return finish();
  const q=r.questions[index];stage.innerHTML='<div class="ag-quiz-hud"><span>SAVOL <b>'+(index+1)+'/'+r.questions.length+'</b></span><span class="ag-clock">⏱ <b id="agTime">60</b></span></div><div class="ag-progress"><i style="width:'+index/r.questions.length*100+'%"></i></div>'+(r.code?'<div class="ag-code">Duel kodi: <strong>'+r.code+'</strong></div>':'')+'<div class="ag-question"><small>'+ (r.kind==='word'?'MA’NOSINI TANLANG':'JAVOBNI TANLANG')+'</small><h2>'+esc(q.text)+'</h2></div><div class="ag-options"></div><div class="ag-quiz-actions"></div>';
  const opts=stage.querySelector('.ag-options');q.options.forEach((v,i)=>opts.append(button(v,()=>choose(i),'ag-option')));
  stage.querySelector('.ag-quiz-actions').append(button('O‘tkazish →',()=>choose(-1),'ag-secondary'));
  tick();
 };
 function choose(i){if(finishing)return;answers[index]=i;index++;render()}
 function tick(){if(finishing)return;const left=Math.max(0,Math.ceil((deadline-Date.now())/1000));const t=stage.querySelector('#agTime');if(t)t.textContent=left;if(!left)finish()}
 async function finish(){
  if(finishing||id!==generation)return;finishing=true;clearInterval(timer);stage.innerHTML='<div class="ag-loading">Natija tekshirilmoqda…</div>';
  if(Date.now()-started<1600)await new Promise(r=>setTimeout(r,1600));if(id!==generation)return;
  try{
   const out=await post('/api/games/round/'+r.id+'/finish',{answers});if(id!==generation)return;
   if(typeof currentUser==='object'&&currentUser){currentUser.coins=out.balance;$a('coinBalance').textContent=$a('statCoins').textContent=out.balance;}
   result(stage,'NATIJA',out.score+'/'+out.total,'+'+out.coins+' coin · Kunlik limit 1 coin',()=>open(r.kind),extra=>{if(out.code)extra.append(button('Duel natijasi · '+out.code,()=>showDuel(out.code,stage),'ag-secondary ag-wide'))});
  }catch(e){if(id!==generation)return;finishing=false;stage.innerHTML='<div class="ag-result"><p>'+esc(e.message)+'</p><div class="ag-result-buttons"></div></div>';stage.querySelector('.ag-result-buttons').append(button('Natijani qayta yuborish',finish),button('O‘yinlar',openHub,'ag-secondary'))}
 }
 cleanup=()=>{clearInterval(timer);finishing=true};timer=setInterval(tick,200);render();
}
function duelLobby(stage){
 stage.innerHTML='<div class="ag-duel-card"><div class="ag-duel-emblem">⚔</div><h2>1 vs 1</h2><p>Bir xil 10 savol. Har bir ishtirokchiga 60 soniya. Kim ko‘proq to‘g‘ri ishlaydi?</p><div class="ag-duel-buttons"></div><form id="agJoin"><label for="agCode">Do‘stingizning xona kodi</label><div><input id="agCode" maxlength="8" placeholder="A1B2C3D4" autocomplete="off" autocapitalize="characters" required><button class="ag-primary" type="submit">Qo‘shilish</button></div></form><small>Xona 24 soat amal qiladi. Do‘stingiz hozir onlayn bo‘lmasa ham o‘ynashi mumkin.</small></div>';
 stage.querySelector('.ag-duel-buttons').append(button('Yangi duel yaratish',()=>startQuiz('duel',stage,'/api/games/duel/create')));
 stage.querySelector('#agJoin').onsubmit=e=>{e.preventDefault();startQuiz('duel',stage,'/api/games/duel/join',{code:stage.querySelector('#agCode').value})};
}
async function showDuel(code,stage){
 const id=generation;stage.innerHTML='<div class="ag-loading">Duel natijasi yuklanmoqda…</div>';
 try{const d=await api('/api/games/duel/'+code);if(id!==generation)return;
  let msg=d.myScore==null?'Sizning urinish yakunlanmagan.':d.otherScore==null?(d.expired?'Raqib vaqtida yakunlamadi.':d.joined?'Raqib natijasi kutilmoqda.':'Do‘stingizga xona kodini yuboring.'):d.myScore>d.otherScore?'G‘alaba!':d.myScore===d.otherScore?'Durang!':'Raqib g‘olib!';
  stage.innerHTML='<div class="ag-duel-card"><div class="ag-duel-emblem">⚔</div><h2>'+esc(msg)+'</h2><div class="ag-versus"><div><small>SIZ</small><b>'+ (d.myScore??'—')+'</b></div><strong>VS</strong><div><small>RAQIB</small><b>'+(d.otherScore??'—')+'</b></div></div><div class="ag-code">Xona kodi <strong>'+esc(code)+'</strong></div><div class="ag-result-buttons"></div></div>';
  const c=stage.querySelector('.ag-result-buttons');c.append(button('Kodni nusxalash',async()=>{try{await navigator.clipboard.writeText(code);toast('Kod nusxalandi')}catch{toast('Xona kodi: '+code)}},'ag-secondary'),button('Yangilash',()=>showDuel(code,stage)),button('Yangi duel',()=>open('duel'),'ag-secondary'));
 }catch(e){if(id===generation)stage.innerHTML='<div class="ag-result"><p>'+esc(e.message)+'</p></div>'}
}
function runner(stage){
 stage.innerHTML='<div class="ag-runner-hud"><div><small>MASOFA</small><b id="agDistance">0 m</b></div><div><small>KRISTALL</small><b id="agCrystals">0</b></div><button id="agPause" class="ag-secondary">Ⅱ</button></div><div class="ag-runner-frame"><canvas id="agCanvas" aria-label="Neon Skyway o‘yin maydoni"></canvas><div id="agRunOverlay" class="ag-run-overlay"><div class="ag-run-title">NEON<br>SKYWAY</div><p>Osmon yo‘llarida tezlikni sinang.</p><button id="agStart" class="ag-primary">BOSHLASH →</button><small>← → yo‘lak · ↑ sakrash · ↓ sirpanish</small></div></div><div class="ag-controls"><button data-act="left" aria-label="Chapga">←</button><button data-act="jump" aria-label="Sakrash">↑</button><button data-act="slide" aria-label="Sirpanish">↓</button><button data-act="right" aria-label="O‘ngga">→</button></div><p class="ag-help">Ekranda suring yoki tugmalardan foydalaning. Kristallar faqat o‘yin ochkosi.</p>';
 const canvas=stage.querySelector('canvas'),frame=stage.querySelector('.ag-runner-frame'),ctx=canvas.getContext('2d',{alpha:false}),overlay=stage.querySelector('#agRunOverlay');
 if(!ctx){stage.textContent='Qurilmangiz canvas o‘yinini qo‘llamaydi.';return}
 let W=320,H=480,DPR=1,lane=0,visual=0,jump=0,slide=0,dist=0,crystals=0,objs=[],decor=[],timer=0,raf=0,last=0,state='idle',touch=null,lastHud=-1,disposed=false;
 let rng=()=>Math.random();
 const resize=()=>{const rect=frame.getBoundingClientRect();W=Math.max(280,rect.width);H=Math.max(300,rect.height);DPR=Math.min(1.8,window.devicePixelRatio||1);canvas.width=Math.floor(W*DPR);canvas.height=Math.floor(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);draw()};
 const colors=['#0c2340','#102b48','#11203e','#162c50','#1b2648'],buildings=Array.from({length:22},(_,i)=>({x:i/21,w:0.025+rng()*0.035,h:0.04+rng()*.16,c:colors[i%colors.length],lit:i%3===0}));
 function act(a){if(state!=='running')return;if(a==='left')lane=Math.max(-1,lane-1);if(a==='right')lane=Math.min(1,lane+1);if(a==='jump'&&jump<=0&&slide<=0)jump=.85;if(a==='slide'&&slide<=0&&jump<=0)slide=.75}
 function reset(){lane=visual=jump=slide=dist=crystals=timer=0;objs=[];lastHud=-1;state='running';overlay.hidden=true;last=0;cancelAnimationFrame(raf);raf=requestAnimationFrame(loop)}
 function pause(auto=false){if(state!=='running')return;state='paused';cancelAnimationFrame(raf);overlay.hidden=false;overlay.innerHTML='<div class="ag-run-title">PAUZA</div><p>'+ (auto?'Ilova fon rejimiga o‘tdi.':'Davom etishga tayyormisiz?')+'</p><button class="ag-primary">DAVOM ETISH →</button>';overlay.querySelector('button').onclick=()=>{if(disposed)return;state='running';overlay.hidden=true;last=0;raf=requestAnimationFrame(loop)};overlay.append(button('Rekordni saqlash va yakunlash',end,'ag-secondary'))}
 function spawn(){
  const free=Math.floor(rng()*3)-1, type=rng()<.48?'block':rng()<.6?'gate':'wall';const busy=[-1,0,1].filter(x=>x!==free);
  const chosen=rng()<.35?busy:busy.slice(0,1);
  for(const l of chosen)objs.push({l,z:1.12,type,hit:false});
  objs.push({l:free,z:1.02,type:'crystal',hit:false});
 }
 function end(){state='ended';cancelAnimationFrame(raf);const points=Math.min(1000000,Math.floor(dist)+crystals*30);personal(stage,'runner',points,()=>open('runner'),Math.floor(dist)+' m · '+crystals+' kristall')}
 function step(dt){
  const speed=Math.min(.79,.30+dist/7500);dist+=dt*(42+Math.min(90,dist/45));visual+=(lane-visual)*Math.min(1,dt*16);jump=Math.max(0,jump-dt);slide=Math.max(0,slide-dt);
  timer-=dt;if(timer<=0){spawn();timer=Math.max(.75,1.65-dist/11000)}
  for(const o of objs){o.z-=dt*speed;if(!o.hit&&o.z<=.13&&o.z>-.09&&o.l===lane){if(o.type==='crystal'){o.hit=true;crystals++}else{const safe=(o.type==='block'&&jump>.13)||(o.type==='gate'&&slide>.08);if(safe)o.hit=true;else{end();return}}} }objs=objs.filter(o=>o.z>-.18);
  const n=Math.floor(dist/5);if(n!==lastHud){lastHud=n;stage.querySelector('#agDistance').textContent=Math.floor(dist)+' m';stage.querySelector('#agCrystals').textContent=crystals;}
 }
 function proj(l,z){const p=Math.pow(Math.max(0,1-z),1.45);return {x:W/2+l*(W*.39*p+W*.035),y:H*.25+H*.69*p,p}}
 function draw(){
  if(disposed)return;ctx.setTransform(DPR,0,0,DPR,0,0);const mid=W/2,horizon=H*.25;
  let sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#101334');sky.addColorStop(.33,'#293354');sky.addColorStop(1,'#050b17');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='#aafff5';ctx.beginPath();ctx.arc(W*.77,H*.12,H*.065,0,Math.PI*2);ctx.fill();ctx.fillStyle='#182645';ctx.fillRect(W*.68,H*.126,W*.18,H*.012);
  buildings.forEach(b=>{const x=b.x*W,bw=b.w*W,bh=b.h*H;ctx.fillStyle=b.c;ctx.fillRect(x,horizon-bh,bw,bh);if(b.lit){ctx.fillStyle='#4e8295';for(let j=0;j<3;j++)ctx.fillRect(x+bw*.26,horizon-bh+6+j*8,Math.max(1,bw*.18),2)}});
  ctx.fillStyle='#111d31';ctx.beginPath();ctx.moveTo(mid-W*.07,horizon);ctx.lineTo(mid+W*.07,horizon);ctx.lineTo(W*1.01,H);ctx.lineTo(-W*.01,H);ctx.closePath();ctx.fill();
  for(const l of [-1.5,-.5,.5,1.5]){const a=proj(l,1),b=proj(l,0);ctx.strokeStyle=Math.abs(l)>1?'#38f7e5':'#47607c';ctx.lineWidth=Math.abs(l)>1?3:1.4;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
  const offset=(dist/37)%1;for(let i=0;i<13;i++){const z=1-(i+offset)/13;if(z>1||z<0)continue;const a=proj(-1.5,z),b=proj(1.5,z);ctx.strokeStyle='rgba(83,180,209,'+(.12+a.p*.25)+')';ctx.lineWidth=1+a.p;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
  for(const z of [.25,.51,.77]){const a=proj(-1.8,z),b=proj(1.8,z);ctx.strokeStyle='rgba(69,167,210,.25)';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(a.x,a.y-35*a.p);ctx.moveTo(b.x,b.y);ctx.lineTo(b.x,b.y-35*b.p);ctx.stroke()}
  for(const o of [...objs].sort((a,b)=>b.z-a.z)){
   if(o.hit||o.z>1||o.z<-.1)continue;const p=proj(o.l,o.z),size=8+W*.22*p.p;
   if(o.type==='crystal'){ctx.fillStyle='#a5ffec';ctx.strokeStyle='#53fcff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p.x,p.y-size*.7);ctx.lineTo(p.x+size*.25,p.y-size*.3);ctx.lineTo(p.x,p.y);ctx.lineTo(p.x-size*.25,p.y-size*.3);ctx.closePath();ctx.fill();ctx.stroke()}
   else{let h=size*(o.type==='wall'?1.05:.62);const y=p.y-h-(o.type==='gate'?size*.6:0);ctx.fillStyle=o.type==='gate'?'#ffbd6e':'#355875';ctx.fillRect(p.x-size*.42,y,size*.84,h);ctx.fillStyle=o.type==='gate'?'#6c3b24':'#172c44';ctx.fillRect(p.x-size*.34,y+size*.12,size*.68,h-size*.16);ctx.strokeStyle='#fb9275';ctx.lineWidth=Math.max(1,3*p.p);ctx.strokeRect(p.x-size*.42,y,size*.84,h);if(o.type==='gate'){ctx.fillStyle='#ffdbad';ctx.fillRect(p.x-size*.4,y+h*.37,size*.8,Math.max(2,3*p.p))}}
  }
  const p=proj(visual,.09),j=jump>0?Math.sin(jump/.85*Math.PI)*H*.17:0;const h=slide>0?18:54;const x=p.x,y=p.y-j;
  ctx.fillStyle='rgba(6,14,28,.55)';ctx.beginPath();ctx.ellipse(p.x,p.y+8,24,7,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#76ffe9';ctx.beginPath();ctx.moveTo(x,y-h-13);ctx.lineTo(x+22,y-5);ctx.lineTo(x+12,y-8);ctx.lineTo(x,y+4);ctx.lineTo(x-12,y-8);ctx.lineTo(x-22,y-5);ctx.closePath();ctx.fill();
  ctx.fillStyle='#162c49';ctx.beginPath();ctx.moveTo(x,y-h-5);ctx.lineTo(x+11,y-12);ctx.lineTo(x-11,y-12);ctx.closePath();ctx.fill();ctx.fillStyle='#effffc';ctx.fillRect(x-4,y-h/2,8,8);
 }
 function loop(t){if(disposed||state!=='running')return;const dt=last?Math.min(.05,(t-last)/1000):0;last=t;step(dt);if(state==='running'){draw();raf=requestAnimationFrame(loop)}}
 const key=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key)||state!=='running')return;e.preventDefault();act(({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'jump',ArrowDown:'slide',' ':'jump'})[e.key])};
 const down=e=>{touch=[e.clientX,e.clientY];canvas.setPointerCapture?.(e.pointerId)},up=e=>{if(!touch)return;const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))<12){act('jump');return}act(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy<0?'jump':'slide')};
 const vis=()=>{if(document.hidden)pause(true)};
 stage.querySelector('#agStart').onclick=reset;stage.querySelector('#agPause').onclick=()=>pause();stage.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>act(b.dataset.act));
 window.addEventListener('keydown',key);canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',()=>touch=null);document.addEventListener('visibilitychange',vis);window.addEventListener('resize',resize);
 cleanup=()=>{disposed=true;cancelAnimationFrame(raf);window.removeEventListener('keydown',key);window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',vis);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointerup',up)};
 resize();
}
function merge(stage){
 stage.innerHTML='<div class="ag-puzzle-hud"><div><small>OCHKO</small><b id="agMergeScore">0</b></div><button class="ag-secondary" id="agMergeFinish">Yakunlash</button></div><div class="ag-merge-grid"></div><div class="ag-controls"><button data-dir="left">←</button><button data-dir="up">↑</button><button data-dir="down">↓</button><button data-dir="right">→</button></div><p class="ag-help">Bir xil raqamli bloklarni surib birlashtiring.</p>';
 const grid=stage.querySelector('.ag-merge-grid');let board=Array(16).fill(0),score=0,finished=false,touch=null;
 function add(){const empty=board.map((v,i)=>v===0?i:-1).filter(x=>x>=0);if(empty.length)board[empty[Math.floor(Math.random()*empty.length)]]=Math.random()<.9?2:4}
 function lines(dir){return Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>dir==='left'?i*4+j:dir==='right'?i*4+3-j:dir==='up'?j*4+i:(3-j)*4+i))}
 function canMove(){return board.includes(0)||lines('left').concat(lines('up')).some(line=>line.some((x,i)=>i>0&&board[x]===board[line[i-1]]))}
 function draw(){grid.replaceChildren();board.forEach(v=>{const tile=document.createElement('div');tile.className='ag-tile';tile.dataset.v=v?Math.min(11,Math.log2(v)):0;tile.textContent=v||'';grid.append(tile)});stage.querySelector('#agMergeScore').textContent=score}
 function move(dir){if(finished)return;const before=board.join(',');for(const line of lines(dir)){let vals=line.map(i=>board[i]).filter(Boolean),out=[];for(let i=0;i<vals.length;i++){if(vals[i]===vals[i+1]){out.push(vals[i]*2);score+=vals[i]*2;i++}else out.push(vals[i])}line.forEach((p,i)=>board[p]=out[i]||0)}if(before!==board.join(',')){add();draw()}if(!canMove())finish()}
 function finish(){if(finished)return;finished=true;personal(stage,'merge',Math.min(1000000,score),()=>open('merge'),'Eng katta blok: '+Math.max(...board))}
 const key=e=>{const dir={ArrowRight:'right',ArrowLeft:'left',ArrowUp:'up',ArrowDown:'down'}[e.key];if(dir){e.preventDefault();move(dir)}},down=e=>{touch=[e.clientX,e.clientY];grid.setPointerCapture?.(e.pointerId)},up=e=>{if(!touch)return;const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null;if(Math.max(Math.abs(dx),Math.abs(dy))>10)move(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up')};
 window.addEventListener('keydown',key);grid.addEventListener('pointerdown',down);grid.addEventListener('pointerup',up);stage.querySelectorAll('[data-dir]').forEach(b=>b.onclick=()=>move(b.dataset.dir));stage.querySelector('#agMergeFinish').onclick=finish;
 cleanup=()=>{finished=true;window.removeEventListener('keydown',key);grid.removeEventListener('pointerdown',down);grid.removeEventListener('pointerup',up)};add();add();draw();
}
function memory(stage){
 const symbols=['✦','◆','▲','●','✚','⬟','☾','✧'];let list=[...symbols,...symbols];for(let i=15;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
 let first=-1,second=-1,matched=new Set(),moves=0,lock=false,done=false,timeout,started=Date.now();
 stage.innerHTML='<div class="ag-puzzle-hud"><div><small>JUFTLIK</small><b id="agPairCount">0/8</b></div><div><small>URINISH</small><b id="agMoves">0</b></div><div><small>VAQT</small><b id="agMemTime">0s</b></div></div><div class="ag-memory-grid"></div><p class="ag-help">Har bir yashirin belgining juftini eslab toping.</p>';
 const grid=stage.querySelector('.ag-memory-grid');function render(){grid.replaceChildren();list.forEach((v,i)=>{const b=button(first===i||second===i||matched.has(i)?v:'?',()=>flip(i),'ag-mem-card');b.classList.toggle('open',first===i||second===i);b.classList.toggle('matched',matched.has(i));b.disabled=matched.has(i)||lock||first===i;grid.append(b)});stage.querySelector('#agPairCount').textContent=matched.size/2+'/8';stage.querySelector('#agMoves').textContent=moves;}
 function flip(i){if(done||lock||matched.has(i)||i===first)return;if(first===-1){first=i;render();return}second=i;moves++;lock=true;render();timeout=setTimeout(()=>{if(done)return;if(list[first]===list[second]){matched.add(first);matched.add(second)}first=second=-1;lock=false;render();if(matched.size===16){done=true;const secs=Math.floor((Date.now()-started)/1000),score=Math.max(100,2000-moves*45-secs*3);personal(stage,'memory',score,()=>open('memory'),moves+' urinish · '+secs+' soniya')}},650)}
 const t=setInterval(()=>{const el=stage.querySelector('#agMemTime');if(el)el.textContent=Math.floor((Date.now()-started)/1000)+'s'},1000);
 cleanup=()=>{done=true;clearTimeout(timeout);clearInterval(t)};render();
}
window.KaiserArcade={openHub,leave,isActive:()=>active};
$a('arcadeEntry').onclick=openHub;
})();
