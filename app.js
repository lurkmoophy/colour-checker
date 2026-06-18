import { parse, notations, gamut } from './color.js';

const $ = (s) => document.querySelector(s);
const input = $('#input');
const resultsEl = $('[data-results]');
const emptyEl = $('[data-empty]');
const countEl = $('[data-count]');
const toastEl = $('[data-toast]');

const STORAGE_KEY = 'colour-checker:input';
const SAMPLE = [
  '#ff5436',
  'oklch(0.72 0.19 145)',
  'rgba(0, 179, 255, 0.85)',
  'color(display-p3 1 0 0.4)',
  'hsl(48 100% 50%)',
  'lab(62% 50 -38)',
  'rebeccapurple',
  '#1a1a1add',
].join('\n');

/* Detect the input notation for the little badge. */
function detectFormat(token) {
  const t = token.trim().toLowerCase();
  if (t[0] === '#') return 'HEX';
  const m = t.match(/^([a-z0-9-]+)\(/);
  if (m) {
    const fn = m[1];
    if (fn === 'rgb' || fn === 'rgba') return 'RGB';
    if (fn === 'hsl' || fn === 'hsla') return 'HSL';
    if (fn === 'color') {
      const sp = t.slice(t.indexOf('(') + 1).trim().split(/[\s,]+/)[0];
      return 'color() ' + sp;
    }
    return fn.toUpperCase();
  }
  return 'NAME';
}

/* Split raw textarea content into individual colour tokens.
   Lines with "(" are treated whole (functional notations carry commas);
   plain lines may hold several comma/space separated swatches. */
function tokenize(raw) {
  const tokens = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.includes('(')) {
      tokens.push(trimmed);
    } else {
      for (const t of trimmed.split(/[,\s]+/)) if (t) tokens.push(t);
    }
  }
  return tokens;
}

function gamutMarkup(g) {
  return `<div class="gamut" title="Gamut coverage">
    <span class="${g.srgb ? 'in' : ''}">sRGB</span>
    <span class="${g.p3 ? 'in' : ''}">P3</span>
    <span class="${g.rec2020 ? 'in' : ''}">Rec2020</span>
  </div>`;
}

function cardFor(token) {
  const col = parse(token);
  const card = document.createElement('article');

  if (!col) {
    card.className = 'card error';
    card.innerHTML = `<div class="err-body">
      <div class="err-token">${escapeHtml(token)}</div>
      <div class="err-note">Couldn't parse this as a colour.</div>
    </div>`;
    return card;
  }

  card.className = 'card';
  const rows = notations(col);
  const g = gamut(col);
  const hexFallback = rows[0].value; // HEX is always renderable

  // The browser actually paints each notation. Where a space can't hold the
  // colour, the sRGB hex stands in so a swatch is never blank.
  const items = rows.map((r) => ({ ...r, bg: renderableBg(r.value, hexFallback) }));

  const aIdx = 0; // HEX (sRGB)
  const bIdx = Math.max(0, items.findIndex((it) => it.space === 'display-p3'));

  const note = g.srgb
    ? `<span class="diverge same">Inside sRGB. Every space renders the same.</span>`
    : `<span class="diverge wide">Outside sRGB. Legacy notations clamp it; wide-gamut spaces keep it. Visible on P3 displays.</span>`;

  const options = (sel) => items.map((it, i) =>
    `<option value="${i}" data-bg="${escapeAttr(it.bg)}"${i === sel ? ' selected' : ''}>${escapeHtml(it.label)}</option>`).join('');

  const half = (idx, side) => `
    <div class="ab-half">
      <span class="ab-fill" style="background:${items[idx].bg}"></span>
      <div class="ab-pick">
        <select class="ab-select" aria-label="${side} swatch colour space">${options(idx)}</select>
      </div>
    </div>`;

  card.innerHTML = `
    <div class="card-bar">
      <span class="swatch-label">${escapeHtml(token)}</span>
      <span class="badge-format">${escapeHtml(detectFormat(token))}</span>
      ${gamutMarkup(g)}
      <p class="card-note">${note}</p>
    </div>
    <div class="compare-ab">
      ${half(aIdx, 'Left')}
      ${half(bIdx, 'Right')}
    </div>
    <div class="space-grid">
      ${items.map((it) => `
        <button class="cell" type="button" data-value="${escapeAttr(it.value)}">
          <span class="cell-sw"><span style="background:${it.bg}"></span></span>
          <span class="cell-text">
            <span class="cell-label">${it.label}</span>
            <span class="cell-value">${escapeHtml(it.value)}</span>
          </span>
          <span class="cell-copy">Copy</span>
        </button>`).join('')}
    </div>`;
  return card;
}

// Use the literal CSS value if the browser can render it, else the hex fallback.
function renderableBg(value, fallback) {
  try {
    return window.CSS && CSS.supports('color', value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function render() {
  const raw = input.value;
  localStorage.setItem(STORAGE_KEY, raw);
  const tokens = tokenize(raw);

  countEl.textContent = tokens.length
    ? `${tokens.length} colour${tokens.length === 1 ? '' : 's'}`
    : '';

  resultsEl.replaceChildren();
  if (!tokens.length) {
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;
  const frag = document.createDocumentFragment();
  for (const t of tokens) frag.appendChild(cardFor(t));
  resultsEl.appendChild(frag);
}

/* ---------- copy ---------- */
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
    setTimeout(() => (toastEl.hidden = true), 200);
  }, 1400);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    return ok;
  }
}

resultsEl.addEventListener('click', async (e) => {
  const cell = e.target.closest('.cell');
  if (!cell) return;
  const val = cell.dataset.value;
  if (await copy(val)) {
    cell.classList.add('copied');
    cell.querySelector('.cell-copy').textContent = 'Copied';
    toast(`Copied ${val}`);
    setTimeout(() => {
      cell.classList.remove('copied');
      cell.querySelector('.cell-copy').textContent = 'Copy';
    }, 1100);
  } else {
    toast('Copy failed');
  }
});

// A/B comparator — swap either swatch to any colour space
resultsEl.addEventListener('change', (e) => {
  const sel = e.target.closest('.ab-select');
  if (!sel) return;
  const fill = sel.closest('.ab-half').querySelector('.ab-fill');
  fill.style.background = sel.selectedOptions[0].dataset.bg;
});

/* ---------- helpers ---------- */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
const escapeAttr = escapeHtml;

/* ---------- wiring ---------- */
let debounce;
input.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(render, 180);
});

$('[data-sample]').addEventListener('click', () => {
  input.value = SAMPLE;
  render();
  input.focus();
});
$('[data-clear]').addEventListener('click', () => {
  input.value = '';
  render();
  input.focus();
});

/* report the display's gamut so it's clear whether wide-gamut differences
   can physically be shown on this screen */
function showDisplayGamut() {
  const el = $('[data-display-gamut]');
  if (!el) return;
  const wide = window.matchMedia && matchMedia('(color-gamut: rec2020)').matches;
  const p3 = window.matchMedia && matchMedia('(color-gamut: p3)').matches;
  const level = wide ? 'Rec2020' : p3 ? 'P3' : 'sRGB';
  el.innerHTML = `display&nbsp;·&nbsp;${level}`;
  el.classList.toggle('wide', !!(wide || p3));
  el.title = (wide || p3)
    ? `Wide-gamut display (${level}) — out-of-sRGB colours will render with visible differences between spaces.`
    : 'sRGB display — wide-gamut colours are mapped back into sRGB, so differences between spaces may not be visible on this screen.';
}
showDisplayGamut();
['(color-gamut: p3)', '(color-gamut: rec2020)'].forEach((q) => {
  const mq = window.matchMedia && matchMedia(q);
  if (mq && mq.addEventListener) mq.addEventListener('change', showDisplayGamut);
});

/* restore previous session, else show a sample so the page is never blank */
const saved = localStorage.getItem(STORAGE_KEY);
input.value = saved != null ? saved : SAMPLE;
render();
