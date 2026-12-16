import { parse } from 'mathjs';

export function parseKey(text) {
  const key = {};
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    const m = line.match(/^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*[:.)]\s*(.+)$/);
    if (!m) return {};
    const from = Number(m[1]),
      to = m[2] ? Number(m[2]) : from,
      val = m[3].trim();
    if (from < 1 || to < from || to > 999 || !val) return {};
    if (from >= 36) {
      if (key[from] || to !== from) return {};
      key[from] = val.split('|').map((x) => x.trim());
    } else {
      const letters = val.replace(/[\s,;]+/g, '').toUpperCase();
      if (!/^[A-D]+$/.test(letters)) return {};
      if (from === to) {
        if (key[from]) return {};
        key[from] = [...letters].sort().join('');
      } else {
        if (to > 35 || letters.length !== to - from + 1) return {};
        for (let n = from; n <= to; n++) {
          if (key[n]) return {};
          key[n] = letters[n - from];
        }
      }
    }
  }
  return validKey(key) ? key : {};
}

export function validKey(key) {
  return (
    key &&
    typeof key === 'object' &&
    !Array.isArray(key) &&
    Object.keys(key).length > 0 &&
    Object.entries(key).every(
      ([n, v]) =>
        /^[1-9]\d{0,2}$/.test(n) &&
        (n >= 36
          ? Array.isArray(v) &&
            v.length > 0 &&
            v.length <= 2 &&
            v.every((x) => typeof x === 'string' && x.trim() && x.length <= 128)
          : typeof v === 'string' &&
            /^[A-D]+$/.test(v) &&
            new Set(v).size === v.length &&
            (n >= 33 || v.length === 1)),
    )
  );
}

// Only question metadata is returned before submission.
export function questions(key) {
  return Object.entries(key).map(([n, v]) => ({
    n: Number(n),
    kind: Array.isArray(v) ? 'written' : n >= 33 ? 'multi' : 'single',
    parts: Array.isArray(v) ? v.length : 1,
  }));
}
export function validAnswers(key, values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) return false;
  return Object.entries(values).every(([n, v]) => {
    if (!Object.hasOwn(key, n)) return false;
    if (Array.isArray(key[n]))
      return (
        Array.isArray(v) &&
        v.length === key[n].length &&
        v.every((x) => typeof x === 'string' && x.length <= 128)
      );
    return (
      typeof v === 'string' &&
      /^[A-D]{0,4}$/.test(v) &&
      new Set(v).size === v.length &&
      (n >= 33 || v.length <= 1)
    );
  });
}

const norm = (s) =>
  String(s ?? '')
    .trim()
    .replace(/−/g, '-')
    .replace(/,/g, '.')
    .replace(/√\s*(\d+(\.\d+)?)/g, 'sqrt($1)')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/\s/g, '');
function value(s) {
  if (!/^[\d.e+*/^()pisqrt-]{1,256}$/.test(s)) return NaN;
  const expr = parse(s);
  expr.traverse((node) => {
    if (
      node.isConstantNode ||
      node.isParenthesisNode ||
      (node.isSymbolNode && ['pi', 'e', 'sqrt'].includes(node.name)) ||
      (node.isOperatorNode && ['+', '-', '*', '/', '^'].includes(node.op)) ||
      (node.isFunctionNode && node.name === 'sqrt' && node.args.length === 1)
    )
      return;
    throw Error('Ifoda noto‘g‘ri');
  });
  const number = expr.evaluate();
  return Number.isFinite(number) ? number : NaN;
}
function same(a, b) {
  if (!norm(a)) return false;
  if (norm(a) === norm(b)) return true;
  try {
    return Math.abs(value(norm(a)) - value(norm(b))) < 1e-6;
  } catch {
    return false;
  }
}
export function grade(key, answers) {
  let score = 0;
  const wrong = [];
  for (const [n, right] of Object.entries(key)) {
    const got = answers?.[n];
    const ok = Array.isArray(right)
      ? right.every((r, i) => same(got?.[i], r))
      : [...String(got || '').toUpperCase()].sort().join('') === [...right].sort().join('');
    const display = (v) =>
      Array.isArray(v) ? v.map((x) => x || '—').join(' | ') : [...String(v || '')].join(', ') || '—';
    if (ok) score++;
    else wrong.push({ n: Number(n), right: display(right), given: display(got) });
  }
  return { score, total: Object.keys(key).length, wrong };
}
