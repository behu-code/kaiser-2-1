function activityView(id){
  const node=$('activityWeek');
  const days=['Dushanba','Seshanba','Chorshanba','Payshanba','Juma','Shanba','Yakshanba'];
  const labels={app:'Ilova',ms:'MS',sat:'SAT',paper:'SAT PDF',ielts:'IELTS'};
  const stamp=(v)=>new Date(Date.parse(v)+18000000).toISOString();
  const time=v=>stamp(v).slice(11,16);
  const short=v=>stamp(v).slice(5,10).split('-').reverse().join('.');
  const duration=ms=>{
    if(!ms)return '0 daq';
    const min=Math.floor(ms/60000);
    return !min?'<1 daq':(min>=60?Math.floor(min/60)+' soat ':'')+min%60+' daq';
  };
  function test(t){
    const end=t.finish?(short(t.finish)===short(t.start)?'':short(t.finish)+' ')+time(t.finish):'';
    const period=t.kind==='ielts'?'Natija saqlandi · '+time(t.start):time(t.start)+(end?' – '+end:' · boshlangan');
    const info=t.kind==='expired'?' · vaqt tugagan':t.seconds!=null?' · taymer '+duration(t.seconds*1000):'';
    return '<p style="overflow-wrap:anywhere"><b>'+esc(t.title)+'</b><br>'+period+info+'</p>'
  }
  async function load(offset){
    node.textContent='Faollik yuklanmoqda…';
    try{
      const data=await api('activity/'+id+'?week='+offset);
      const sum=k=>duration(data.reduce((v,d)=>v+d[k],0));
      node.innerHTML=`<div class="tools" style="justify-content:space-between"><button type="button" id="olderWeek" aria-label="Oldingi hafta" ${offset>=520?'disabled':''}>←</button><b>${short(data[0].date)} – ${short(data[6].date)} · ${stamp(data[6].date).slice(0,4)}</b><button type="button" id="newerWeek" aria-label="Keyingi hafta" ${offset===0?'disabled':''}>→</button></div>
        <p>Ilovada <b>${sum('ms')}</b> · Shundan testda <b>${sum('testMs')}</b></p>
        ${data.map((d,i)=>{
          const entries=d.spans.map(s=>`<div style="padding:5px 0;overflow-wrap:anywhere">${time(s.start)} – ${time(s.finish)} · ${labels[s.mode]} ${esc(s.label)} · ${duration(Date.parse(s.finish)-Date.parse(s.start))}</div>`).join('');
          const total=d.spans.length?duration(d.ms)+' · test '+duration(d.testMs):'—';
          return `<details style="padding:10px 1px;border-bottom:1px solid #41516a"><summary style="cursor:pointer"><b>${days[i]} · ${short(d.date)}</b><small>${total} · ${d.tests.length} ta test qaydi</small></summary>
          ${entries?'<h4>Ekrandagi vaqt</h4>'+entries:''}
          ${d.tests.length?'<h4>Testlar</h4>'+d.tests.map(test).join(''):''}
          ${!entries&&!d.tests.length?'Qayd yo‘q.':''}</details>`
        }).join('')}
        <small>Toshkent vaqti. Kun ustiga bosing. Ekrandagi vaqt taxminiy. Eski tashriflar davomiyligi mavjud emas. Test taymeri tanaffuslarni ham qamrashi mumkin.</small>`;
      node.querySelector('#olderWeek').onclick=()=>load(offset+1);
      node.querySelector('#newerWeek').onclick=()=>load(offset-1);
    }catch(e){node.textContent=e.message}
  }
  load(0)
}
