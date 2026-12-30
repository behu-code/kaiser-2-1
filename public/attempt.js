let exam = null,
  opening = false;
function localKey(x) {
  return 'kaiser:' + currentUser.telegram_id + ':' + x.attempt_id;
}
function stash(x) {
  try {
    localStorage.setItem(localKey(x), JSON.stringify({ ms_work: x.ms_work, answers: x.answers, version: x.version }));
  } catch {}
}
function forget(x) {
  try {
    localStorage.removeItem(localKey(x));
  } catch {}
}
function closeExam() {
  const x = exam;
  if (!x) return;
  clearTimeout(x.delay);
  clearInterval(x.clock);
  exam = null;
  if(formulaDialog.open)formulaDialog.close();
  formulaBtn.hidden=true;
  x.pdf?.destroy();
  x.controller.abort();
  $('pdfPages').replaceChildren();
  $('answerRows').replaceChildren();
  $('answerSheet').hidden = true;
}
async function startTest(t) {
  if (opening || exam) return;
  opening = true;
  try {
    const state = await api(`/api/tests/${t.id}/start`, { method: 'POST', body: '{}' });
    const x = (exam = {
      ...state,
      test: t,
      end: Date.now() + state.remaining_ms,
      controller: new AbortController(),
      dirty: false,
    });
    try {
      const local = JSON.parse(localStorage.getItem(localKey(x)));
      if (local && local.version === x.version) {
        x.answers = local.answers;
        if (x.ms_split && local.ms_work) x.ms_work=local.ms_work;
        x.dirty = true;
      } else forget(x);
    } catch {}
    x.writtenPhase = x.ms_split && state.remaining_ms <= 4800000;
    $('examTitle').textContent = t.title;
    formulaBtn.hidden=subjects.key(t.subject)!==subjects.key('Matematika');
    $('answerSheet').hidden = true;
    $('answerSheet').inert = false;
    $('finishExam').disabled = false;
    $('answerSheetOpen').disabled = false;
    $('saveState').textContent = x.resumed ? 'Javoblar tiklandi' : 'Test boshlandi';
    showView('exam');
    buildAnswerSheet(x);
    $('answerSheet').scrollTop = 0;
    x.clock = setInterval(() => tick(x), 500);
    tick(x);
    if (x.dirty) saveDraft(x);
    if (x.has_pdf) renderPdf(x);
    else
      $('pdfPages').innerHTML =
        '<div class="empty">Savollar alohida berilgan. Javoblarni varaqaga kiriting.</div>';
  } catch (e) {
    toast(e.message);
  } finally {
    opening = false;
  }
}
function tick(x) {
  if (x !== exam || x.busy) return;
  const left = Math.max(0, Math.ceil((x.end - Date.now()) / 1000));
  if (x.ms_split && !x.writtenPhase && left <= 4800) {
    x.writtenPhase=true;
    buildAnswerSheet(x);
    $('answerSheet').scrollTop=0;
    toast('Test vaqti tugadi. 41–43-masalalar uchun 80 daqiqa.');
  }
  const first = x.ms_split && !x.writtenPhase;
  $('examTimer').textContent = (x.ms_split ? first?'1–40 · ':'41–43 · ':'') + fmtTime(first?left-4800:left) + ' qoldi';
  if (!left && !x.expired) {
    x.expired = true;
    submitExam(true);
  }
}
function mathPageFrame(canvas, pageNumber, userId) {
  const frame = document.createElement('div');
  frame.style.cssText = 'background:#fff;color:#172331;margin:0 auto 12px;border-radius:4px;overflow:hidden;box-shadow:0 4px 22px #0006;container-type:inline-size';
  const head = document.createElement('div');
  head.style.cssText = 'padding:4% 6% 0;font:14px/1.25 "Times New Roman",serif;font-size:clamp(10px,2.45cqw,20px)';
  const contact = document.createElement('div');
  contact.style.cssText = 'display:flex;justify-content:space-between;flex-wrap:wrap;gap:3px 8px;color:#b82d31';
  const channel = document.createElement('span');
  channel.textContent = 'Telegram kanalimiz: ';
  const handle = document.createElement('span');
  handle.textContent = '@Rustambek_oqiw_orayi';
  handle.style.cssText = 'color:#226693;text-decoration:underline';
  channel.append(handle);
  const phone = document.createElement('span');
  phone.textContent = '+998 94 123 51 51';
  phone.style.cssText = 'color:#587b20;white-space:nowrap';
  contact.append(channel,phone);
  const title = document.createElement('div');
  title.textContent = 'MILLIY SERTIFIKAT MOCK TEST SAVOLLARI';
  title.style.cssText = 'text-align:center;background:#bbdbef;border:1px solid #c84448;box-shadow:inset 0 0 0 2px white,1px 2px 3px #0003;margin:3% 2% 0;padding:0.6% 1%;font-size:1.06em';
  head.append(contact,title);
  canvas.style.cssText = 'box-shadow:none;border-radius:0;margin:0;width:100%;height:auto;display:block';
  const foot = document.createElement('div');
  foot.style.cssText = 'padding:1% 6% 2%;color:#64748b;font:11px sans-serif;font-size:clamp(10px,1.8cqw,14px);display:flex;justify-content:space-between';
  const no = document.createElement('span');
  no.textContent = pageNumber + '-sahifa';
  foot.append('KAISER • ID ' + userId, no);
  frame.append(head,canvas,foot);
  return frame;
}
function markMathPage(canvas) {
  const layer = document.createElement('canvas');
  layer.width = canvas.width;
  layer.height = canvas.height;
  const ctx = layer.getContext('2d');
  const scale = Math.min(canvas.width / 710, canvas.height / 720);
  ctx.save();
  ctx.translate(canvas.width / 2,canvas.height * 0.48);
  ctx.scale(scale,scale);

  ctx.fillStyle = '#c9effb';
  ctx.beginPath();
  ctx.moveTo(-303,-162);ctx.lineTo(0,-302);ctx.lineTo(303,-162);
  ctx.lineTo(105,-71);ctx.lineTo(25,125);ctx.lineTo(-85,25);
  ctx.lineTo(-111,-73);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(-239,-145);ctx.lineTo(-232,-145);
  ctx.lineTo(-232,-4);ctx.lineTo(-217,44);ctx.lineTo(-254,44);
  ctx.lineTo(-239,-4);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#fff';ctx.lineWidth=12;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();ctx.arc(0,-151,41,0,2*Math.PI);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-82,27);
  ctx.bezierCurveTo(-105,-35,-102,-164,-87,-211);
  ctx.bezierCurveTo(-78,-241,-68,-202,-63,-182);
  ctx.bezierCurveTo(-45,-85,12,-68,67,-110);
  ctx.bezierCurveTo(124,-150,203,-217,211,-192);
  ctx.bezierCurveTo(218,-172,152,-144,110,-96);
  ctx.bezierCurveTo(59,-39,34,38,30,117);ctx.stroke();
  ctx.textAlign='center';
  ctx.font='bold 67px "Times New Roman",serif';
  ctx.fillText('RUSTAMBEK',0,211,490);
  ctx.font='54px "Times New Roman",serif';
  ctx.fillText('OQIW ORAYI',0,272,455);
  ctx.restore();
  const target = canvas.getContext('2d');
  target.save();
  target.globalCompositeOperation = 'multiply';
  target.drawImage(layer,0,0);
  target.restore();
  layer.width = layer.height = 0;
}
async function renderPdf(x) {
  const box = $('pdfPages');
  box.textContent = 'PDF yuklanmoqda…';
  try {
    const [pdfjs, response] = await Promise.all([
      import('/pdfjs/pdf.min.mjs'),
      fetch(`/api/tests/${x.test.id}/pdf`, { headers: headers(), signal: x.controller.signal }),
    ]);
    if (!response.ok) throw Error('PDF topilmadi.');
    const data = await response.arrayBuffer();
    if (exam !== x) return;
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
    x.pdf = pdfjs.getDocument({
      data,
      isEvalSupported: false,
      standardFontDataUrl: location.origin + '/standard_fonts/',
      cMapUrl: location.origin + '/cmaps/',
      cMapPacked: true,
    });
    const pdf = await x.pdf.promise;
    if (exam !== x) return;
    box.replaceChildren();
    const isMath = subjects.key(x.test.subject) === subjects.key('Matematika');
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      if (exam !== x) return;
      const scale =
        (box.clientWidth / page.getViewport({ scale: 1 }).width) * Math.min(devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale }),
        canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.setAttribute('aria-label', i + '-sahifa');
      box.appendChild(isMath ? mathPageFrame(canvas, i, currentUser.telegram_id) : canvas);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      if (isMath) {
        markMathPage(canvas);
        page.cleanup();
        if (exam !== x) return;
        continue;
      }
      // Visible account watermark discourages redistribution; not DRM.
      const mark = canvas.getContext('2d');
      mark.save();
      mark.globalAlpha = 0.16;
      mark.fillStyle = '#345078';
      mark.font = Math.max(15, Math.round(canvas.width / 30)) + 'px sans-serif';
      mark.textAlign = 'center';
      const stamp = 'KAISER • ID ' + String(currentUser.telegram_id);
      for (let y = canvas.height * 0.15; y < canvas.height; y += Math.max(100, canvas.height / 5)) {
        mark.save();
        mark.translate(canvas.width / 2, y);
        mark.rotate(-Math.PI / 7);
        mark.fillText(stamp, 0, 0);
        mark.restore();
      }
      mark.restore();
      page.cleanup();
      if (exam !== x) return;
    }
  } catch (e) {
    if (exam === x) {
      box.textContent = 'PDF ochilmadi. ';
      const retry = document.createElement('button');
      retry.className = 'secondary-btn';
      retry.textContent = 'Qayta yuklash';
      retry.onclick = () => renderPdf(x);
      box.appendChild(retry);
    }
  }
}
function countAnswers(x) {
  const count = x.questions.filter(({ n, kind, parts }) => {
    const a = x.answers[n];
    return kind === 'written' ? a?.length === parts && a.every((s) => s.trim()) : Boolean(a);
  }).length;
  const total = x.questions.length;
  $('answerCount').textContent = count + '/' + total;
  $('sheetInfo').textContent = count + ' / ' + total + ' ta savol';
  $('progress').max = total;
  $('progress').value = count;
  return total - count;
}
function changed(x) {
  countAnswers(x);
  x.dirty = true;
  stash(x);
  $('saveState').textContent = 'Saqlanmoqda…';
  clearTimeout(x.delay);
  x.delay = setTimeout(() => saveDraft(x), x.ms_split && (x.end-Date.now()-(x.writtenPhase?0:4800000))<5000 ? 0 : 350);
}
function saveDraft(x) {
  if (x.pending) return x.pending;
  if (!x.dirty || x.busy || x.conflict || x !== exam || Date.now() >= x.end) return Promise.resolve();
  clearTimeout(x.delay);
  x.dirty = false;
  const body = JSON.stringify({ ms_work: x.ms_work, answers: x.answers, version: x.version, attempt_id: x.attempt_id });
  x.pending = api(`/api/tests/${x.test.id}/draft`, {
    method: 'PUT',
    body,
    keepalive: body.length < 24000,
    signal: AbortSignal.timeout(8000),
  })
    .then((r) => {
      x.version = r.version;
      if (x !== exam) return;
      if (x.dirty) stash(x);
      else forget(x);
      if (x === exam) $('saveState').textContent = x.dirty ? 'Saqlanmoqda…' : '✓ Saqlandi';
    })
    .catch((e) => {
      x.dirty = true;
      if (x !== exam) return;
      if (e.status === 409) {
        x.conflict = true;
        if (Date.now() < x.end) {
          $('answerSheet').hidden = true;
          $('answerSheetOpen').disabled = true;
          toast(e.message);
        }
      }
      $('saveState').textContent = x.conflict ? 'Testni qayta oching' : 'Saqlanmadi · qayta urinish';
    })
    .finally(() => {
      x.pending = null;
      if (x.dirty && !x.busy && x === exam && !x.conflict) {
        clearTimeout(x.delay);
        x.delay = setTimeout(() => saveDraft(x), 2000);
      }
    });
  return x.pending;
}
function buildAnswerSheet(x) {
  const box = $('answerRows');
  box.replaceChildren();
  if(x.ms_split) {
    const notice=document.createElement('p');
    notice.textContent=x.writtenPhase?'41–43 · Yozma masalalar · 80 daqiqa. Yechim saqlanadi. Faqat yakuniy javob kalit bilan tekshiriladi.':'1–40 · 100 daqiqa. Vaqt tugagach, javoblar yopiladi va 3 ta yozma masala uchun 80 daqiqa boshlanadi.';
    box.appendChild(notice);
  }
  let last = '';
  for (const { n, kind, parts, letters } of x.questions) {
    if (x.ms_split && (n>40)!==x.writtenPhase) continue;
    if (kind !== last) {
      last = kind;
      const h = document.createElement('div');
      h.className = 'answer-section';
      h.textContent = { single: 'Bitta javob', multi: 'Bir nechta javob', matching:'Moslashtirish (A–F)', written: x.writtenPhase?'Masala · yakuniy javob':'Yozma javob' }[kind];
      box.appendChild(h);
    }
    const row = document.createElement('div');
    row.className = 'answer-row';
    row.innerHTML = '<span>' + Number(n) + '</span>';
    box.appendChild(row);
    if (x.writtenPhase) {
      const work=document.createElement('textarea');
      work.maxLength=5000;
      work.placeholder=n+'-masala yechimini shu yerga yozing';
      work.setAttribute('aria-label',work.placeholder);
      work.style.cssText='width:100%;min-height:135px;padding:12px;border:1px solid #8797b5;border-radius:10px;box-sizing:border-box;font-size:16px;background:white;color:#132541';
      work.value=x.ms_work[n] || '';
      work.oninput=()=>{x.ms_work[n]=work.value;changed(x);};
      box.insertBefore(work,row);
    }
    if (kind === 'written') {
      for (let i = 0; i < parts; i++) {
        const input = document.createElement('input');
        input.maxLength = 128;
        input.placeholder = parts === 1 ? 'Javob' : String.fromCharCode(97 + i) + ')';
        input.setAttribute('aria-label', n + '-savol ' + input.placeholder);
        input.value = x.answers[n]?.[i] || '';
        input.oninput = () => {
          (x.answers[n] ??= Array(parts).fill(''))[i] = input.value;
          changed(x);
        };
        row.appendChild(input);
      }
    } else {
      const paint = () =>
        row.querySelectorAll('button').forEach((b) => {
          const selected = (x.answers[n] || '').includes(b.textContent);
          b.classList.toggle('selected', selected);
          b.setAttribute('aria-pressed', selected);
        });
      for (const letter of (letters||'ABCD')) {
        const b = document.createElement('button');
        b.textContent = letter;
        b.setAttribute('aria-label', n + '-savol ' + letter);
        b.onclick = () => {
          let v = x.answers[n] || '';
          x.answers[n] =
            kind === 'multi'
              ? v.includes(letter)
                ? v.replace(letter, '')
                : [...v, letter].sort().join('')
              : v === letter
                ? ''
                : letter;
          paint();
          changed(x);
        };
        row.appendChild(b);
      }
      paint();
    }
  }
  countAnswers(x);
}
async function home() {
  closeExam();
  showView('dashboard');
  await refreshDashboard();
}
async function exitExam() {
  const x = exam;
  if (!x || x.busy) return;
  if (!x.conflict && !x.expired && !confirm('Testdan chiqasizmi? Vaqt hisoblanishda davom etadi.')) return;
  $('answerSheet').inert = true;
  await saveDraft(x);
  if (x.dirty && !x.conflict) await saveDraft(x);
  if (x !== exam || x.busy) return;
  if (x.dirty && !x.conflict && !confirm('Oxirgi javoblar serverga saqlanmadi. Baribir chiqasizmi?')) {
    $('answerSheet').inert = x.expired;
    return;
  }
  await home();
}
async function submitExam(auto = false) {
  const x = exam;
  if (!x || x.busy) return;
  const missing = countAnswers(x);
  if (
    !auto &&
    !x.expired &&
    !confirm((x.ms_split && !x.writtenPhase ? '41–43-masalalar hali ochilmadi. Hozir yakunlasangiz, ularga javob bera olmaysiz. ' : '') + (missing ? missing + ' ta savolga to‘liq javob berilmagan. ' : '') + 'Testni yakunlaysizmi?')
  )
    return;
  x.busy = true;
  if(formulaDialog.open)formulaDialog.close();
  clearTimeout(x.delay);
  $('answerSheet').hidden = true;
  $('answerSheetOpen').disabled = true;
  $('finishExam').disabled = true;
  await x.pending;
  try {
    const body = JSON.stringify({ attempt_id: x.attempt_id, version: x.version, ms_work: x.ms_work, answers: x.answers });
    const r = await api(`/api/tests/${x.test.id}/submit`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(15000),
    });
    forget(x);
    closeExam();
    showResult({...r,certificateId:x.attempt_id,certificateSubject:x.test.subject,certificateTitle:x.test.title});
  } catch (e) {
    x.busy = false;
    toast(e.message);
    if ([409, 410].includes(e.status)) {
      forget(x);
      await home();
      return;
    }
    $('finishExam').disabled = false;
    $('answerSheetOpen').disabled = !!x.expired;
    $('saveState').textContent = 'Yakunlashni qayta bosing';
    if (!x.expired) saveDraft(x);
  }
}
$('exitExam').onclick = exitExam;
$('finishExam').onclick = $('submitExam').onclick = () => submitExam(false);
$('resultHome').onclick = home;
$('answerSheetOpen').onclick = () => {
  $('answerSheet').hidden = false;
};
$('sheetClose').onclick = () => {
  $('answerSheet').hidden = true;
};
function back() {
  if(window.KaiserSatTools?.isOpen()){window.KaiserSatTools.close();return;}
  if(formulaDialog.open){formulaDialog.close();return;}
  if (!$('satOfficial').hidden) { window.KaiserSatOfficial.exit(); return; }
  if (!$('satExam').hidden) { window.KaiserSat.exit(); return; }
  if (!$('gameplay').hidden) { window.KaiserArcade.openHub(); return; }
  if (ieltsOpen) { closeIelts(); return; }
  if (exam) {
    if (!$('answerSheet').hidden) $('sheetClose').click();
    else exitExam();
  } else if ($('dashboard').hidden) home();
}
if (tg?.isVersionAtLeast?.('6.1')) tg.BackButton?.onClick(back);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !formulaDialog.open) back();
});
window.addEventListener('online', () => {
  if (exam) saveDraft(exam);
  else if (!$('app').hidden) refreshDashboard();
});
document.addEventListener('visibilitychange', () => {
  if (exam) {
    if (document.hidden) saveDraft(exam);
    else tick(exam);
  }
});

const formulaGroups=[["Tenglamalar","ax²+bx+c=0; x₁,₂=(−b±√(b²−4ac))/(2a)","x₁+x₂=−b/a; x₁x₂=c/a","|f|+|g|=|f+g| ⇔ fg≥0"],["Qisqa ko‘paytirish","a²−b²=(a−b)(a+b)","(a±b)²=a²±2ab+b²","(a±b)³=a³±3a²b+3ab²±b³","a³±b³=(a±b)(a²∓ab+b²)","aⁿ−bⁿ=(a−b)Σ aⁿ⁻¹⁻ᵏbᵏ (k=0…n−1)","(a+b)ⁿ=Σ C(n,k)aⁿ⁻ᵏbᵏ (k=0…n)"],["Progressiyalar","aₙ=a₁+(n−1)d","aₙ=(aₙ₋ₖ+aₙ₊ₖ)/2","Sₙ=n(a₁+aₙ)/2","bₙ=b₁qⁿ⁻¹; bₙ²=bₙ₋ₘbₙ₊ₘ","Sₙ=b₁(1−qⁿ)/(1−q), q≠1","S∞=b₁/(1−q), |q|<1"],["Logarifmlar","logₐ1=0; logₐa=1","logₐ(xy)=logₐx+logₐy","logₐ(x/y)=logₐx−logₐy","logₐ(xᵖ)=p logₐx","logₐb=log꜀b/log꜀a=1/logᵦa","lg(10ⁿ)=n; ln(eⁿ)=n"],["Daraja va ildiz","aⁿaᵐ=aⁿ⁺ᵐ; aⁿ/aᵐ=aⁿ⁻ᵐ","(aᵐ)ⁿ=aᵐⁿ; (ab)ⁿ=aⁿbⁿ","(a/b)ⁿ=aⁿ/bⁿ; a⁻ⁿ=1/aⁿ","ⁿ√(aᵏ)=aᵏ⁄ⁿ (a>0)","√(a²)=|a|; ⁿ√(aⁿ)=a (n toq)"],["Urinma va normal","y=f(x₀)+f′(x₀)(x−x₀)","y=f(x₀)−(x−x₀)/f′(x₀), f′(x₀)≠0"],["Hosila","(xⁿ)′=nxⁿ⁻¹; (aˣ)′=aˣ ln a","(eˣ)′=eˣ; (ln x)′=1/x","(logₐx)′=1/(x ln a)","(sin x)′=cos x; (cos x)′=−sin x","(tg x)′=1/cos²x; (ctg x)′=−1/sin²x","(u±v)′=u′±v′; (ku)′=ku′","(uv)′=u′v+uv′; (u/v)′=(u′v−uv′)/v²"],["Integral","∫xⁿ dx=xⁿ⁺¹/(n+1)+C, n≠−1","∫dx/x=ln|x|+C; ∫eˣ dx=eˣ+C","∫aˣ dx=aˣ/ln a+C","∫sin x dx=−cos x+C; ∫cos x dx=sin x+C","∫ₐᵇ f(x)dx=F(b)−F(a)","∫ₐᵇ f=−∫ᵦᵃ f; ∫ₐᵇ f=∫ₐᶜ f+∫꜀ᵇ f","∫₋ₐᵃ f(x)dx=0 (f toq bo‘lsa)"],["O‘rtacha qiymatlar","A=(a₁+…+aₙ)/n","G=ⁿ√(a₁·…·aₙ)"],["Trigonometriya","sin²α+cos²α=1","tg α=sin α/cos α; ctg α=cos α/sin α","1+tg²α=1/cos²α; 1+ctg²α=1/sin²α","sin(α±β)=sinα cosβ±cosα sinβ","cos(α±β)=cosα cosβ∓sinα sinβ","tg(α±β)=(tgα±tgβ)/(1∓tgα tgβ)","ctg(α±β)=(ctgα ctgβ∓1)/(ctgβ±ctgα)","sinα+sinβ=2sin((α+β)/2)cos((α−β)/2)","sinα−sinβ=2cos((α+β)/2)sin((α−β)/2)","cosα+cosβ=2cos((α+β)/2)cos((α−β)/2)","cosα−cosβ=−2sin((α+β)/2)sin((α−β)/2)","α: 0°, 30°, 45°, 60°, 90°","sin: 0, 1/2, √2/2, √3/2, 1","cos: 1, √3/2, √2/2, 1/2, 0"],["Uchburchak","p=(a+b+c)/2; S=√(p(p−a)(p−b)(p−c))","S=ab sinγ/2=ch꜀/2","a/sinα=b/sinβ=c/sinγ=2R","a²=b²+c²−2bc cosα","r=2S/(a+b+c); R=abc/(4S)","To‘g‘ri burchakli: a²+b²=c²; a=c sinα; b=c cosα; a=b tgα"],["To‘rtburchaklar","Parallelogramm: S=ah=ab sinα","Romb: S=d₁d₂/2=a² sinα","Trapetsiya: S=(a+b)h/2"],["Vektorlar","|a|=√(x²+y²+z²)","a·b=|a||b|cosφ","a·b=x₁x₂+y₁y₂ (2D)","λa=(λx;λy;λz)"],["Aylana va doira","L=2πR; S=πR²","S sektor=πR²α/360°","S segment=R²(α−sinα)/2 (α radian)"],["Stereometriya","Prizma: V=SH; piramida: V=SH/3","Kesik piramida: V=h(S₁+√(S₁S₂)+S₂)/3","Silindr: S yon=2πRH; V=πR²H","Konus: S yon=πRl (l — yasovchi); V=πR²H/3","Kesik konus: V=πh(R₁²+R₁R₂+R₂²)/3","Shar: S=4πR²; V=4πR³/3","Shar segmenti: V=πH²(R−H/3); S egri=2πRH"]];
const formulaBtn=document.createElement('button');
formulaBtn.type='button';formulaBtn.className='secondary-btn compact';formulaBtn.textContent='ƒ(x)';formulaBtn.title='Matematika formulalari';formulaBtn.setAttribute('aria-label','Matematika formulalari');formulaBtn.hidden=true;
$('finishExam').before(formulaBtn);
const formulaDialog=document.createElement('dialog');
formulaDialog.style.cssText='width:min(94vw,720px);max-height:85dvh;overflow:auto;background:#101b2e;color:#fff;border:1px solid #65748d;border-radius:18px;padding:16px;box-sizing:border-box;z-index:99999';
formulaDialog.setAttribute('aria-label','Matematika formulalari');
const formulaClose=document.createElement('button');formulaClose.type='button';formulaClose.className='secondary-btn';formulaClose.textContent='✕ Yopish';formulaClose.style.cssText='position:sticky;top:0;float:right;z-index:1';formulaClose.onclick=()=>formulaDialog.close();
formulaDialog.append(formulaClose);
const formulaTitle=document.createElement('h2');formulaTitle.textContent='ƒ(x) Formulalar';formulaDialog.append(formulaTitle);
const formulaNote=document.createElement('p');formulaNote.textContent='Manba: Farrux Odilov formulalar jadvali. Qisqartirilgan va ayrim xatolari tuzatilgan. Taymer davom etadi.';formulaDialog.append(formulaNote);
for(const [title,...items] of formulaGroups){const section=document.createElement('section');const h=document.createElement('h3');h.textContent=title;h.style.color='#ffd477';section.append(h);for(const item of items){const p=document.createElement('p');p.textContent=item;p.style.cssText='padding:8px;background:#19263b;border-radius:8px;overflow-wrap:anywhere;line-height:1.6';section.append(p)}formulaDialog.append(section)}
document.body.append(formulaDialog);
formulaBtn.onclick=()=>{if(exam&&!exam.busy&&!exam.expired&&subjects.key(exam.test.subject)===subjects.key('Matematika')&&!formulaDialog.open)formulaDialog.showModal()};

init();



/* Best-effort protection for exam material only; answer fields remain usable. */
for (const event of ['contextmenu','copy','cut','dragstart','selectstart']) {
  document.addEventListener(event, e => {
    if (e.target instanceof Element && e.target.closest('#pdfPages')) e.preventDefault();
  });
}
const contentProtectionStyle = document.createElement('style');
contentProtectionStyle.textContent = '#pdfPages{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none} @media print{#pdfPages{display:none!important}}';
document.head.appendChild(contentProtectionStyle);
