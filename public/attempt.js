let exam = null,
  opening = false;
function localKey(x) {
  return 'kaiser:' + currentUser.telegram_id + ':' + x.attempt_id;
}
function stash(x) {
  try {
    localStorage.setItem(localKey(x), JSON.stringify({ answers: x.answers, version: x.version }));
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
        x.dirty = true;
      } else forget(x);
    } catch {}
    $('examTitle').textContent = t.title;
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
  $('examTimer').textContent = fmtTime(left) + ' qoldi';
  if (!left && !x.expired) {
    x.expired = true;
    submitExam(true);
  }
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
      box.appendChild(canvas);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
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
  x.delay = setTimeout(() => saveDraft(x), 350);
}
function saveDraft(x) {
  if (x.pending) return x.pending;
  if (!x.dirty || x.busy || x.conflict || x !== exam || Date.now() >= x.end) return Promise.resolve();
  clearTimeout(x.delay);
  x.dirty = false;
  const body = JSON.stringify({ answers: x.answers, version: x.version, attempt_id: x.attempt_id });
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
  let last = '';
  for (const { n, kind, parts, letters } of x.questions) {
    if (kind !== last) {
      last = kind;
      const h = document.createElement('div');
      h.className = 'answer-section';
      h.textContent = { single: 'Bitta javob', multi: 'Bir nechta javob', matching:'Moslashtirish (A–F)', written: 'Yozma javob' }[kind];
      box.appendChild(h);
    }
    const row = document.createElement('div');
    row.className = 'answer-row';
    row.innerHTML = '<span>' + Number(n) + '</span>';
    box.appendChild(row);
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
    !confirm((missing ? missing + ' ta savolga to‘liq javob berilmagan. ' : '') + 'Testni yakunlaysizmi?')
  )
    return;
  x.busy = true;
  clearTimeout(x.delay);
  $('answerSheet').hidden = true;
  $('answerSheetOpen').disabled = true;
  $('finishExam').disabled = true;
  await x.pending;
  try {
    const body = JSON.stringify({ attempt_id: x.attempt_id, version: x.version, answers: x.answers });
    const r = await api(`/api/tests/${x.test.id}/submit`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(15000),
    });
    forget(x);
    closeExam();
    showResult(r);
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
  if (e.key === 'Escape') back();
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
