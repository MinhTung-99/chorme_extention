'use strict';

const $ = (id) => document.getElementById(id);

// ============================================================
// DÙNG CHUNG: render Markdown + xem ảnh phóng to (Docs & Android Docs)
// ============================================================
const escapeMd = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Bỏ xuống-dòng thừa ở ĐẦU/CUỐI (giữ nguyên dòng trống ở GIỮA và mọi khoảng trắng khác)
const trimNL = (s) => String(s ?? '').replace(/^\n+/, '').replace(/\n+$/, '');

// Block text do trình soạn rich-text tạo ra bắt đầu bằng marker này → nội dung là HTML.
const HTML_MARK = '<!--rte-->';
const isRteHtml = (v) => typeof v === 'string' && v.startsWith(HTML_MARK);

function sanitizeHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

// Bọc URL trần thành <a> đỏ, bấm được — bỏ qua phần đang nằm trong <a> / <code> / <pre>
function linkify(html) {
  let skip = 0;
  return String(html).replace(
    /(<(?:a|code|pre)\b[^>]*>)|(<\/(?:a|code|pre)>)|(<[^>]+>)|([^<]+)/gi,
    (m, open, close, tag, text) => {
      if (open) { skip++; return m; }
      if (close) { skip = Math.max(0, skip - 1); return m; }
      if (tag) return m;
      if (skip) return text;
      return text.replace(/(https?:\/\/[^\s<>"'()\[\]]+[^\s<>"'()\[\].,;:!?])/g,
        '<a href="$1" class="ext-link">$1</a>');
    });
}

// HTML (từ RTE) → text thuần để copy / tìm kiếm
function htmlToPlain(html) {
  const d = document.createElement('div');
  d.innerHTML = String(html).replace(/<(div|p|br)\b[^>]*>/gi, '\n$&');
  return (d.textContent || '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

function renderMd(src) {
  let s = String(src ?? '');
  if (isRteHtml(s)) return linkify(sanitizeHtml(s.slice(HTML_MARK.length)));   // HTML từ RTE
  // Mỗi dòng trống người dùng gõ được giữ thành 1 dòng trống nhìn thấy được
  // (marked mặc định nuốt dòng trống — thay bằng &nbsp; để nó render ra <br>).
  s = s.replace(/^[ \t]*$/gm, '&nbsp;');
  let html;
  try { html = window.marked ? window.marked.parse(s, { breaks: true, gfm: true }) : escapeMd(s); }
  catch (_) { html = escapeMd(s); }
  return linkify(sanitizeHtml(html));
}
// ---------- Tô màu code (đủ dùng cho Kotlin/Java/JS/TS/Python; JSON tái dùng highlightJson) ----------
const HL_KEYWORDS = {
  kotlin: 'abstract actual annotation as break by catch class companion const constructor continue crossinline data delegate do dynamic else enum expect external false final finally for fun get if import in infix init inline inner interface internal is it lateinit noinline null object open operator out override package private protected public reified return sealed set super suspend tailrec this throw true try typealias val var vararg when where while',
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient true false null try var void volatile while record yield sealed permits',
  javascript: 'async await break case catch class const continue debugger default delete do else export extends false finally for function get if import in instanceof let new null of return set static super switch this throw true try typeof undefined var void while with yield',
  typescript: 'any as async await boolean break case catch class const continue declare default delete do else enum export extends false finally for function get if implements import in infix instanceof interface let namespace never new null number of private protected public readonly return set static string super switch this throw true try type typeof undefined var void while yield',
  python: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case',
};
HL_KEYWORDS.kt = HL_KEYWORDS.kotlin;
HL_KEYWORDS.js = HL_KEYWORDS.javascript;
HL_KEYWORDS.ts = HL_KEYWORDS.typescript;
HL_KEYWORDS.py = HL_KEYWORDS.python;

function highlightCode(src, lang) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (lang === 'json') { try { return highlightJson(src); } catch (_) { return esc(src); } }
  const kwStr = HL_KEYWORDS[lang];
  if (!kwStr) return esc(src);   // xml / bash / plain → chữ thường, chỉ có nền + mono
  const kw = new Set(kwStr.split(/\s+/));
  const py = lang === 'python' || lang === 'py';
  const re = py
    ? /(#[^\n]*)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?j?\b)|(@[A-Za-z_]\w*)|([A-Za-z_]\w*)|(\s+)|([^\s\w])/g
    : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[fFlLdD]?\b)|(@[A-Za-z_]\w*)|([A-Za-z_$][\w$]*)|(\s+)|([^\s\w])/g;
  let out = '', m;
  while ((m = re.exec(src))) {
    const [, com, str, num, ann, ident, ws] = m;
    if (com) out += `<span class="hl-com">${esc(com)}</span>`;
    else if (str) out += `<span class="hl-str">${esc(str)}</span>`;
    else if (num) out += `<span class="hl-num">${esc(num)}</span>`;
    else if (ann) out += `<span class="hl-ann">${esc(ann)}</span>`;
    else if (ident) {
      if (kw.has(ident)) out += `<span class="hl-kw">${esc(ident)}</span>`;
      else if (src[re.lastIndex] === '(') out += `<span class="hl-fn">${esc(ident)}</span>`;
      else if (/^[A-Z]/.test(ident)) out += `<span class="hl-type">${esc(ident)}</span>`;
      else out += esc(ident);
    } else if (ws) out += esc(ws);
    else out += `<span class="hl-punct">${esc(m[0])}</span>`;
  }
  return out;
}

// Lấy text bên trong 1 node ĐÚNG như đang hiển thị: <br> và ranh giới block
// (<div>/<p>/<li>…) thành '\n'. Dùng để bỏ format code (× giữ nguyên text) và
// để tô màu lại code khi gõ / dán.
// Lưu ý: contentEditable của Chrome hay chèn <br> "giữ chỗ" ở CUỐI mỗi <div>
// (vd <div>abc<br></div>) — <br> đó KHÔNG phải xuống dòng thật, phải bỏ qua,
// nếu không mỗi dòng sẽ bị nhân đôi / trồi thêm dòng trống.
function blockText(root) {
  const BLOCK = /^(DIV|P|LI|BLOCKQUOTE|H[1-6]|TR|SECTION|ARTICLE|UL|OL|TABLE|FIGURE|DD|DT|HEADER|FOOTER|MAIN|ASIDE|NAV|FIGCAPTION|PRE)$/;
  let out = '';
  const nl = () => { if (out !== '' && !out.endsWith('\n')) out += '\n'; };
  const walk = (node, inBlock) => {
    const kids = node.childNodes;
    for (let i = 0; i < kids.length; i++) {
      const n = kids[i];
      if (n.nodeType === 3) { out += n.nodeValue; continue; }
      if (n.nodeType !== 1) continue;
      if (n.nodeName === 'BR') {
        // còn nội dung thật phía sau trong cùng container? → xuống dòng thật
        let real = false;
        for (let j = i + 1; j < kids.length; j++) {
          const m = kids[j];
          if (m.nodeType === 1) { real = true; break; }
          if (m.nodeType === 3 && m.nodeValue !== '') { real = true; break; }
        }
        if (real || !inBlock) out += '\n';
        continue;
      }
      if (BLOCK.test(n.nodeName)) {
        nl();
        const before = out.length;
        walk(n, true);
        if (out.length === before) out += '\n';   // block rỗng = 1 dòng trống
        nl();
        continue;
      }
      walk(n, inBlock);                            // inline (span…) — không đụng dòng
    }
  };
  walk(root, false);
  return out.replace(/\r\n?/g, '\n').replace(/\n$/, '');
}

// Đặt con trỏ vào `root` tại vị trí ký tự thứ `offset` (đếm cả '\n').
function setCaretByOffset(root, offset) {
  const sel = document.getSelection();
  if (!sel) return;
  const rng = document.createRange();
  let acc = 0, done = false;
  const walk = (node) => {
    for (const n of node.childNodes) {
      if (done) return;
      if (n.nodeType === 3) {
        const len = n.nodeValue.length;
        if (acc + len >= offset) { rng.setStart(n, Math.max(0, offset - acc)); done = true; return; }
        acc += len;
      } else if (n.nodeType === 1) {
        walk(n);
      }
    }
  };
  walk(root);
  if (!done) { rng.selectNodeContents(root); rng.collapse(false); }
  else rng.collapse(true);
  sel.removeAllRanges();
  sel.addRange(rng);
}

// Đuôi "giữ chỗ" của mỗi khối code/text: luôn 2 dòng trống, biểu diễn bằng <div><br></div>
// (khớp cách contentEditable tự tạo dòng trống → blockText đếm nhất quán).
const CODE_TAIL_N = 2;
const CODE_TAIL_HTML = '<div><br></div>'.repeat(CODE_TAIL_N);

// Gõ / dán chữ vào trong khối code → tô lại màu theo ngôn ngữ, giữ nguyên con trỏ.
function reColorCode(scopeEl) {
  const sel = document.getSelection();
  if (!sel || !sel.rangeCount) return;
  const r = sel.getRangeAt(0);
  let node = r.startContainer;
  if (node && node.nodeType === 3) node = node.parentElement;
  const pre = node && node.closest ? node.closest('pre.rte-code') : null;
  if (!pre || (scopeEl && !scopeEl.contains(pre))) return;
  const codeEl = pre.querySelector('code') || pre;
  const lang = pre.dataset.lang || 'kotlin';
  // "text" chỉ là khối nền + chữ thường → KHÔNG tô lại, để B / I / màu… dùng được
  if (lang === 'text' || lang === 'plain') return;

  // vị trí con trỏ = số ký tự từ đầu codeEl tới con trỏ
  let caret = 0;
  try {
    const pr = document.createRange();
    pr.selectNodeContents(codeEl);
    pr.setEnd(r.startContainer, r.startOffset);
    caret = blockText(pr.cloneContents()).length;
  } catch (_) { return; }

  // nội dung (bỏ đuôi) + đuôi "giữ chỗ" chuẩn → luôn 2 dòng trống ở cuối
  const content = blockText(codeEl).replace(/\n+$/, '');
  const html = highlightCode(content, lang) + CODE_TAIL_HTML;
  if (codeEl.innerHTML === html) return;
  codeEl.innerHTML = html;
  setCaretByOffset(codeEl, Math.min(caret, blockText(codeEl).length));
}

// Lightbox xem ảnh: zoom (lăn chuột / nút +−/ pinch / nhấp đúp), kéo để di chuyển, Esc đóng
const lbState = { z: 1, x: 0, y: 0 };
function lbApply() {
  const lb = $('docs-img-lightbox');
  const im = lb.querySelector('img');
  im.style.transform = `translate(${lbState.x}px, ${lbState.y}px) scale(${lbState.z})`;
  im.style.cursor = lbState.z > 1 ? 'grab' : 'zoom-in';
  const v = lb.querySelector('.lb-zoom-val');
  if (v) v.textContent = Math.round(lbState.z * 100) + '%';
}
function lbZoomTo(z, cx, cy) {
  const lb = $('docs-img-lightbox');
  const nz = Math.min(8, Math.max(1, z));
  if (nz === lbState.z) return;
  // giữ điểm dưới con trỏ đứng yên (tâm ảnh = tâm màn hình + offset)
  const r = lb.getBoundingClientRect();
  const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2);
  const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
  const k = nz / lbState.z;
  lbState.x = px - (px - lbState.x) * k;
  lbState.y = py - (py - lbState.y) * k;
  lbState.z = nz;
  if (nz === 1) { lbState.x = 0; lbState.y = 0; }
  lbApply();
}
function openLightbox(src) {
  const lb = $('docs-img-lightbox');
  lbState.z = 1; lbState.x = 0; lbState.y = 0;
  lb.querySelector('img').src = src;
  lb.classList.remove('hidden');
  lbApply();
}
function closeLightbox() { $('docs-img-lightbox').classList.add('hidden'); }
(function initLightbox() {
  const lb = $('docs-img-lightbox');
  const im = lb.querySelector('img');
  const bar = document.createElement('div');
  bar.className = 'lb-bar';
  bar.innerHTML =
    '<button class="lb-out" title="Thu nhỏ">−</button>' +
    '<span class="lb-zoom-val">100%</span>' +
    '<button class="lb-in" title="Phóng to">+</button>' +
    '<button class="lb-reset" title="Về 100%">⟲</button>' +
    '<button class="lb-close" title="Đóng (Esc)">✕</button>';
  lb.appendChild(bar);
  bar.addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('lb-in')) lbZoomTo(lbState.z * 1.4);
    else if (b.classList.contains('lb-out')) lbZoomTo(lbState.z / 1.4);
    else if (b.classList.contains('lb-reset')) lbZoomTo(1);
    else if (b.classList.contains('lb-close')) closeLightbox();
  });
  lb.addEventListener('wheel', (e) => {
    e.preventDefault();
    // pinch trên trackpad (và Ctrl+lăn) → zoom; vuốt 2 ngón → cuộn/di chuyển ảnh khi đang phóng to
    if (e.ctrlKey || e.metaKey) {
      lbZoomTo(lbState.z * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    } else if (lbState.z > 1) {
      lbState.x -= e.deltaX;
      lbState.y -= e.deltaY;
      lbApply();
    }
  }, { passive: false });
  im.draggable = false;
  im.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    lbState.z > 1 ? lbZoomTo(1) : lbZoomTo(2.5, e.clientX, e.clientY);
  });
  // kéo để di chuyển khi đã phóng to
  let drag = null, moved = false;
  im.addEventListener('mousedown', (e) => {
    if (lbState.z <= 1) return;
    e.preventDefault();
    drag = { sx: e.clientX, sy: e.clientY, ox: lbState.x, oy: lbState.y };
    moved = false;
    im.style.cursor = 'grabbing';
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    lbState.x = drag.ox + dx; lbState.y = drag.oy + dy;
    lbApply();
  });
  window.addEventListener('mouseup', () => { if (drag) { drag = null; lbApply(); } });
  // click ra nền → đóng (bỏ qua nếu vừa kéo); click lên ảnh không đóng
  im.addEventListener('click', (e) => { e.stopPropagation(); });
  lb.addEventListener('click', () => { if (moved) { moved = false; return; } closeLightbox(); });
  // pinch trên trackpad cảm ứng / màn hình touch
  let pinch = null;
  lb.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: lbState.z };
    }
  }, { passive: true });
  lb.addEventListener('touchmove', (e) => {
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      lbZoomTo(pinch.z * d / pinch.d, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    }
  }, { passive: false });
  lb.addEventListener('touchend', () => { pinch = null; });
  document.addEventListener('keydown', (e) => {
    if (lb.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === '+' || e.key === '=') lbZoomTo(lbState.z * 1.4);
    else if (e.key === '-') lbZoomTo(lbState.z / 1.4);
    else if (e.key === '0') lbZoomTo(1);
  });
})();

// Note = danh sách block text/ảnh xen kẽ. Tương thích ngược với note kiểu {text, images}.
function notesToBlocks(n) {
  if (Array.isArray(n.blocks) && n.blocks.length) {
    return n.blocks.map((b) =>
      b.type === 'image' ? { type: 'image', src: b.src } : { type: 'text', value: b.value || '' });
  }
  const out = [];
  if (n.text) out.push({ type: 'text', value: n.text });
  for (const src of (n.images || [])) out.push({ type: 'image', src });
  return out.length ? out : [{ type: 'text', value: '' }];
}
const blocksToText   = (bl) => bl.filter((b) => b.type === 'text')
  .map((b) => (isRteHtml(b.value) ? htmlToPlain(b.value.slice(HTML_MARK.length)) : b.value)).join('\n\n');
const blocksToImages = (bl) => bl.filter((b) => b.type === 'image').map((b) => b.src);
function blocksToHtml(bl) {
  return bl.map((b) =>
    b.type === 'image'
      ? `<img class="adoc-img" src="${b.src}" style="max-width:100%;border-radius:6px;cursor:zoom-in">`
      : `<div class="md-body">${renderMd(b.value)}</div>`
  ).join('');
}

// Thu nhỏ ảnh → data URL WebP (dùng khi chèn ảnh vào ghi chú ở tab Android Docs)
function shrinkImageToDataUrl(file, maxDim = 1600, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) return reject(new Error('không phải ảnh'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = img.naturalWidth, h = img.naturalHeight;
      const s = Math.min(1, maxDim / Math.max(w, h));
      w = Math.round(w * s); h = Math.round(h * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/webp', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('ảnh lỗi')); };
    img.src = url;
  });
}

// ============================================================
// FULLPAGE MODE
// ============================================================
const IS_FULLPAGE = new URLSearchParams(location.search).has('fullpage');
if (IS_FULLPAGE) document.documentElement.classList.add('fullpage');

// ============================================================
// TAB NAVIGATION
// ============================================================
const ALL_TABS = [
  { id: 'json',        label: 'JSON',      icon: '{ }', desc: 'Xử lý và thao tác với dữ liệu JSON' },
  { id: 'en_json',     label: 'EN JSON',   icon: '', desc: 'Sửa từ vựng trong tệp JSON' },
  { id: 'androiddocs', label: 'Android document', icon: '📓', desc: 'Xem & soạn tất cả ghi chú' },
  { id: 'imgconv',     label: 'Webp',      icon: '🖼',  desc: 'Convert ảnh sang WebP, giảm dung lượng' },
];
let activeTabId = 'json';
let tabOrder    = ALL_TABS.map((t) => t.id);   // nạp từ storage lúc init
let tabDragId   = null;

let adocPendingOpen   = null; // { docKey, id }
let adocPendingNew    = false;
let adocDrag          = null; // { key, id }

// Đánh số lại thứ tự (ord) theo vị trí trong mảng — giữ được qua vòng đồng bộ thư mục
const reindexOrd = (arr) => { if (Array.isArray(arr)) arr.forEach((x, i) => { x.ord = i; }); };

async function loadTabOrder() {
  const { tabOrder: saved } = await chrome.storage.local.get('tabOrder');
  const valid   = Array.isArray(saved) ? saved.filter((id) => ALL_TABS.some((t) => t.id === id)) : [];
  const missing = ALL_TABS.map((t) => t.id).filter((id) => !valid.includes(id));
  tabOrder = [...valid, ...missing];
}

function saveTabOrder() {
  chrome.storage.local.set({ tabOrder });
}

function orderedTabs() {
  return [...ALL_TABS].sort((a, b) => tabOrder.indexOf(a.id) - tabOrder.indexOf(b.id));
}

async function showTab(id) {
  activeTabId = id;
  document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden'));
  const el = $('tab-' + id);
  if (el) el.classList.remove('hidden');
  renderTabBar();
  if (id === 'json') activeJsonTab.syncScroll();

  if (id === 'androiddocs') await refreshAndroidDocs();
}

function renderTabBar() {
  const nav = $('tab-nav');
  nav.innerHTML = '';

  orderedTabs().forEach((tab) => {
    const btn = document.createElement('button');
    btn.className = 'tab' + (activeTabId === tab.id ? ' active' : '');
    btn.textContent = tab.label;
    btn.title = tab.desc + ' · kéo để đổi thứ tự';
    btn.draggable = true;
    btn.dataset.id = tab.id;

    btn.addEventListener('click', () => showTab(tab.id));

    btn.addEventListener('dragstart', (e) => {
      tabDragId = tab.id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', tab.id);
      requestAnimationFrame(() => btn.classList.add('dragging'));
    });

    btn.addEventListener('dragend', () => {
      tabDragId = null;
      nav.querySelectorAll('.tab').forEach((b) =>
        b.classList.remove('dragging', 'drag-over-left', 'drag-over-right'));
    });

    btn.addEventListener('dragover', (e) => {
      if (tabDragId === null || tab.id === tabDragId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const r = btn.getBoundingClientRect();
      const before = e.clientX < r.left + r.width / 2;
      nav.querySelectorAll('.tab').forEach((b) =>
        b.classList.remove('drag-over-left', 'drag-over-right'));
      btn.classList.add(before ? 'drag-over-left' : 'drag-over-right');
    });

    btn.addEventListener('dragleave', () =>
      btn.classList.remove('drag-over-left', 'drag-over-right'));

    btn.addEventListener('drop', (e) => {
      e.preventDefault();
      if (tabDragId === null || tab.id === tabDragId) return;
      const r = btn.getBoundingClientRect();
      const before = e.clientX < r.left + r.width / 2;
      const next = tabOrder.filter((id) => id !== tabDragId);
      let idx = next.indexOf(tab.id);
      if (!before) idx += 1;
      next.splice(idx, 0, tabDragId);
      tabOrder = next;
      saveTabOrder();
      renderTabBar();
    });

    nav.appendChild(btn);
  });

  nav.querySelector('.tab.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

// Init
(async () => {
  await loadTabOrder();
  showTab('json');
})();

// ============================================================
// JSON TAB
// ============================================================
const jsonTabs = [];
let activeJsonTab = null;
let nextJsonTabNumber = 1;

function selectJsonTab(tab) {
  if (activeJsonTab && activeJsonTab !== tab) {
    activeJsonTab.button.removeAttribute('aria-current');
    activeJsonTab.panel.hidden = true;
  }
  activeJsonTab = tab;
  tab.button.setAttribute('aria-current', 'true');
  tab.panel.hidden = false;
  tab.syncScroll();
  tab.button.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

function closeJsonTab(tab) {
  if (jsonTabs.length <= 1) return;
  const index = jsonTabs.indexOf(tab);
  jsonTabs.splice(index, 1);
  if (tab === activeJsonTab) {
    selectJsonTab(jsonTabs[index] ?? jsonTabs[index - 1]);
  }
  tab.dispose();
  tab.item.remove();
  tab.panel.remove();
  if (jsonTabs.length === 1) jsonTabs[0].closeButton.disabled = true;
  activeJsonTab.button.focus();
}

function setJsonTabName(tab, name) {
  tab.button.textContent = name;
  tab.button.title = `${name} · Nhấp chuột phải để đổi tên`;
  tab.closeButton.title = `Đóng tab ${name}`;
  tab.closeButton.setAttribute('aria-label', tab.closeButton.title);
}

function editJsonTabName(tab) {
  if (tab.button.hidden) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'json-tab-name-input';
  input.value = tab.button.textContent;
  input.setAttribute('aria-label', 'Tên tab JSON');

  function finish(save, restoreFocus) {
    input.removeEventListener('blur', saveOnBlur);
    const name = input.value.trim();
    if (save && name) setJsonTabName(tab, name);
    input.remove();
    tab.button.hidden = false;
    if (restoreFocus) tab.button.focus();
  }

  const saveOnBlur = () => finish(true, false);
  input.addEventListener('blur', saveOnBlur);
  input.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === 'Escape') {
      event.preventDefault();
      finish(event.key === 'Enter', true);
    }
  });

  tab.button.hidden = true;
  tab.button.before(input);
  input.focus();
  input.select();
}

function addJsonTab() {
  const number = nextJsonTabNumber++;
  const panel = $('json-tab-template').content.firstElementChild.cloneNode(true);
  panel.id = `json-tab-panel-${number}`;
  panel.setAttribute('aria-labelledby', `json-tab-button-${number}`);

  const button = document.createElement('button');
  button.type = 'button';
  button.id = `json-tab-button-${number}`;
  button.className = 'json-tab-name';
  button.setAttribute('aria-controls', panel.id);

  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'json-tab-close';
  closeButton.textContent = '×';

  const item = document.createElement('div');
  item.className = 'json-tab-item';
  item.append(button, closeButton);
  $('json-tabs').append(item);
  $('tab-json').append(panel);

  const tab = { item, button, closeButton, panel, ...setupJsonEditor(panel) };
  setJsonTabName(tab, `JSON ${number}`);
  button.addEventListener('click', () => selectJsonTab(tab));
  closeButton.addEventListener('click', () => closeJsonTab(tab));
  item.addEventListener('contextmenu', (event) => {
    if (event.target.closest('.json-tab-name-input')) return;
    event.preventDefault();
    editJsonTabName(tab);
  });

  if (jsonTabs.length === 1) jsonTabs[0].closeButton.disabled = false;
  closeButton.disabled = jsonTabs.length === 0;
  jsonTabs.push(tab);
  selectJsonTab(tab);
  return tab;
}

function escapeJsonHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightJson(src) {
  const esc = src
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return esc.replace(
    /("(?:\\.|[^"\\])*")([ \t]*:)?|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}\[\],:])/g,
    (m, str, colon, bool, nul, num, punct) => {
      if (str !== undefined) {
        return colon
          ? `<span class="tok-key">${str}</span><span class="tok-punct">${colon}</span>`
          : `<span class="tok-str">${str}</span>`;
      }
      if (bool  !== undefined) return `<span class="tok-bool">${bool}</span>`;
      if (nul   !== undefined) return `<span class="tok-null">${nul}</span>`;
      if (num   !== undefined) return `<span class="tok-num">${num}</span>`;
      if (punct !== undefined) return `<span class="tok-punct">${punct}</span>`;
      return m;
    }
  );
}

// Vị trí lỗi đầu tiên theo message của JSON.parse (0-based line), -1 nếu không rõ
function jsonErrLineFromMsg(text, msg) {
  let m = /line (\d+) column/i.exec(msg || '');
  if (m) return Math.max(0, parseInt(m[1], 10) - 1);
  m = /position (\d+)/i.exec(msg || '');
  if (m) {
    const pos = Math.min(parseInt(m[1], 10), Math.max(0, text.length - 1));
    return text.slice(0, pos + 1).split('\n').length - 1;
  }
  return -1;
}

// Quét khoan dung để bắt HẾT các dòng có lỗi cú pháp JSON (không dừng ở lỗi đầu).
// Trả về mảng số dòng 0-based. Rỗng nếu JSON hợp lệ.
function jsonErrLines(text) {
  if (!text.trim()) return [];
  try { JSON.parse(text); return []; } catch (_) {}

  const N = text.length;
  const nl = [];
  for (let k = 0; k < N; k++) if (text[k] === '\n') nl.push(k);
  const lineOf = (p) => {
    if (p >= N) p = N - 1; if (p < 0) p = 0;
    let lo = 0, hi = nl.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (nl[mid] < p) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const lines = new Set();
  const err = (p) => { if (N && lines.size < 300) lines.add(lineOf(p)); };

  let i = 0, steps = 0;
  const STEP_MAX = N * 4 + 5000;
  const bump = () => { if (++steps > STEP_MAX) throw 'stop'; };

  const skipWs = () => {
    for (;;) {
      bump();
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if (c === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {   // comment: không hợp lệ
        err(i);
        if (text[i + 1] === '/') { while (i < N && text[i] !== '\n') i++; }
        else { i += 2; while (i < N && !(text[i] === '*' && text[i + 1] === '/')) i++; i += (i < N ? 2 : 0); }
        continue;
      }
      break;
    }
  };
  const readString = () => {
    const q = text[i], start = i;
    if (q === "'") err(start);                    // JSON không cho nháy đơn
    i++;
    while (i < N) {
      bump();
      const c = text[i];
      if (c === '\\') { i += 2; continue; }
      if (c === q) { i++; return; }
      if (c === '\n') { err(start); return; }     // chuỗi chưa đóng
      i++;
    }
    err(start);
  };
  const isValStart = (c) => c && '-+0123456789tfn"\'{['.includes(c);
  const parseValue = () => {
    bump();
    skipWs();
    if (i >= N) { err(N - 1); return; }
    const c = text[i];
    if (c === '{') { parseObject(); return; }
    if (c === '[') { parseArray(); return; }
    if (c === '"' || c === "'") { readString(); return; }
    const num = /^[-+]?(?:\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i, i + 40));
    if (num && num[0] && /[-+0-9]/.test(c)) { i += num[0].length; return; }
    const lit = /^(?:true|false|null)\b/.exec(text.slice(i, i + 8));
    if (lit) { i += lit[0].length; return; }
    const bad = /^(?:True|False|None|NaN|Infinity|undefined)\b/.exec(text.slice(i, i + 12));
    if (bad) { err(i); i += bad[0].length; return; }
    err(i);
    while (i < N && !',}]{['.includes(text[i]) && text[i] !== '\n') { i++; bump(); }
  };
  const parseObject = () => {
    i++; skipWs();
    if (text[i] === '}') { i++; return; }
    for (;;) {
      bump();
      const before = i;
      skipWs();
      if (text[i] === '"' || text[i] === "'") readString();
      else if (/[A-Za-z_$]/.test(text[i] || '')) { err(i); while (i < N && /[\w$-]/.test(text[i])) i++; }
      else err(i);
      skipWs();
      if (text[i] === ':') i++; else err(i);
      parseValue();
      skipWs();
      if (text[i] === ',') {
        i++; skipWs();
        if (text[i] === '}') { err(i - 1); i++; return; }   // phẩy thừa
        if (i === before) i++;
        continue;
      }
      if (text[i] === '}') { i++; return; }
      if (i >= N) { err(N - 1); return; }
      err(i);                                                // thiếu phẩy / rác
      if (text[i] === '"' || text[i] === "'" || /[\w$-]/.test(text[i])) { if (i === before) i++; continue; }
      while (i < N && !',}]'.includes(text[i])) { i++; bump(); }
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '}') { i++; return; }
      return;
    }
  };
  const parseArray = () => {
    i++; skipWs();
    if (text[i] === ']') { i++; return; }
    for (;;) {
      bump();
      const before = i;
      parseValue();
      skipWs();
      if (text[i] === ',') {
        i++; skipWs();
        if (text[i] === ']') { err(i - 1); i++; return; }
        if (i === before) i++;
        continue;
      }
      if (text[i] === ']') { i++; return; }
      if (i >= N) { err(N - 1); return; }
      err(i);
      if (isValStart(text[i]) || /[A-Za-z_$]/.test(text[i] || '')) { if (i === before) i++; continue; }
      while (i < N && !',]'.includes(text[i])) { i++; bump(); }
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ']') { i++; return; }
      return;
    }
  };

  try {
    skipWs();
    if (i < N) { parseValue(); skipWs(); if (i < N) err(i); }   // rác sau JSON
  } catch (_) { /* STEP_MAX → dừng, dùng những gì đã bắt được */ }

  if (!lines.size) {
    const ln = jsonErrLineFromMsg(text, (() => { try { JSON.parse(text); } catch (e) { return e.message; } })());
    if (ln >= 0) lines.add(ln);
    else { const f = text.split('\n').findIndex((l) => l.trim()); lines.add(f < 0 ? 0 : f); }
  }
  return [...lines].sort((a, b) => a - b);
}

function buildJsonFindMarks(text, query, curIdx) {
  if (!query) return escapeJsonHtml(text) + '\n';
  const lc = text.toLowerCase();
  const q  = query.toLowerCase();
  let out = '', i = 0, n = 0, pos = lc.indexOf(q);
  while (pos !== -1) {
    out += escapeJsonHtml(text.slice(i, pos));
    const cls = n === curIdx ? 'find-mark find-current' : 'find-mark';
    out += `<mark class="${cls}">${escapeJsonHtml(text.slice(pos, pos + query.length))}</mark>`;
    i = pos + query.length;
    n++;
    pos = lc.indexOf(q, i);
  }
  out += escapeJsonHtml(text.slice(i)) + '\n';
  return out;
}

function setupJsonEditor(panel) {
  const part = (name) => panel.querySelector(`[data-json="${name}"]`);
  const jsonInput = part('input');
  const jsonHighlight = part('highlight');
  const jsonFindMarks = part('find-marks');
  const jsonErrMarks = part('err-marks');
  const findBar = part('find');
  const findInput = part('find-input');
  const replaceInput = part('replace-input');
  const findCount = part('find-count');
  const status = part('status');
  let jsonFindMatches = []; // [{start, end}]
  let jsonFindIdx = 0;
  let jsonHeavyT;
  let statusTimer;

  function setJsonStatus(msg, isError = false) {
    clearTimeout(statusTimer);
    status.textContent = msg;
    status.classList.toggle('error', isError);
    if (msg) statusTimer = setTimeout(() => (status.textContent = ''), 3000);
  }

  // Các lớp phủ dịch theo vị trí cuộn của textarea.
  function syncJsonScroll() {
    if (!jsonInput.clientHeight) return;
    const t = `translate(${-jsonInput.scrollLeft}px, ${-jsonInput.scrollTop}px)`;
    jsonHighlight.style.transform = jsonFindMarks.style.transform = jsonErrMarks.style.transform = t;
  }

  function renderJsonErrMarks() {
    const bad = new Set(jsonErrLines(jsonInput.value));
    if (!bad.size) { jsonErrMarks.innerHTML = ''; return; }
    const html = jsonInput.value.split('\n').map((ln, i) =>
      bad.has(i)
        ? `<span class="json-err-mark">${escapeJsonHtml(ln) || ' '}</span>`
        : escapeJsonHtml(ln)
    ).join('\n');
    jsonErrMarks.innerHTML = html + '\n';
  }

  // Phần nặng (quét lỗi + tìm kiếm) chạy trễ khi gõ, tránh giật khi JSON nhiều item
  function renderJsonHeavy() {
    if (!findBar.classList.contains('hidden')) runJsonFind({ keepIdx: true, revealMatch: false });
    else jsonFindMarks.innerHTML = '';
    renderJsonErrMarks();
    syncJsonScroll();
  }
  function renderJsonHighlight(deferHeavy = false) {
    jsonHighlight.innerHTML = highlightJson(jsonInput.value) + '\n';
    clearTimeout(jsonHeavyT);
    if (deferHeavy === true && jsonInput.value.length > 20000) jsonHeavyT = setTimeout(renderJsonHeavy, 250);
    else renderJsonHeavy();
    syncJsonScroll();
  }

  jsonInput.addEventListener('input', () => renderJsonHighlight(true));
  jsonInput.addEventListener('scroll', syncJsonScroll);

  function runJsonFind({ keepIdx = false, revealMatch = true } = {}) {
    const query = findInput.value;
    const text  = jsonInput.value;

    // Đếm số match
    jsonFindMatches = [];
    if (query) {
      const lc = text.toLowerCase(), q = query.toLowerCase();
      let pos = lc.indexOf(q);
      while (pos !== -1) {
        jsonFindMatches.push({ start: pos, end: pos + query.length });
        pos = lc.indexOf(q, pos + query.length);
      }
    }

    if (!jsonFindMatches.length) jsonFindIdx = 0;
    else if (!keepIdx)           jsonFindIdx = 0;
    else                         jsonFindIdx = Math.min(jsonFindIdx, jsonFindMatches.length - 1);

    jsonFindMarks.innerHTML = buildJsonFindMarks(text, query, jsonFindMatches.length ? jsonFindIdx : -1);
    syncJsonScroll();

    findCount.textContent = jsonFindMatches.length ? `${jsonFindIdx + 1}/${jsonFindMatches.length}` : '0/0';
    findCount.classList.toggle('none', !!query && !jsonFindMatches.length);

    if (revealMatch && jsonFindMatches.length) scrollJsonMatchIntoView();
  }

  function scrollJsonMatchIntoView() {
    const el = jsonFindMarks.querySelector('.find-current');
    if (!el || !jsonInput.clientHeight) return;
    const padTop = el.offsetTop, padBottom = padTop + el.offsetHeight;
    const viewTop = jsonInput.scrollTop, viewH = jsonInput.clientHeight;
    if (padTop < viewTop + 16) jsonInput.scrollTop = Math.max(0, padTop - 16);
    else if (padBottom > viewTop + viewH - 16) jsonInput.scrollTop = padBottom - viewH + 16;

    const left = el.offsetLeft, right = left + el.offsetWidth;
    const viewLeft = jsonInput.scrollLeft, viewW = jsonInput.clientWidth;
    if (left < viewLeft + 24) jsonInput.scrollLeft = Math.max(0, left - 24);
    else if (right > viewLeft + viewW - 24) jsonInput.scrollLeft = right - viewW + 24;

    syncJsonScroll();
  }

  function stepJsonFind(dir) {
    if (!jsonFindMatches.length) return;
    jsonFindIdx = (jsonFindIdx + dir + jsonFindMatches.length) % jsonFindMatches.length;
    jsonFindMarks.innerHTML = buildJsonFindMarks(jsonInput.value, findInput.value, jsonFindIdx);
    findCount.textContent = `${jsonFindIdx + 1}/${jsonFindMatches.length}`;
    syncJsonScroll();
    scrollJsonMatchIntoView();
  }

  // Thay toàn bộ nội dung. execCommand('insertText') (để Cmd+Z được) chỉ dùng cho nội dung nhỏ và
  // luôn kiểm tra lại kết quả; không đúng thì gán thẳng .value — không phụ thuộc vào execCommand.
  function jsonSetText(text) {
    const st = jsonInput.scrollTop, sl = jsonInput.scrollLeft;
    jsonInput.focus();
    if (text.length <= 150000) {
      jsonInput.setSelectionRange(0, jsonInput.value.length);
      try { document.execCommand('insertText', false, text); } catch (_) {}
    }
    if (jsonInput.value !== text) jsonInput.value = text;
    renderJsonHighlight();            // dựng lại ngay (không trì hoãn)
    jsonInput.scrollTop = st; jsonInput.scrollLeft = sl;
    syncJsonScroll();
  }

  function replaceJsonAll() {
    const q = findInput.value;
    if (!q) { findInput.focus(); return; }
    const rep = replaceInput.value;
    const text = jsonInput.value;
    const lc = text.toLowerCase(), ql = q.toLowerCase();
    let out = '', i = 0, n = 0, pos = lc.indexOf(ql);
    while (pos !== -1) {
      out += text.slice(i, pos) + rep;
      i = pos + q.length; n++;
      pos = lc.indexOf(ql, i);
    }
    if (!n) { setJsonStatus('Không có kết quả để thay', true); return; }
    out += text.slice(i);
    jsonSetText(out);
    runJsonFind();
    setJsonStatus(`Đã thay ${n} kết quả`);
  }

  function replaceJsonOne() {
    if (!jsonFindMatches.length) { runJsonFind(); return; }
    const m = jsonFindMatches[jsonFindIdx];
    const rep = replaceInput.value;
    const keep = jsonFindIdx;
    jsonInput.focus();
    jsonInput.setSelectionRange(m.start, m.end);
    let ok = false;
    try { ok = document.execCommand('insertText', false, rep); } catch (_) {}
    if (!ok) {
      jsonInput.value = jsonInput.value.slice(0, m.start) + rep + jsonInput.value.slice(m.end);
      renderJsonHighlight();
    }
    jsonFindIdx = keep;
    runJsonFind({ keepIdx: true });
    replaceInput.focus();
  }

  function openJsonFind(focusReplace = false) {
    findBar.classList.remove('hidden');
    const sel = jsonInput.value.substring(jsonInput.selectionStart, jsonInput.selectionEnd);
    if (sel && !sel.includes('\n')) findInput.value = sel;
    runJsonFind();
    if (focusReplace) { replaceInput.focus(); replaceInput.select(); }
    else { findInput.focus(); findInput.select(); }
  }

  function closeJsonFind() {
    findBar.classList.add('hidden');
    jsonFindMarks.innerHTML = '';
    jsonFindMatches = [];
    jsonInput.focus();
  }

  findInput.addEventListener('input', () => runJsonFind());
  findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter')       { e.preventDefault(); stepJsonFind(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeJsonFind(); }
  });
  replaceInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); (e.metaKey || e.ctrlKey) ? replaceJsonAll() : replaceJsonOne(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeJsonFind(); }
  });
  part('replace-one').addEventListener('click', replaceJsonOne);
  part('replace-all').addEventListener('click', replaceJsonAll);
  part('find-next').addEventListener('click',  () => stepJsonFind(1));
  part('find-prev').addEventListener('click',  () => stepJsonFind(-1));
  part('find-close').addEventListener('click', closeJsonFind);

  // Ctrl/Cmd+F chỉ chặn khi đang ở tab JSON
  function handleShortcut(e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      openJsonFind();
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 'h' || e.key === 'H')) {
      e.preventDefault();
      openJsonFind(true);   // bôi đen rồi Cmd/Ctrl+H → điền sẵn ô tìm, nhảy tới ô "Thay bằng"
    } else if (e.key === 'Escape' && !findBar.classList.contains('hidden')) {
      closeJsonFind();
    }
  }

  function parseJson() {
    const raw = jsonInput.value.trim();
    if (!raw) { setJsonStatus('Chưa có nội dung', true); return null; }
    try {
      return JSON.parse(raw);
    } catch (e) {
      setJsonStatus('JSON không hợp lệ: ' + e.message, true);
      return null;
    }
  }

  part('format').addEventListener('click', () => {
    const parsed = parseJson();
    if (parsed === null) return;
    jsonInput.value = JSON.stringify(parsed, null, 2);
    jsonInput.setSelectionRange(0, 0);
    jsonInput.scrollTop = jsonInput.scrollLeft = 0;
    renderJsonHighlight();
    setJsonStatus('Đã format!');
  });

  part('shrink').addEventListener('click', () => {
    const parsed = parseJson();
    if (parsed === null) return;
    jsonInput.value = JSON.stringify(parsed);
    jsonInput.setSelectionRange(0, 0);
    jsonInput.scrollTop = jsonInput.scrollLeft = 0;
    renderJsonHighlight();
    setJsonStatus('Đã shrink!');
  });

  part('copy').addEventListener('click', () => {
    const val = jsonInput.value;
    if (!val) return setJsonStatus('Không có gì để copy', true);
    navigator.clipboard.writeText(val);
    setJsonStatus('Đã copy!');
  });

  part('download').addEventListener('click', () => {
    const val = jsonInput.value;
    if (!val) return setJsonStatus('Không có gì để download', true);
    const blob = new Blob([val], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `data-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setJsonStatus('Đã download!');
  });

  part('clear').addEventListener('click', () => {
    jsonInput.value = '';
    renderJsonHighlight();
    setJsonStatus('');
  });

  return {
    focus: () => jsonInput.focus(),
    handleShortcut,
    syncScroll: syncJsonScroll,
    dispose() {
      clearTimeout(jsonHeavyT);
      clearTimeout(statusTimer);
    },
  };
}

addJsonTab();
$('json-tab-add').addEventListener('click', () => addJsonTab().focus());

document.addEventListener('keydown', (e) => {
  if (activeTabId === 'json') activeJsonTab.handleShortcut(e);
});

// ============================================================
// IMAGE CONVERT TAB
// ============================================================
let convItems = []; // { file, origSize, webpBlob, webpUrl, name }

function fmtBytes(b) {
  if (b >= 1_000_000) return (b / 1_000_000).toFixed(2) + ' MB';
  if (b >= 1_000)     return (b / 1_000).toFixed(1) + ' KB';
  return b + ' B';
}

function getConvQuality() {
  return parseInt($('conv-quality').value) / 100;
}

async function convertFile(file, quality) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(objUrl);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('Không thể convert'));
        resolve(blob);
      }, 'image/webp', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(objUrl); reject(new Error('Không đọc được ảnh')); };
    img.src = objUrl;
  });
}

function stemName(filename) {
  return filename.replace(/\.[^.]+$/, '');
}

async function processFiles(files) {
  if (!files.length) return;
  const quality = getConvQuality();

  for (const file of files) {
    // Revoke URL cũ nếu file này đã có
    const existing = convItems.find((c) => c.name === file.name && c.origSize === file.size);
    if (existing?.webpUrl) URL.revokeObjectURL(existing.webpUrl);

    const placeholder = {
      file, origSize: file.size,
      name: file.name, webpBlob: null, webpUrl: null, error: null, loading: true,
    };
    convItems.push(placeholder);
    renderConvList();

    try {
      const blob = await convertFile(file, quality);
      const url  = URL.createObjectURL(blob);
      Object.assign(placeholder, { webpBlob: blob, webpUrl: url, loading: false });
    } catch (e) {
      Object.assign(placeholder, { error: e.message, loading: false });
    }
    renderConvList();
  }

  $('conv-dl-all').classList.toggle('hidden', convItems.length < 2);
  $('conv-clear').classList.remove('hidden');
}

function renderConvList() {
  const list = $('conv-list');
  list.innerHTML = '';

  convItems.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = 'conv-item';

    if (item.loading) {
      row.innerHTML = `
        <div class="conv-thumb conv-thumb-loading"></div>
        <div class="conv-info">
          <div class="conv-name">${item.name}</div>
          <div class="conv-size-row hint-text">⏳ Đang convert…</div>
        </div>`;
      list.appendChild(row);
      return;
    }

    if (item.error) {
      row.innerHTML = `
        <div class="conv-thumb conv-thumb-error">✕</div>
        <div class="conv-info">
          <div class="conv-name">${item.name}</div>
          <div class="conv-size-row" style="color:#f87171">${item.error}</div>
        </div>`;
      list.appendChild(row);
      return;
    }

    const ratio   = ((1 - item.webpBlob.size / item.origSize) * 100).toFixed(1);
    const smaller = item.webpBlob.size < item.origSize;
    const badge   = smaller
      ? `<span class="conv-badge conv-badge-good">−${ratio}%</span>`
      : `<span class="conv-badge conv-badge-warn">+${Math.abs(ratio)}%</span>`;

    row.innerHTML = `
      <img src="${item.webpUrl}" class="conv-thumb" loading="lazy" alt="${item.name}" />
      <div class="conv-info">
        <div class="conv-name" title="${item.name}">${item.name}</div>
        <div class="conv-size-row">
          <span class="hint-text">${fmtBytes(item.origSize)} → ${fmtBytes(item.webpBlob.size)}</span>
          ${badge}
        </div>
        <div class="btn-row" style="margin-top:4px">
          <button class="btn btn-sm btn-primary conv-dl">⬇ WebP</button>
          <button class="btn btn-sm conv-rm" data-i="${i}">✕</button>
        </div>
      </div>`;

    row.querySelector('.conv-dl').addEventListener('click', () => {
      const a = document.createElement('a');
      a.href     = item.webpUrl;
      a.download = stemName(item.name) + '.webp';
      a.click();
    });
    row.querySelector('.conv-rm').addEventListener('click', () => {
      URL.revokeObjectURL(item.webpUrl);
      convItems.splice(i, 1);
      $('conv-dl-all').classList.toggle('hidden', convItems.length < 2);
      $('conv-clear').classList.toggle('hidden', convItems.length === 0);
      renderConvList();
    });

    list.appendChild(row);
  });
}

// Dropzone
const dropzone = $('conv-dropzone');

dropzone.addEventListener('click', () => $('conv-file-input').click());

dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
  processFiles(files);
});

$('conv-file-input').addEventListener('change', (e) => {
  processFiles([...e.target.files]);
  e.target.value = ''; // reset để chọn lại cùng file
});

// Quality slider
$('conv-quality').addEventListener('input', () => {
  $('conv-quality-val').textContent = $('conv-quality').value + '%';
});

// Download all
$('conv-dl-all').addEventListener('click', () => {
  convItems.filter((c) => c.webpUrl).forEach((c) => {
    const a = document.createElement('a');
    a.href     = c.webpUrl;
    a.download = stemName(c.name) + '.webp';
    a.click();
  });
});

// Clear all
$('conv-clear').addEventListener('click', () => {
  convItems.forEach((c) => { if (c.webpUrl) URL.revokeObjectURL(c.webpUrl); });
  convItems = [];
  $('conv-list').innerHTML = '';
  $('conv-dl-all').classList.add('hidden');
  $('conv-clear').classList.add('hidden');
});

// ============================================================
// ANDROID DOCS — lưu và đồng bộ ghi chú
// ============================================================
// ---------- Xuất android_docs.md (ghi đè, để trong thư mục Downloads) ----------
const pad2 = (x) => String(x).padStart(2, '0');
const fmtTs = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};

function notesToMarkdown(all) {
  let md = `# Android Docs — Ghi chú\n\n_Cập nhật: ${fmtTs(Date.now())}_\n`;
  const keys = Object.keys(all).filter((k) => Array.isArray(all[k]) && all[k].length);
  if (!keys.length) return md + `\n_Chưa có ghi chú nào._\n`;
  for (const k of keys) {
    md += `\n## ${k.split('::')[0]}\n`;
    const notes = [...all[k]].sort((a, b) => (a.page - b.page) || (a.yr - b.yr));
    for (const n of notes) {
      md += `\n### Trang ${n.page}\n`;
      if (n.quote) md += `\n> ${String(n.quote).replace(/\n/g, '\n> ')}\n`;
      if (n.text) md += `\n${n.text}\n`;
      for (const src of (n.images || [])) md += `\n<img src="${src}" width="440">\n`;
      md += `\n<sub>${fmtTs(n.ts)}</sub>\n`;
    }
    md += `\n---\n`;
  }
  return md;
}

// Markdown cho MỘT note — metadata để khôi phục + body là các block xen kẽ
function oneNoteMarkdown(n, key) {
  const docName = key.split('::')[0];
  const t = new Date(n.ts || Date.now());
  const meta = {
    v: 2, id: String(n.id), docKey: key, doc: docName,
    page: n.page, ts: n.ts || Date.now(),
    quote: n.quote || '', xr: n.xr ?? 0.9, yr: n.yr ?? 0.05,
  };
  if (n.title) meta.title = n.title;
  if (typeof n.ord === 'number') meta.ord = n.ord;   // thứ tự kéo-thả
  let md = `<!--android-docs\n${JSON.stringify(meta)}\n-->\n\n`;
  md += `# ${((n.title || n.quote) ? String(n.title || n.quote) : '(không có trích dẫn)').replace(/\s*\n\s*/g, ' ')}\n\n`;
  md += `> ${docName} · trang ${n.page} · ${t.toLocaleString('vi-VN')}\n\n`;
  md += `<!--body-->\n\n`;
  for (const b of notesToBlocks(n)) {
    if (b.type === 'image') md += `<img src="${b.src}" width="480">\n\n`;
    else if (b.value && b.value.trim()) md += `${trimNL(b.value)}\n\n`;
  }
  return md;
}

// Dựng lại note (kèm blocks) từ nội dung 1 file .md
function parseNoteMd(text) {
  const m = text.match(/<!--android-docs\s*([\s\S]*?)-->/);
  if (!m) return null;
  let meta;
  try { meta = JSON.parse(m[1].trim()); } catch (_) { return null; }
  if (!meta?.id || typeof meta.docKey !== 'string' || !meta.docKey) return null;

  let body = text.slice(m.index + m[0].length);
  const bi = body.indexOf('<!--body-->');
  if (bi >= 0) {
    body = body.slice(bi + '<!--body-->'.length);
  } else {
    // định dạng cũ (v1): bỏ heading + blockquote + marker ảnh
    body = body.replace(/^\s*#[^\n]*\n/, '').replace(/^\s*>[^\n]*\n/, '');
    body = body.replace(/\n?<!--images-->\n?/, '\n');
  }

  // Tách body thành blocks: dòng <img data:> là block ảnh, phần còn lại gộp thành block text
  const blocks = [];
  let buf = [];
  const flush = () => { const v = trimNL(buf.join('\n')); if (v.trim()) blocks.push({ type: 'text', value: v }); buf = []; };
  for (const line of body.split('\n')) {
    const im = line.match(/^\s*<img\s+src="(data:[^"]+)"[^>]*>\s*$/);
    if (im) { flush(); blocks.push({ type: 'image', src: im[1] }); }
    else buf.push(line);
  }
  flush();

  const out = {
    id: String(meta.id), docKey: meta.docKey,
    page: meta.page || 1, quote: meta.quote || '',
    title: meta.title || '',
    blocks,
    text: blocksToText(blocks),
    images: blocksToImages(blocks),
    ts: meta.ts || 0,
    xr: typeof meta.xr === 'number' ? meta.xr : 0.9,
    yr: typeof meta.yr === 'number' ? meta.yr : 0.05,
  };
  if (typeof meta.ord === 'number') out.ord = meta.ord;
  return out;
}

// Ghi vào thư mục: android_docs.json (khôi phục) + mỗi note 1 file note-<id>.md
// Tên file .md theo đoạn text đã bôi đen (quote)
function noteSlug(n) {
  let s = String(n.title || n.quote || '')
    .replace(/[\/\\:*?"<>| -]/g, ' ')   // ky tu cam -> space, GIU chu & khoang trang
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '')
    .slice(0, 80)
    .replace(/[.\s]+$/, '')
    .trim();
  return s || ('note-' + n.id);
}

const androidNotesFile = 'android_docs.json';
let bundledAndroidNotesRequest;

// Giữ nguyên kho IndexedDB để mở lại thư mục đã cấp quyền ở các phiên bản cũ.
function androidDocsFolderEntry(mode, access) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('docs-fs', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('kv', mode);
      const request = access(tx.objectStore('kv'));
      db.close();
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    };
  });
}

function getAndroidDocsFolder() {
  return androidDocsFolderEntry('readonly', (store) => store.get('androidDocsDir'));
}

function fetchBundledAndroidNotes() {
  return bundledAndroidNotesRequest ??= (async () => {
    const response = await fetch(chrome.runtime.getURL('android_docs/' + androidNotesFile));
    if (!response.ok) throw new Error(`Đọc dữ liệu đóng gói thất bại (${response.status})`);
    return response.json();
  })().catch(() => {
    bundledAndroidNotesRequest = null;
    return null;
  });
}

// Ghi chú cũ đã từng được chuyển giữa các nhóm, nên nhận diện theo id.
function mergeAndroidNotes(sources, tombstones) {
  const byId = new Map();
  for (const { notes, preferOnTie } of sources) {
    for (const [key, entries] of Object.entries(notes ?? {})) {
      if (!Array.isArray(entries)) continue;
      for (const note of entries) {
        if (note?.id == null) continue;
        const id = String(note.id);
        const time = note.ts || 0;
        if (Object.hasOwn(tombstones, id) && tombstones[id] >= time) continue;
        const old = byId.get(id);
        const oldTime = old?.note.ts || 0;
        if (!old || time > oldTime || (preferOnTie && time === oldTime)) {
          byId.set(id, { key, note: note.id === id ? note : { ...note, id } });
        }
      }
    }
  }
  const groups = new Map();
  for (const { key, note } of byId.values()) {
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(note);
  }
  return Object.fromEntries(groups);
}

async function readAndroidDocsFolder(folder) {
  const files = new Map();
  const groups = new Map();
  for await (const [name, handle] of folder.entries()) {
    const lowerName = name.toLowerCase();
    const file = { name, note: null };
    files.set(lowerName, file);
    if (handle.kind !== 'file' || !lowerName.endsWith('.md')) continue;
    const text = await (await handle.getFile()).text();
    const note = parseNoteMd(text);
    if (!note) continue;
    file.note = note;
    file.text = text;
    if (!groups.has(note.docKey)) groups.set(note.docKey, []);
    groups.get(note.docKey).push(note);
  }

  const markdown = Object.fromEntries(groups);
  if (!files.has(androidNotesFile)) return { notes: markdown, files };

  try {
    const handle = await folder.getFileHandle(files.get(androidNotesFile).name);
    const backup = JSON.parse(await (await handle.getFile()).text());
    if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
      throw new Error('Bản sao JSON không hợp lệ.');
    }
    // Giữ cấu trúc block trong JSON khi Markdown chỉ là bản xuất giống hệt.
    for (const [key, entries] of Object.entries(markdown)) {
      const saved = Array.isArray(backup[key]) ? backup[key] : [];
      markdown[key] = entries.map((entry) => {
        const version = saved.find((note) => note && String(note.id) === entry.id && note.ts === entry.ts);
        if (!version) return entry;
        const exported = parseNoteMd(oneNoteMarkdown(version, key));
        return JSON.stringify(exported) === JSON.stringify(entry) ? version : entry;
      });
    }
    const notes = mergeAndroidNotes([{ notes: backup }, { notes: markdown, preferOnTie: true }], {});
    return { notes, files };
  } catch (error) {
    if (!groups.size) throw error;
    return { notes: markdown, files, backupUnreadable: true };
  }
}

async function writeTextFile(file, text) {
  const stream = await file.createWritable();
  try {
    await stream.write(text);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

async function writeAndroidDocsFolder(folder, snapshot, notes, tombstones) {
  async function write(name, text) {
    const file = await folder.getFileHandle(name, { create: true });
    await writeTextFile(file, text);
  }

  const filenames = new Set(snapshot.files.keys());
  const existing = new Map();
  for (const file of snapshot.files.values()) {
    if (file.note) existing.set(file.note.id, file);
  }
  for (const [key, entries] of Object.entries(notes)) {
    for (const note of entries) {
      const saved = existing.get(note.id);
      const title = noteSlug(note);
      let name = saved?.name ?? `${title}.md`;
      let suffix = 2;
      while (!saved && filenames.has(name.toLowerCase())) name = `${title} (${suffix++}).md`;
      filenames.add(name.toLowerCase());
      const markdown = oneNoteMarkdown(note, key);
      if (saved?.text !== markdown) await write(name, markdown);
    }
  }
  await write(snapshot.files.get(androidNotesFile)?.name ?? androidNotesFile, JSON.stringify(notes, null, 2));

  for (const { name, note } of snapshot.files.values()) {
    if (note && Object.hasOwn(tombstones, note.id) && tombstones[note.id] >= note.ts) {
      try { await folder.removeEntry(name); }
      catch (error) { if (error.name !== 'NotFoundError') throw error; }
    }
  }
}

function setAndroidDocsFolderNotice(message = '', permissionMode = '') {
  const notice = $('adoc-grant-bar');
  notice.classList.toggle('hidden', !message);
  $('adoc-folder-message').textContent = message;
  const button = $('adoc-grant-btn');
  button.dataset.mode = permissionMode;
  button.classList.toggle('hidden', !permissionMode);
}

async function readAndroidNotesSources() {
  const state = await chrome.storage.local.get([
    'docsNotes', 'docsNotesBackup', 'docsLastRecoveredBackup', 'docsTombstones', 'docsDirty',
  ]);
  const bundled = await fetchBundledAndroidNotes();
  const tombstones = state.docsTombstones ?? {};
  let message = bundled ? '' : 'Không đọc được dữ liệu đóng gói.';
  let permissionMode = '';
  let folder;
  let snapshot;
  try {
    folder = await getAndroidDocsFolder();
    if (folder) {
      if ((await folder.queryPermission({ mode: 'read' })) === 'granted') {
        snapshot = await readAndroidDocsFolder(folder);
        if (snapshot.backupUnreadable) message = 'Đã nạp Markdown. Bản sao JSON trong thư mục không đọc được.';
      } else {
        message = 'Cần cấp lại quyền để đọc thư mục ghi chú.';
        permissionMode = 'read';
      }
    }
  } catch (_) {
    message = 'Không đọc được thư mục ghi chú. Bạn có thể chọn lại thư mục.';
  }
  setAndroidDocsFolderNotice(message, permissionMode);

  const stored = state.docsNotes ?? {};
  const backup = state.docsNotesBackup;
  const recoverBackup = backup?.notes && backup.at > (state.docsLastRecoveredBackup || 0);
  const notes = mergeAndroidNotes([
    { notes: stored },
    { notes: recoverBackup ? backup.notes : null },
    { notes: bundled },
    { notes: snapshot?.notes, preferOnTie: !state.docsDirty },
  ], tombstones);
  const recovery = recoverBackup ? { docsLastRecoveredBackup: backup.at } : {};
  return { folder, snapshot, stored, notes, tombstones, recovery, dirty: state.docsDirty };
}

async function syncAndroidNotesToFolder({ folder, snapshot, notes, tombstones }) {
  if (!snapshot || snapshot.backupUnreadable) return;
  try {
    if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      setAndroidDocsFolderNotice('Đã lưu trên Chrome. Cấp quyền ghi để đồng bộ thư mục.', 'readwrite');
      return;
    }
    await writeAndroidDocsFolder(folder, snapshot, notes, tombstones);
    await chrome.storage.local.set({ docsDirty: false });
  } catch (_) {
    setAndroidDocsFolderNotice('Đã lưu trên Chrome nhưng chưa ghi được vào thư mục.');
  }
}

async function refreshAndroidDocs({ seedFolder = false } = {}) {
  try {
    await navigator.locks.request('android-docs-notes', async () => {
      const data = await readAndroidNotesSources();
      const changed = JSON.stringify(data.notes) !== JSON.stringify(data.stored);
      if (changed || data.recovery.docsLastRecoveredBackup) {
        await chrome.storage.local.set({ docsNotes: data.notes, ...data.recovery });
        delete $('adoc-list').dataset.sig;
      }
      await renderAndroidDocs();
      const emptyFolder = data.snapshot && !Object.keys(data.snapshot.notes ?? {}).length;
      if (data.dirty || (seedFolder && emptyFolder)) await syncAndroidNotesToFolder(data);
    });
  } catch (_) {
    setAndroidDocsFolderNotice('Không nạp được ghi chú từ bộ nhớ Chrome.');
  }
}

async function updateAndroidNotes(update) {
  return navigator.locks.request('android-docs-notes', async () => {
    const data = await readAndroidNotesSources();
    if (!update(data.notes, data.tombstones)) return false;
    await chrome.storage.local.set({
      docsNotes: data.notes,
      docsTombstones: data.tombstones,
      docsDirty: true,
      ...data.recovery,
    });
    delete $('adoc-list').dataset.sig;
    if (data.folder) {
      await syncAndroidNotesToFolder(data);
    } else {
      // Giữ định dạng xuất tổng hợp cũ khi người dùng chưa chọn thư mục.
      const md = notesToMarkdown(data.notes);
      const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
      try {
        await chrome.downloads.download({ url, filename: 'android_docs.md', conflictAction: 'overwrite', saveAs: false });
      } catch (_) {
        chrome.runtime.sendMessage({
          type: 'DOWNLOAD_DATA_URL',
          dataUrl: 'data:text/markdown;charset=utf-8,' + encodeURIComponent(md),
          filename: 'android_docs.md',
          conflictAction: 'overwrite',
        }).catch(() => {});
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
    }
    return true;
  });
}

// ============================================================
// ANDROID DOCS TAB
// ============================================================
async function renderAndroidDocs() {
  const listEl  = $('adoc-list');
  const emptyEl = $('adoc-empty');
  if (!listEl) return;

  if (adocPendingOpen || adocPendingNew) $('adoc-search').value = '';
  if (!adocPendingOpen && !adocPendingNew && listEl.querySelector('.adoc-rte')) return;
  const { docsNotes = {} } = await chrome.storage.local.get('docsNotes');
  const noPending = !adocPendingOpen && !adocPendingNew;
  if (noPending && listEl.querySelector('.adoc-rte')) return;

  // Nếu dữ liệu + bộ lọc không đổi so với lần render trước → giữ nguyên DOM
  // (các mục đang mở, vị trí cuộn) khi rời rồi quay lại tab.
  const sig = JSON.stringify(Object.entries(docsNotes).map(([k, arr]) => [
    k, (Array.isArray(arr) ? arr : []).map((n) =>
      `${n.id}|${n.ts || 0}|${n.ord ?? ''}|${(n.quote || '').length}|${(n.title || '').length}|${(n.text || '').length}|${(n.images || []).length}|${n.page}`),
  ])) + '|q=' + ($('adoc-search').value || '');
  if (noPending && listEl.childElementCount > 0 && listEl.dataset.sig === sig) return;
  listEl.dataset.sig = sig;

  // Thứ tự trong mỗi tài liệu: theo `ord` (kéo-thả) nếu có, chưa có thì newest-first theo ts
  const rows = [];
  for (const [key, arr] of Object.entries(docsNotes)) {
    if (!Array.isArray(arr)) continue;
    const docName = key.split('::')[0];
    const ordered = arr.some((n) => typeof n.ord === 'number')
      ? [...arr].sort((a, b) => (a.ord ?? 9e15) - (b.ord ?? 9e15))
      : [...arr].sort((a, b) => (b.ts || 0) - (a.ts || 0));
    for (const n of ordered) rows.push({ ...n, docKey: key, docName });
  }

  // Lưu trạng thái đang mở + vị trí cuộn để khôi phục sau khi dựng lại
  const openKeys = new Set([...listEl.querySelectorAll('.adoc-item')]
    .filter((it) => it.querySelector('.adoc-title.open'))
    .map((it) => it.dataset.key + '|' + it.dataset.id));
  const scroller = listEl.closest('.tab-content');
  const savedScroll = scroller ? scroller.scrollTop : 0;

  const q = ($('adoc-search').value || '').trim().toLowerCase();
  const filtered = q
    ? rows.filter((r) =>
        (r.title || '').toLowerCase().includes(q) ||
        (r.quote || '').toLowerCase().includes(q) ||
        (r.text  || '').toLowerCase().includes(q) ||
        r.docName.toLowerCase().includes(q))
    : rows;

  $('adoc-count').textContent = `${filtered.length} ghi chú`;
  emptyEl.classList.toggle('hidden', rows.length > 0);
  listEl.innerHTML = '';
  if (noPending && rows.length && !filtered.length) {
    listEl.innerHTML = '<div class="hint-text" style="padding:10px">Không khớp từ khoá</div>';
    return;
  }

  let lastDoc = null;
  for (const r of filtered) {
    if (r.docName !== lastDoc) {
      lastDoc = r.docName;
      const head = document.createElement('div');
      head.className = 'adoc-doc-head';
      head.textContent = '📄 ' + r.docName;
      listEl.appendChild(head);
    }

    const item  = document.createElement('div');
    item.className = 'adoc-item';
    item.dataset.key = r.docKey;
    item.dataset.id  = String(r.id);

    const grip = document.createElement('span');
    grip.className = 'adoc-drag';
    grip.textContent = '⠿';
    grip.title = 'Giữ & kéo để đổi vị trí';

    const title = document.createElement('button');
    title.className = 'adoc-title';
    title.innerHTML =
      `<span class="adoc-title-text">${escapeMd(r.title || r.quote || '(không có trích dẫn)')}</span>`;

    const body = document.createElement('div');
    body.className = 'adoc-body hidden';

    title.addEventListener('click', () => {
      const nowHidden = body.classList.toggle('hidden');
      title.classList.toggle('open', !nowHidden);
      if (!nowHidden && !body.dataset.built) buildAdocBody(body, r);
    });

    // Kéo-thả sắp xếp trong cùng một nhóm ghi chú
    grip.addEventListener('mousedown', () => { item.draggable = true; });
    item.addEventListener('mouseup', () => { item.draggable = false; });
    item.addEventListener('dragstart', (e) => {
      adocDrag = { key: r.docKey, id: String(r.id) };
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', String(r.id)); } catch (_) {}
      setTimeout(() => item.classList.add('adoc-dragging'), 0);
    });
    item.addEventListener('dragend', () => {
      item.draggable = false;
      adocDrag = null;
      listEl.querySelectorAll('.adoc-item').forEach((it) =>
        it.classList.remove('adoc-dragging', 'adoc-drop-above', 'adoc-drop-below'));
    });
    item.addEventListener('dragover', (e) => {
      if (!adocDrag || adocDrag.key !== r.docKey || adocDrag.id === String(r.id)) return;
      e.preventDefault();
      const rect = item.getBoundingClientRect();
      const above = e.clientY < rect.top + rect.height / 2;
      listEl.querySelectorAll('.adoc-item').forEach((it) =>
        it.classList.remove('adoc-drop-above', 'adoc-drop-below'));
      item.classList.add(above ? 'adoc-drop-above' : 'adoc-drop-below');
    });
    item.addEventListener('drop', async (e) => {
      e.preventDefault();
      if (!adocDrag || adocDrag.key !== r.docKey || adocDrag.id === String(r.id)) return;
      const rect = item.getBoundingClientRect();
      const above = e.clientY < rect.top + rect.height / 2;
      await reorderAdocNote(r.docKey, adocDrag.id, String(r.id), above);
      adocDrag = null;
    });

    // Khôi phục mục đang mở trước khi dựng lại
    if (openKeys.has(r.docKey + '|' + String(r.id))) {
      title.classList.add('open');
      body.classList.remove('hidden');
      buildAdocBody(body, r);
    }

    item.append(grip, title, body);
    listEl.appendChild(item);
  }

  if (scroller && savedScroll) scroller.scrollTop = savedScroll;

  // Mở trình soạn ghi chú mới
  if (adocPendingNew) {
    adocPendingNew = false;
    emptyEl.classList.add('hidden');
    const item = document.createElement('div');
    item.className = 'adoc-item';
    const body = document.createElement('div');
    body.className = 'adoc-body';
    item.appendChild(body);
    listEl.prepend(item);
    const r = {
      id: Date.now().toString(36), docKey: 'Ghi chú chung::0', docName: 'Ghi chú chung',
      page: 1, xr: 0.9, yr: 0.05, quote: '',
      blocks: [], text: '', images: [], ts: Date.now(),
    };
    renderAdocEdit(body, r, true);
    item.scrollIntoView({ block: 'center' });
    return;
  }

  // Mở lại ghi chú vừa lưu và cuộn tới vị trí của nó
  if (adocPendingOpen) {
    const { docKey: k, id } = adocPendingOpen;
    adocPendingOpen = null;
    const target = [...listEl.querySelectorAll('.adoc-item')]
      .find((it) => it.dataset.key === k && it.dataset.id === String(id));
    if (target) {
      const title = target.querySelector('.adoc-title');
      if (title && !title.classList.contains('open')) title.click();
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
}

// Kéo-thả: chuyển note `dragId` tới ngay trước/sau `overId` trong cùng docKey
async function reorderAdocNote(docKey, dragId, overId, above) {
  await updateAndroidNotes((docsNotes) => {
    const arr = docsNotes[docKey];
    if (!Array.isArray(arr)) return false;
    const from = arr.findIndex((x) => x.id === dragId);
    const target = arr.findIndex((x) => x.id === overId);
    if (from < 0 || target < 0) return false;
    const [note] = arr.splice(from, 1);
    const to = target - (from < target ? 1 : 0) + (above ? 0 : 1);
    arr.splice(to, 0, note);
    reindexOrd(arr);
    return true;
  });
  await renderAndroidDocs();
}

function buildAdocBody(body, r) {
  body.dataset.built = '1';
  renderAdocView(body, r);
}

// menuOpen: mảng '0'/'1' theo thứ tự các menu — giữ đúng trạng thái gấp/mở khi vừa từ editor về
function renderAdocView(body, r, menuOpen = null) {
  const quote = r.quote ? `<div class="adoc-quote">“${linkify(escapeMd(r.quote))}”</div>` : '';
  body.innerHTML =
    quote +
    `<div class="adoc-content">${blocksToHtml(notesToBlocks(r))}</div>` +
    `<div class="adoc-meta">${new Date(r.ts || Date.now()).toLocaleString('vi-VN')} · trang ${r.page}</div>` +
    `<div class="adoc-actions">
       <button class="btn btn-sm adoc-edit">✏️ Sửa</button>
       <button class="btn btn-sm btn-danger adoc-del">Xoá</button>
     </div>`;

  body.querySelectorAll('.adoc-content img').forEach((im) => {
    im.addEventListener('click', () => openLightbox(im.src));
  });
  if (menuOpen) {
    body.querySelectorAll('.adoc-content .rte-menu-h').forEach((h, i) => {
      if (menuOpen[i] != null) h.dataset.open = menuOpen[i];
    });
  }
  decorateMenus(body);

  body.querySelector('.adoc-edit').addEventListener('click', () => {
    // Vào edit giống hệt lúc đang xem: giữ đúng trạng thái gấp/mở của từng menu
    const menuOpen = [...body.querySelectorAll('.adoc-content .rte-menu-h')]
      .map((h) => (h.dataset.open === '0' ? '0' : '1'));
    renderAdocEdit(body, r, false, menuOpen);
  });
  body.querySelector('.adoc-del').addEventListener('click', async () => {
    const label = (r.title || r.quote) ? `“${(r.title || r.quote).slice(0, 60)}”` : 'này';
    if (!window.confirm(`Bạn có chắc chắn xoá ghi chú ${label}?\nHành động này không thể hoàn tác.`)) return;
    await deleteAndroidNote(r.docKey, r.id);
    renderAndroidDocs();
  });
}

// Sửa nội dung ghi chú ngay trong tab Android Docs (text + xoá/sắp xếp ảnh)
// menuOpen: mảng '0'/'1' theo thứ tự các menu — để edit khớp đúng trạng thái đang xem
function renderAdocEdit(body, r, isNew = false, menuOpen = null) {
  const blocks = notesToBlocks(r).map((b) => ({ ...b }));
  body.innerHTML =
    `<input type="text" class="adoc-edit-title adoc-edit-quote" placeholder="Tên tiêu đề (hiện trên danh sách, tuỳ chọn)…">` +
    `<input type="text" class="adoc-edit-quote" placeholder="Trích dẫn (đoạn text gốc, tuỳ chọn)…">` +
    `<div class="adoc-rte-toolbar"></div>` +
    `<div class="adoc-edit-box"></div>` +
    `<div class="adoc-actions">
       <button class="btn btn-sm adoc-add-text">+ Đoạn text</button>
       <button class="btn btn-sm adoc-add-img">+ Ảnh</button>
       <button class="btn btn-sm btn-primary adoc-save">💾 Lưu</button>
       <button class="btn btn-sm adoc-cancel">Huỷ</button>
     </div>` +
    `<input type="file" class="adoc-img-input" accept="image/*" multiple hidden>`;
  const titleEl = body.querySelector('.adoc-edit-title');
  const quoteEl = body.querySelector('.adoc-edit-quote:not(.adoc-edit-title)');
  titleEl.value = r.title || '';
  quoteEl.value = r.quote || '';
  const boxEl   = body.querySelector('.adoc-edit-box');
  const toolbar = body.querySelector('.adoc-rte-toolbar');

  // "Chữ ký" nội dung để phát hiện có sửa gì không (dùng cho xác nhận khi Huỷ).
  // Gồm cả link (href) để việc chèn / sửa / bỏ link cũng được coi là "đã sửa".
  const contentSig = () => JSON.stringify([
    (titleEl.value || '').trim(),
    (quoteEl.value || '').trim(),
    blocks.map((b) => {
      if (b.type === 'image') return 'img:' + String(b.src).slice(0, 48);
      if (!isRteHtml(b.value)) return trimNL(b.value).trim();
      const html = b.value.slice(HTML_MARK.length);
      const d = document.createElement('div');
      d.innerHTML = html;
      const links = [...d.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')).join('|');
      return htmlToPlain(html).trim() + (links ? ' ⟨' + links + '⟩' : '');
    }),
  ]);
  let startSig = contentSig();

  // Cmd+S (Mac) / Ctrl+S → lưu
  const onKeySave = (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      body.querySelector('.adoc-save')?.click();
    }
  };
  body.addEventListener('keydown', onKeySave);

  // Phím tắt trong trình soạn (Cmd/Ctrl + …). Các hàm cmd/insertLink/… khai báo bên
  // dưới nhưng chỉ chạy lúc bấm phím nên tham chiếu forward là an toàn.
  let hArm = 0;
  const applyLastColor = () => { saveSel(); cmd('foreColor', lastColor); };
  const promptFontSize = () => {
    grabSizeSel();                       // giữ vùng bôi đen trước khi mở dialog
    if (!sizeSel) return;
    const v = window.prompt('Cỡ chữ (px):', sizeInput.value || '');
    if (v == null) return;
    const px = parseInt(v, 10);
    if (!px) return;
    sizeInput.value = String(px);
    applyFontSize();
  };
  const onShortcuts = (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const k = e.key.toLowerCase();

    // Màu chữ:  Ctrl+H = tô lại màu vừa chọn ;  Ctrl+H rồi C (trong ~0.5s) = mở bảng chọn màu
    if (k === 'h') { e.preventDefault(); applyLastColor(); hArm = Date.now(); return; }
    if (k === 'c' && hArm && Date.now() - hArm < 500) {
      e.preventDefault(); hArm = 0;
      saveSel();
      // showPicker() mở bảng màu bất kể ô có bị scroll khuất hay không
      try { colorInput.showPicker(); }
      catch (_) { try { colorInput.click(); } catch (_) {} }
      return;
    }

    const acts = {
      b: () => cmd('bold'),                        // đậm / bỏ đậm
      p: promptFontSize,                           // dialog nhập px cỡ chữ
      l: () => insertLink(),                       // chèn link
      m: () => makeMenu(),                         // tạo menu
      d: () => insertCode(),                       // chèn khối code
      k: () => { codeLangSel.value = 'kotlin'; },  // chọn ngôn ngữ Kotlin
      t: () => { codeLangSel.value = 'text'; },    // chọn ngôn ngữ Text
    };
    const fn = acts[k];
    if (!fn) return;
    e.preventDefault();
    fn();
  };
  body.addEventListener('keydown', onShortcuts);

  const mkBtn = (txt, fn, dis) => {
    const b = document.createElement('button');
    b.className = 'btn btn-sm';
    b.textContent = txt;
    if (dis) b.disabled = true;
    b.addEventListener('click', fn);
    return b;
  };

  // Giữ thanh grip kéo lên/xuống → chỉnh chiều cao ô text
  const addHeightDrag = (grip, el) => {
    grip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const startY = e.clientY;
      const startH = el.offsetHeight;
      const move = (ev) => {
        el.style.height = Math.max(140, Math.min(1400, startH + ev.clientY - startY)) + 'px';
      };
      const up = () => {
        document.removeEventListener('mousemove', move);
        document.removeEventListener('mouseup', up);
        document.body.style.userSelect = '';
      };
      document.body.style.userSelect = 'none';
      document.addEventListener('mousemove', move);
      document.addEventListener('mouseup', up);
    });
  };

  // ---------- Rich text: 1 thanh công cụ dùng chung, tác động lên ô đang có con trỏ ----------
  try { document.execCommand('styleWithCSS', false, true); } catch (_) {}
  let activeRte = null, activeBlk = null, savedRange = null;

  const saveSel = () => {
    // Đang thao tác trên thanh công cụ (vd. gõ số px) → GIỮ nguyên vùng bôi đen cũ,
    // không để selectionchange "nuốt" mất khi con trỏ rời ô soạn.
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('.adoc-rte-toolbar')) return;
    const s = document.getSelection();
    if (s && s.rangeCount && boxEl.contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange();
  };
  // Theo dõi vùng bôi đen liên tục → nút toolbar (Code…) luôn có selection đúng
  document.addEventListener('selectionchange', saveSel);
  body.__cleanupRte = () => {
    document.removeEventListener('selectionchange', saveSel);
    body.removeEventListener('keydown', onKeySave);
    body.removeEventListener('keydown', onShortcuts);
  };

  // ----- Luôn giữ 2 dòng trống ở CUỐI ô soạn (không cho xoá; viết thêm vẫn được) -----
  const TAIL = 2;
  const isBlankLine = (el) =>
    el && el.nodeType === 1 &&
    (el.tagName === 'DIV' || el.tagName === 'P') &&
    !el.textContent.trim() &&
    !el.querySelector('img, pre, hr, ul, ol');
  const trailingBlanks = (rte) => {
    const out = [];
    for (let i = rte.children.length - 1; i >= 0 && isBlankLine(rte.children[i]); i--) out.unshift(rte.children[i]);
    return out;
  };
  const ensureTail = (rte) => {
    let need = TAIL - trailingBlanks(rte).length;
    while (need-- > 0) {
      const d = document.createElement('div');
      d.innerHTML = '<br>';
      rte.appendChild(d);
    }
  };
  // Chặn Backspace/Delete khi con trỏ đang ở trong vùng 2 dòng trống cuối
  const guardTail = (rte, e) => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const sel = document.getSelection();
    if (!sel.isCollapsed) return;
    const tb = trailingBlanks(rte);
    if (tb.length > TAIL) return;                       // còn dư → cho xoá bớt
    let n = sel.anchorNode;
    if (n && n.nodeType === 3) n = n.parentElement;
    if (tb.some((t) => t === n || t.contains(n))) e.preventDefault();
  };

  // ----- Luôn giữ 2 dòng trống ở CUỐI khối code / text VÀ phần thân menu -----
  //  - Xoá được text vừa viết trên các dòng đó.
  //  - KHÔNG xoá được bản thân 2 dòng trống (không lùi/gộp lên dòng trên).
  const CODE_TAIL = CODE_TAIL_N;
  // số dòng trống ở cuối (blockText bản đã bỏ 1 '\n' cuối → đếm đúng cho cả <div>… lẫn text)
  const codeTrail = (el) => ((blockText(el).match(/\n*$/) || [''])[0]).length;
  // Ô "giữ đuôi" chứa con trỏ: <code> của khối code, hoặc <div.rte-menu-b> của menu
  const tailBoxAt = (rte) => {
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let n = sel.getRangeAt(0).startContainer;
    if (n && n.nodeType === 3) n = n.parentElement;
    if (!n || !n.closest) return null;
    const pre = n.closest('pre.rte-code');
    if (pre && rte.contains(pre)) return pre.querySelector('code') || pre;
    const mb = n.closest('.rte-menu-b');
    if (mb && rte.contains(mb)) return mb;
    return null;
  };
  const ensureTailOf = (box) => {
    if (!box || codeTrail(box) >= CODE_TAIL) return;
    const codeEl = box;

    // Đặt 1 "cọc" tại con trỏ (nếu đang trong khối) để vá đuôi xong đưa con trỏ về đúng chỗ
    const sel = document.getSelection();
    let mark = null;
    if (sel && sel.rangeCount && codeEl.contains(sel.getRangeAt(0).startContainer)) {
      mark = document.createTextNode('\u200b');   // zero-width, xoá ngay sau khi định vị
      try { sel.getRangeAt(0).insertNode(mark); } catch (_) { mark = null; }
    }

    stripCodeTail(codeEl);
    codeEl.insertAdjacentHTML('beforeend', CODE_TAIL_HTML);   // đuôi chuẩn: 2 × <div><br></div>

    if (mark && codeEl.contains(mark)) {
      const parent = mark.parentNode;
      const idx = [...parent.childNodes].indexOf(mark);
      mark.remove();
      const rr = document.createRange();
      rr.setStart(parent, Math.max(0, idx));
      rr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(rr);
    } else if (mark) {
      mark.remove();
    }
  };
  const ensureTailAt = (rte) => ensureTailOf(tailBoxAt(rte));
  const guardTailBox = (rte, e) => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return;
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
    const codeEl = tailBoxAt(rte);
    if (!codeEl) return;
    const full = blockText(codeEl);
    const trail = ((full.match(/\n*$/) || [''])[0]).length;
    if (trail > CODE_TAIL) return;                      // dư → cho xoá bớt
    let caret;
    try {
      const r = sel.getRangeAt(0);
      const pr = document.createRange();
      pr.selectNodeContents(codeEl);
      pr.setEnd(r.startContainer, r.startOffset);
      caret = blockText(pr.cloneContents()).length;
    } catch (_) { return; }
    // guardStart = hết phần nội dung thật; con trỏ ở SAU đó = đang trong vùng 2 dòng trống
    const guardStart = full.length - trail;
    if (e.key === 'Backspace' ? caret > guardStart : (caret >= guardStart && caret < full.length)) {
      e.preventDefault();
    }
  };
  // Bỏ khoảng trắng / <br> / <div> trống ở cuối 1 <code> (dùng khi LƯU + khi bỏ khối)
  const stripCodeTail = (codeEl) => {
    while (codeEl.lastChild) {
      const n = codeEl.lastChild;
      if (n.nodeType === 3) {
        const v = n.nodeValue.replace(/[ \t\r\n]+$/, '');
        if (v === n.nodeValue) break;
        if (v) { n.nodeValue = v; break; }
        codeEl.removeChild(n);
      } else if (n.nodeType === 1 && (n.tagName === 'BR' ||
                 (!n.textContent.trim() && !n.querySelector('img')))) {
        codeEl.removeChild(n);
      } else break;
    }
  };

  // innerHTML của ô soạn để LƯU: bỏ nút × trên khối code + 2 dòng trống giữ chỗ ở cuối
  // (2 dòng đó chỉ có tác dụng lúc soạn, không lưu vào note để phần xem không bị dư khoảng trắng)
  const rteHTML = (rte) => {
    const c = rte.cloneNode(true);
    c.querySelectorAll('.rte-code-x, .rte-menu-tw, .rte-menu-x').forEach((b) => b.remove());
    c.querySelectorAll('pre.rte-code > code, .rte-menu-b').forEach(stripCodeTail);
    while (c.lastElementChild && isBlankLine(c.lastElementChild)) c.lastElementChild.remove();
    return c.innerHTML;
  };
  const syncActive = () => { if (activeRte && activeBlk) activeBlk.value = HTML_MARK + rteHTML(activeRte); };
  const cmd = (command, value = null) => {
    if (!activeRte) {
      activeRte = boxEl.querySelector('.adoc-rte');
      activeBlk = activeRte ? blocks[+activeRte.dataset.bi] : null;
    }
    if (!activeRte) return;
    activeRte.focus();
    if (savedRange && activeRte.contains(savedRange.commonAncestorContainer)) {
      try { const s = document.getSelection(); s.removeAllRanges(); s.addRange(savedRange); } catch (_) {}
    }
    try { document.execCommand(command, false, value); } catch (_) {}
    saveSel();
    syncActive();
  };

  const tbBtn = (label, cls, fn) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('mousedown', (e) => e.preventDefault());   // giữ selection trong ô
    b.addEventListener('click', fn);
    return b;
  };

  toolbar.append(
    tbBtn('B', 'b-b', () => cmd('bold')),
  );

  // Đưa con trỏ về ô đang active + khôi phục vùng bôi đen đã lưu
  const focusAndRestore = () => {
    if (!activeRte) {
      activeRte = boxEl.querySelector('.adoc-rte');
      activeBlk = activeRte ? blocks[+activeRte.dataset.bi] : null;
    }
    if (!activeRte) return null;
    activeRte.focus();
    const s = document.getSelection();
    if (savedRange && activeRte.contains(savedRange.commonAncestorContainer)) {
      try { s.removeAllRanges(); s.addRange(savedRange); } catch (_) {}
    }
    return s;
  };

  // Cỡ chữ: tự gõ số px
  const sizeInput = document.createElement('input');
  sizeInput.type = 'number';
  sizeInput.min = '8'; sizeInput.max = '120'; sizeInput.step = '1';
  sizeInput.placeholder = 'px';
  sizeInput.title = 'Cỡ chữ (px) — bôi đen rồi nhập số + Enter';
  sizeInput.className = 'rte-size';

  // Bắt vùng bôi đen NGAY khi bấm/tab vào ô này (trước lúc con trỏ rời ô soạn),
  // giữ riêng ở sizeSel — không để selectionchange làm mất.
  let sizeSel = null;
  const grabSizeSel = () => {
    const s = document.getSelection();
    if (!s || !s.rangeCount) return;
    const r = s.getRangeAt(0);
    if (r.collapsed) return;
    let host = r.startContainer;
    if (host.nodeType === 3) host = host.parentNode;
    const rte = host && host.closest ? host.closest('.adoc-rte') : null;
    if (!rte || !boxEl.contains(rte)) return;
    sizeSel = r.cloneRange();
    activeRte = rte;
    activeBlk = blocks[+rte.dataset.bi] || activeBlk;
  };
  sizeInput.addEventListener('mousedown', grabSizeSel);
  sizeInput.addEventListener('focus', () => { if (!sizeSel) grabSizeSel(); });

  const applyFontSize = () => {
    const px = parseInt(sizeInput.value, 10);
    if (!px || !sizeSel || !activeRte || !activeRte.contains(sizeSel.commonAncestorContainer)) {
      sizeInput.value = ''; sizeSel = null; return;
    }
    const range = sizeSel;
    activeRte.focus();
    const span = document.createElement('span');
    span.style.fontSize = px + 'px';
    try { span.appendChild(range.extractContents()); range.insertNode(span); } catch (_) { sizeSel = null; return; }
    const s = document.getSelection();
    s.removeAllRanges();
    const sel = document.createRange(); sel.selectNodeContents(span); s.addRange(sel);
    savedRange = sel.cloneRange();
    sizeSel = null;
    sizeInput.value = '';
    syncActive();
  };
  sizeInput.addEventListener('change', applyFontSize);
  sizeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyFontSize(); } });

  // Màu chữ — nhớ màu vừa dùng để lần sau chỉ cần bấm nút ô màu là tô lại y hệt.
  // Lưu vào chrome.storage.local (bền, không mất khi side panel bị huỷ/nạp lại,
  // ví dụ sau khi bấm "Cấp quyền" ở tab Docs). localStorage chỉ dùng làm bản dự phòng.
  const LAST_COLOR_KEY = 'adocLastTextColor';
  const isHexColor = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  let lastColor = '#e2e8f0';
  try {
    const v = localStorage.getItem(LAST_COLOR_KEY);
    if (isHexColor(v)) lastColor = v;
  } catch (_) {}

  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.title = 'Chọn màu chữ mới';
  colorInput.value = lastColor;
  colorInput.addEventListener('mousedown', saveSel);

  // Nguồn chính: chrome.storage.local — nạp xong thì cập nhật lại ô màu + swatch
  chrome.storage.local.get(LAST_COLOR_KEY).then((o) => {
    const v = o && o[LAST_COLOR_KEY];
    if (isHexColor(v)) {
      lastColor = v;
      colorInput.value = v;
      paintSwatch();
    }
  }).catch(() => {});

  // Ô vuông tô đúng màu vừa dùng: bôi đen đoạn khác rồi bấm là ăn màu ngay
  // (execCommand không tự chạy khi chọn lại đúng màu cũ trong bảng màu)
  const colorSwatch = document.createElement('button');
  colorSwatch.type = 'button';
  colorSwatch.className = 'rte-color-swatch';
  colorSwatch.title = 'Tô lại màu vừa dùng';
  const paintSwatch = () => { colorSwatch.style.background = lastColor; };
  paintSwatch();
  colorSwatch.addEventListener('mousedown', (e) => { e.preventDefault(); saveSel(); });
  colorSwatch.addEventListener('click', () => cmd('foreColor', lastColor));

  const rememberColor = (c) => {
    if (!isHexColor(c)) return;
    lastColor = c;
    chrome.storage.local.set({ [LAST_COLOR_KEY]: c }).catch(() => {});
    try { localStorage.setItem(LAST_COLOR_KEY, c); } catch (_) {}
    colorInput.value = c;
    paintSwatch();
  };
  colorInput.addEventListener('change', () => { rememberColor(colorInput.value); cmd('foreColor', colorInput.value); });

  // Chèn khối code: bôi đen → chọn ngôn ngữ → bấm; tô nền + màu cú pháp
  const codeLangSel = document.createElement('select');
  codeLangSel.title = 'Ngôn ngữ code';
  // Chỉ 2 lựa chọn: kotlin (tô màu cú pháp) và text (chỉ nền + chữ thường)
  codeLangSel.innerHTML = ['kotlin', 'text']
    .map((l) => `<option value="${l}">${l}</option>`).join('');
  codeLangSel.addEventListener('mousedown', saveSel);

  // Bỏ khối code → trả nội dung về flow thường.
  //  - kotlin: tách theo dòng thành <div>, chữ trơn (vì chỉ là span tô màu).
  //  - text  : GIỮ NGUYÊN định dạng inline (đậm / nghiêng / màu / link…), chỉ bỏ nền.
  const codeToPlain = (pre, sel) => {
    const codeEl = pre.querySelector('code');
    const lang = pre.dataset.lang || 'kotlin';
    stripCodeTail(codeEl || pre);        // bỏ 2 dòng trống "giữ chỗ" ở cuối khối
    const frag = document.createDocumentFragment();
    let firstNode = null;

    if (lang === 'text' || lang === 'plain') {
      const src = codeEl || pre;
      [...src.childNodes].forEach((n) => {
        if (n.nodeType === 3 && n.nodeValue.indexOf('\n') >= 0) {
          n.nodeValue.split('\n').forEach((part, i) => {
            if (i) frag.appendChild(document.createElement('br'));
            if (part) {
              const t = document.createTextNode(part);
              frag.appendChild(t);
              firstNode = firstNode || t;
            }
          });
        } else if (!(n.nodeType === 1 && n.classList && n.classList.contains('rte-code-x'))) {
          frag.appendChild(n);
          firstNode = firstNode || n;
        }
      });
      if (!frag.childNodes.length) frag.appendChild(document.createElement('br'));
    } else {
      blockText(codeEl || pre).split('\n').forEach((ln) => {
        const div = document.createElement('div');
        if (ln === '') div.innerHTML = '<br>'; else div.textContent = ln;
        frag.appendChild(div);
        firstNode = firstNode || div;
      });
    }

    pre.replaceWith(frag);
    if (firstNode && sel) {
      const r = document.createRange();
      r.setStart(firstNode, 0); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
    }
  };

  // Bôi đen đoạn text → ĐỊNH NGHĨA nó là header của 1 menu (giữ nguyên định dạng
  // bên trong, không đụng phần còn lại). Tạo xong để sẵn 1 vùng trống ngay dưới
  // header cho người dùng TỰ GÕ các item.
  const flattenInto = (target, node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 1 && /^(DIV|P|LI|PRE|BLOCKQUOTE|H[1-6]|UL|OL|TABLE)$/.test(n.nodeName)) {
        if (target.childNodes.length && !/\s$/.test(target.textContent || '')) {
          target.appendChild(document.createTextNode(' '));
        }
        flattenInto(target, n);
      } else if (n.nodeName === 'BR') {
        if (target.childNodes.length && !/\s$/.test(target.textContent || '')) {
          target.appendChild(document.createTextNode(' '));
        }
      } else if (!(n.nodeType === 1 && n.classList && n.classList.contains('rte-menu-tw'))) {
        target.appendChild(n);   // move — giữ nguyên <b>/<span style>/<a>…
      }
    });
  };
  const makeMenu = () => {
    let s = document.getSelection();
    let range = (s && s.rangeCount && activeRte && activeRte.contains(s.anchorNode) && !s.getRangeAt(0).collapsed)
      ? s.getRangeAt(0) : null;
    if (!range) {
      s = focusAndRestore();
      range = (s && s.rangeCount && !s.getRangeAt(0).collapsed) ? s.getRangeAt(0) : null;
    }
    if (!range || !activeRte || !range.toString().trim()) return;

    const INLINE = /^(A|B|I|U|S|EM|STRONG|SPAN|FONT|SUB|SUP|MARK|SMALL)$/;

    // Các thẻ inline (a/b/span…) đang BỌC vùng chọn — extractContents() không lấy
    // theo, nên phải sao chép lại để header GIỮ ĐÚNG link/định dạng của text đó.
    const wrappers = [];
    let anc = range.commonAncestorContainer;
    if (anc && anc.nodeType === 3) anc = anc.parentElement;
    while (anc && anc !== activeRte && anc.tagName && INLINE.test(anc.tagName)) {
      wrappers.push(anc);
      anc = anc.parentElement;
    }

    const wrap = document.createElement('div');
    wrap.className = 'rte-menu';
    const head = document.createElement('div');
    head.className = 'rte-menu-h';
    head.dataset.open = '1';
    flattenInto(head, range.extractContents());
    for (const w of wrappers) {          // gần nhất → ngoài cùng
      const clone = w.cloneNode(false);  // giữ href/class/target… , bỏ con
      while (head.firstChild) clone.appendChild(head.firstChild);
      head.appendChild(clone);
    }
    const bodyEl = document.createElement('div');
    bodyEl.className = 'rte-menu-b';
    wrap.append(head, bodyEl);
    range.insertNode(wrap);

    // extractContents có thể để menu bị lồng vào <a>/<span…> còn sót → item gõ sau
    // này sẽ ăn luôn link. Nhấc menu ra ngoài các thẻ inline đó (bỏ thẻ rỗng còn lại).
    let p = wrap.parentElement;
    while (p && p !== activeRte && p.tagName && INLINE.test(p.tagName)) {
      p.after(wrap);
      if (!p.textContent.trim() && !p.querySelector('img')) p.remove();
      p = wrap.parentElement;
    }

    if (!wrap.nextElementSibling) {             // dòng trống sau menu để thoát ra
      const sp = document.createElement('div');
      sp.innerHTML = '<br>';
      wrap.after(sp);
    }
    decorateMenus(activeRte);
    decorateMenuDelete(activeRte);
    ensureTailOf(bodyEl);        // 2 dòng trống trong phần thân (không xoá được, chỉ ghi thêm)
    ensureTail(activeRte);

    // con trỏ vào dòng trống ĐẦU TIÊN của phần thân → gõ item được ngay
    const firstLine = bodyEl.firstElementChild || bodyEl;
    const rr = document.createRange();
    rr.setStart(firstLine, 0);
    rr.collapse(true);
    const sel = document.getSelection();
    sel.removeAllRanges();
    sel.addRange(rr);
    saveSel();
    syncActive();
  };

  // Gắn nút × vào mỗi khối code trong 1 ô soạn (nút KHÔNG được lưu vào nội dung)
  const decorateCode = (rte) => {
    rte.querySelectorAll('pre.rte-code').forEach((pre) => {
      if (pre.querySelector('.rte-code-x')) return;
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'rte-code-x';
      x.contentEditable = 'false';
      x.textContent = '×';
      x.title = 'Bỏ khối code, trả về text thường';
      x.addEventListener('mousedown', (e) => e.preventDefault());
      x.addEventListener('click', (e) => {
        e.preventDefault();
        const blk = blocks[+rte.dataset.bi];
        codeToPlain(pre, document.getSelection());
        if (blk) blk.value = HTML_MARK + rteHTML(rte);
      });
      pre.appendChild(x);
    });
  };

  // Bỏ menu → TRẢ LẠI text như ban đầu: dòng header + các dòng item thành text thường
  // (giữ định dạng inline, bỏ icon ▾ / nút × / 2 dòng trống giữ chỗ).
  const menuToPlain = (menuEl, sel) => {
    const head = menuEl.querySelector('.rte-menu-h');
    const bodyEl = menuEl.querySelector('.rte-menu-b');
    const frag = document.createDocumentFragment();
    let firstNode = null;

    if (head) {
      const hd = document.createElement('div');
      [...head.childNodes].forEach((n) => {
        if (n.nodeType === 1 && n.classList &&
            (n.classList.contains('rte-menu-tw') || n.classList.contains('rte-menu-x'))) return;
        hd.appendChild(n.cloneNode(true));
      });
      if (!hd.textContent.trim() && !hd.querySelector('img')) hd.innerHTML = '<br>';
      frag.appendChild(hd);
      firstNode = hd;
    }
    if (bodyEl) {
      stripCodeTail(bodyEl);                       // bỏ 2 dòng trống "giữ chỗ" ở cuối
      [...bodyEl.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          if (!n.nodeValue.trim()) return;
          const d = document.createElement('div');
          d.textContent = n.nodeValue;
          frag.appendChild(d);
          firstNode = firstNode || d;
        } else if (n.nodeType === 1) {
          let d;
          if (n.tagName === 'DIV' || n.tagName === 'P') {
            d = n.cloneNode(true);
          } else {
            d = document.createElement('div');
            d.appendChild(n.cloneNode(true));
          }
          frag.appendChild(d);
          firstNode = firstNode || d;
        }
      });
    }
    if (!frag.childNodes.length) {
      const d = document.createElement('div');
      d.innerHTML = '<br>';
      frag.appendChild(d);
      firstNode = d;
    }
    menuEl.replaceWith(frag);
    if (firstNode && sel) {
      const r = document.createRange();
      r.setStart(firstNode, 0); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
    }
  };

  // Gắn nút × vào mỗi header menu (chỉ lúc soạn) → bấm là bỏ menu, text quay về như cũ
  const decorateMenuDelete = (rte) => {
    rte.querySelectorAll('.rte-menu-h').forEach((h) => {
      if (h.querySelector('.rte-menu-x')) return;
      const x = document.createElement('span');
      x.className = 'rte-menu-x';
      x.contentEditable = 'false';
      x.textContent = '×';
      x.title = 'Bỏ menu (giữ lại text)';
      x.addEventListener('mousedown', (e) => e.preventDefault());
      x.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const blk = blocks[+rte.dataset.bi];
        menuToPlain(h.closest('.rte-menu') || h, document.getSelection());
        ensureTail(rte);
        if (blk) blk.value = HTML_MARK + rteHTML(rte);
      });
      h.appendChild(x);
    });
  };

  const insertCode = () => {
    // Ưu tiên vùng bôi đen còn "sống" trong ô; nếu không thì dùng vùng đã lưu
    let s = document.getSelection();
    let range = (s && s.rangeCount && activeRte && activeRte.contains(s.anchorNode) && !s.getRangeAt(0).collapsed)
      ? s.getRangeAt(0) : null;
    if (!range) {
      s = focusAndRestore();
      range = (s && s.rangeCount && !s.getRangeAt(0).collapsed) ? s.getRangeAt(0) : null;
    }
    if (!range || !activeRte) return;
    const codeText = blockText(range.cloneContents());
    if (!codeText.trim()) return;
    const lang = codeLangSel.value || 'kotlin';
    const pre = document.createElement('pre');
    pre.className = 'rte-code';
    pre.dataset.lang = lang;
    pre.innerHTML = `<code>${highlightCode(codeText, lang)}</code>`;
    range.deleteContents();
    range.insertNode(pre);

    // Dòng trống TRƯỚC và SAU khối code → luôn có chỗ đặt con trỏ, phím ↑ ↓ đi vào/ra mượt
    const spacerAfter = document.createElement('div');
    spacerAfter.innerHTML = '<br>';
    pre.after(spacerAfter);
    if (!pre.previousElementSibling) {
      const spacerBefore = document.createElement('div');
      spacerBefore.innerHTML = '<br>';
      pre.before(spacerBefore);
    }
    decorateCode(activeRte);
    ensureTailOf(pre.querySelector('code') || pre);   // 2 dòng trống ở cuối khối để viết tiếp
    ensureTail(activeRte);

    // Con trỏ vào dòng trống ĐẦU TIÊN trong khối (viết tiếp được ngay)
    const codeEl = pre.querySelector('code') || pre;
    const tailDiv = [...codeEl.children].slice(-CODE_TAIL)[0];
    const rr = document.createRange();
    if (tailDiv) rr.setStart(tailDiv, 0);
    else { rr.selectNodeContents(codeEl); rr.collapse(false); }
    rr.collapse(true);
    const s2 = document.getSelection();
    s2.removeAllRanges(); s2.addRange(rr);
    saveSel(); syncActive();
  };

  const decorLink = (el) => {
    el.classList.add('ext-link');
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener');
  };
  const normUrl = (u) => (/^(https?:\/\/|mailto:)/i.test(u) ? u : 'https://' + u.replace(/^\/+/, ''));

  // Chèn / sửa link:
  //  - Chưa bôi đen chữ nào & không đứng trong link → không làm gì.
  //  - Bôi đen chữ mới → nhập URL → đoạn đó thành <a>.
  //  - Đang ở trong 1 link sẵn có → prompt hiện URL cũ để sửa; để trống = bỏ link.
  //  - Bấm Cancel ở prompt → giữ nguyên trạng thái cũ.
  //  - Sau khi đổi link → lưu ngay vào storage (không mất khi list dựng lại / bấm Huỷ).
  const insertLink = async () => {
    let s = document.getSelection();
    let range = (s && s.rangeCount && activeRte && activeRte.contains(s.anchorNode))
      ? s.getRangeAt(0) : null;
    if (!range) {
      s = focusAndRestore();
      range = (s && s.rangeCount) ? s.getRangeAt(0) : null;
    }
    if (!range || !activeRte || !activeRte.contains(range.commonAncestorContainer)) return;

    let node = range.commonAncestorContainer;
    if (node && node.nodeType === 3) node = node.parentElement;
    const existing = node && node.closest ? node.closest('a[href]') : null;
    const hasExisting = !!(existing && activeRte.contains(existing));

    if (!hasExisting && range.collapsed) return;   // chưa chọn chữ, chưa có link

    const input = window.prompt(
      hasExisting ? 'Sửa link (để trống để bỏ link):' : 'Dán link cho đoạn đã chọn:',
      hasExisting ? (existing.getAttribute('href') || '') : 'https://',
    );
    if (input == null) return;                     // Cancel → giữ nguyên
    const url = input.trim();

    if (hasExisting) {
      if (!url) {                                  // để trống → bỏ link
        const rr = document.createRange();
        rr.selectNodeContents(existing);
        s.removeAllRanges(); s.addRange(rr);
        saveSel();
        cmd('unlink');
      } else {
        existing.setAttribute('href', normUrl(url));
        decorLink(existing);
        saveSel(); syncActive();
      }
      await persistNote();
      return;
    }

    if (!url) return;                              // link mới nhưng bỏ trống
    cmd('createLink', normUrl(url));
    activeRte.querySelectorAll('a[href]:not(.ext-link)').forEach(decorLink);
    syncActive();
    await persistNote();
  };

  toolbar.append(
    document.createTextNode(' '),
    sizeInput, colorInput, colorSwatch, codeLangSel,
    tbBtn('</> Code', 'b-code', insertCode),
    tbBtn('🔗 Link', 'b-link', insertLink),
    tbBtn('▾ Menu', 'b-menu', makeMenu),
  );

  const draw = () => {
    boxEl.innerHTML = '';
    activeRte = null; activeBlk = null;
    blocks.forEach((blk, i) => {
      const row = document.createElement('div');
      row.className = 'adoc-edit-row';

      if (blk.type === 'text') {
        const col = document.createElement('div');
        col.className = 'adoc-edit-col';
        const rte = document.createElement('div');
        rte.className = 'adoc-rte md-body';
        rte.contentEditable = 'true';
        rte.dataset.bi = String(i);
        rte.dataset.ph = 'Nhập nội dung… (bôi đen rồi bấm B / màu / … )';
        rte.innerHTML = renderMd(blk.value) || '';
        decorateCode(rte);
        decorateMenus(rte);
        decorateMenuDelete(rte);
        // 2 dòng trống cuối: mỗi khối code + mỗi phần thân menu
        rte.querySelectorAll('pre.rte-code > code, .rte-menu-b').forEach(ensureTailOf);
        ensureTail(rte);
        const sync = () => { ensureTail(rte); blk.value = HTML_MARK + rteHTML(rte); };
        rte.addEventListener('input', (e) => {
          if (!e.isComposing) reColorCode(rte);   // gõ / dán trong khối code → tô màu lại
          ensureTailAt(rte);
          sync();
        });
        rte.addEventListener('compositionend', () => {
          reColorCode(rte);
          ensureTailAt(rte);
          sync();
        });
        rte.addEventListener('dblclick', (e) => { if (e.target.tagName === 'IMG') openLightbox(e.target.src); });
        rte.addEventListener('blur', sync);
        rte.addEventListener('keydown', (e) => { guardTailBox(rte, e); guardTail(rte, e); });
        rte.addEventListener('focus', () => { activeRte = rte; activeBlk = blk; });
        rte.addEventListener('keyup', saveSel);
        rte.addEventListener('mouseup', saveSel);
        const grip = document.createElement('div');
        grip.className = 'adoc-edit-grip';
        grip.title = 'Kéo để chỉnh chiều cao';
        addHeightDrag(grip, rte);
        col.append(rte, grip);
        row.appendChild(col);
      } else {
        const im = document.createElement('img');
        im.src = blk.src;
        im.className = 'adoc-edit-img';
        im.addEventListener('click', () => openLightbox(blk.src));
        row.appendChild(im);
      }

      const ctl = document.createElement('div');
      ctl.className = 'adoc-edit-ctl';
      ctl.append(
        mkBtn('↑', () => { [blocks[i - 1], blocks[i]] = [blocks[i], blocks[i - 1]]; draw(); }, i === 0),
        mkBtn('↓', () => { [blocks[i + 1], blocks[i]] = [blocks[i], blocks[i + 1]]; draw(); }, i === blocks.length - 1),
        mkBtn('✕', () => { blocks.splice(i, 1); draw(); }),
      );
      row.appendChild(ctl);
      boxEl.appendChild(row);
    });
    if (!blocks.length) {
      boxEl.innerHTML = '<div class="hint-text" style="padding:6px 0">Chưa có nội dung — bấm “+ Đoạn text”.</div>';
    }
    // Áp đúng trạng thái gấp/mở menu như lúc đang xem (nếu được truyền vào)
    if (menuOpen) {
      boxEl.querySelectorAll('.rte-menu-h').forEach((h, i) => {
        if (menuOpen[i] != null) h.dataset.open = menuOpen[i];
      });
    }
  };
  draw();

  body.querySelector('.adoc-add-text').addEventListener('click', () => {
    blocks.push({ type: 'text', value: '' });
    draw();
    const last = [...boxEl.querySelectorAll('.adoc-rte')].pop();
    if (last) { last.focus(); activeRte = last; activeBlk = blocks[blocks.length - 1]; }
  });

  // Chèn ảnh: nút "+ Ảnh" (chọn file) hoặc dán / kéo-thả vào khung sửa
  // Con trỏ đang nằm trong phần thân của 1 menu (.rte-menu-b) → trả về phần thân đó
  const menuBodyOf = (rng) => {
    if (!rng || !boxEl.contains(rng.commonAncestorContainer)) return null;
    const n = rng.commonAncestorContainer;
    const el = n.nodeType === 1 ? n : n.parentElement;
    const mb = el && el.closest ? el.closest('.rte-menu-b') : null;
    return mb && mb.closest('.adoc-rte') ? mb : null;
  };
  // Chèn ảnh: nếu con trỏ đang ở trong 1 menu → chèn ngay tại con trỏ, BÊN TRONG menu đó;
  // ngược lại thêm thành khối ảnh riêng như trước. rng = vùng con trỏ lúc bấm / dán / thả.
  async function addImages(files, rng = null) {
    const range = rng || savedRange;
    const target = range ? range.cloneRange() : null;
    const inMenu = menuBodyOf(target);
    const srcs = [];
    for (const f of files) {
      try { srcs.push(await shrinkImageToDataUrl(f)); } catch (_) {}
    }
    if (!srcs.length) return;
    if (inMenu && inMenu.isConnected) {
      const rte = inMenu.closest('.adoc-rte');
      const blk = blocks[+rte.dataset.bi];
      rte.focus();
      try { const sel = document.getSelection(); sel.removeAllRanges(); sel.addRange(target); } catch (_) {}
      // class đứng TRƯỚC src để dòng <img> không bị parseNoteMd tách thành khối ảnh riêng
      const html = srcs.map((src) => `<img class="rte-img" src="${src}">`).join('');
      try { document.execCommand('insertHTML', false, html); } catch (_) {}
      saveSel();
      if (blk) blk.value = HTML_MARK + rteHTML(rte);
      return;
    }
    for (const src of srcs) blocks.push({ type: 'image', src });
    draw();
  }
  const imgInput = body.querySelector('.adoc-img-input');
  body.querySelector('.adoc-add-img').addEventListener('click', () => imgInput.click());
  imgInput.addEventListener('change', (e) => { addImages([...e.target.files]); e.target.value = ''; });
  boxEl.addEventListener('paste', (e) => {
    const imgs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      const sel = document.getSelection();
      addImages(imgs, sel && sel.rangeCount ? sel.getRangeAt(0) : null);
    }
  });
  // ---- Kéo ảnh sẵn có: ảnh trong text/menu hoặc khối ảnh riêng → thả vào bất kỳ vị trí nào của ô text ----
  let dragImg = null;   // { el } ảnh nằm trong text  |  { block: index } khối ảnh riêng
  boxEl.addEventListener('dragstart', (e) => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    hideImgX();
    if (t.closest('.adoc-rte')) dragImg = { el: t };
    else if (t.classList.contains('adoc-edit-img')) {
      const rows = [...boxEl.querySelectorAll('.adoc-edit-row')];
      dragImg = { block: rows.indexOf(t.closest('.adoc-edit-row')) };
    } else return;
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', 'img'); } catch (_) {}
  });
  boxEl.addEventListener('dragend', () => { dragImg = null; });
  const dropImgAt = (e) => {
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
    const d = dragImg; dragImg = null;
    const n = r && r.commonAncestorContainer;
    const el = n && (n.nodeType === 1 ? n : n.parentElement);
    const rte = el && el.closest ? el.closest('.adoc-rte') : null;
    if (!rte || !d) return;
    const sync = (x) => { const b = blocks[+x.dataset.bi]; if (b) b.value = HTML_MARK + rteHTML(x); };
    if (d.el) {
      if (d.el.contains(n)) return;                 // thả lên chính nó
      const srcRte = d.el.closest('.adoc-rte');
      r.insertNode(d.el);                          // chuyển node: ra ngoài / vào menu / sang ô khác
      sync(rte); if (srcRte && srcRte !== rte) sync(srcRte);
      ensureTailAt(rte); if (srcRte && srcRte !== rte) ensureTailAt(srcRte);
    } else if (typeof d.block === 'number' && blocks[d.block]?.type === 'image') {
      const im = document.createElement('img');
      im.className = 'rte-img';
      im.src = blocks[d.block].src;
      r.insertNode(im);
      sync(rte); ensureTailAt(rte);
      // tất cả ô text đã được đồng bộ vào blocks → bỏ khối ảnh cũ rồi vẽ lại, giữ trạng thái gấp/mở menu
      boxEl.querySelectorAll('.adoc-rte').forEach(sync);
      menuOpen = grabMenuOpen();
      blocks.splice(d.block, 1);
      draw();
    }
  };

  // ---- Nút ✕ nổi trên ảnh (khi rê chuột vào ảnh trong text / menu) ----
  const imgX = document.createElement('button');
  imgX.type = 'button';
  imgX.className = 'rte-img-x hidden';
  imgX.textContent = '✕';
  imgX.title = 'Xoá ảnh';
  document.body.appendChild(imgX);
  let hoverImg = null;
  function hideImgX() { hoverImg = null; imgX.classList.add('hidden'); }
  boxEl.addEventListener('mouseover', (e) => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG' || !t.closest('.adoc-rte')) return;
    hoverImg = t;
    const r = t.getBoundingClientRect();
    imgX.style.left = Math.max(r.left + 4, r.right - 28) + 'px';
    imgX.style.top  = (r.top + 4) + 'px';
    imgX.classList.remove('hidden');
  });
  boxEl.addEventListener('mouseout', (e) => {
    if (e.target === hoverImg && e.relatedTarget !== imgX) hideImgX();
  });
  imgX.addEventListener('mouseleave', (e) => { if (e.relatedTarget !== hoverImg) hideImgX(); });
  imgX.addEventListener('mousedown', (e) => e.preventDefault());   // không làm mất con trỏ
  imgX.addEventListener('click', () => {
    const im = hoverImg; hideImgX();
    if (!im) return;
    const rte = im.closest('.adoc-rte');
    im.remove();
    if (rte) {
      const b = blocks[+rte.dataset.bi];
      if (b) b.value = HTML_MARK + rteHTML(rte);
      ensureTailAt(rte);
    }
  });
  const scrollHide = () => hideImgX();
  window.addEventListener('scroll', scrollHide, true);
  const prevCleanup = body.__cleanupRte;
  body.__cleanupRte = () => {
    prevCleanup && prevCleanup();
    window.removeEventListener('scroll', scrollHide, true);
    imgX.remove();
  };

  boxEl.addEventListener('dragover', (e) => { e.preventDefault(); });
  boxEl.addEventListener('drop', (e) => {
    if (dragImg) { e.preventDefault(); dropImgAt(e); return; }
    const imgs = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
      addImages(imgs, r);
    }
  });

  const blkEmpty = (b) => {
    if (b.type === 'image') return false;
    if (isRteHtml(b.value)) {
      const d = document.createElement('div');
      d.innerHTML = b.value.slice(HTML_MARK.length);
      return !(d.textContent || '').trim() && !d.querySelector('img');
    }
    return !b.value || !b.value.trim();
  };

  const buildCleanBlocks = () => blocks
    .filter((b) => !blkEmpty(b))
    .map((b) => (b.type === 'image'
      ? { type: 'image', src: b.src }
      : { type: 'text', value: isRteHtml(b.value) ? HTML_MARK + sanitizeHtml(b.value.slice(HTML_MARK.length)) : trimNL(b.value) }));

  // Lưu ngay nội dung hiện tại vào storage (không dựng lại danh sách, không rời trình soạn).
  // Dùng cho thao tác cần "ăn" luôn dù người dùng có Huỷ / list bị dựng lại — vd chèn link.
  const persistNote = async () => {
    if (isNew) return;               // note mới: để nút 💾 lo, tránh tạo note "ma" khi Huỷ
    syncActive();
    const quote = (quoteEl.value || '').trim();
    const title = (titleEl.value || '').trim();
    const clean = buildCleanBlocks();
    if (!clean.length && !quote && !title) return;
    await saveAndroidNote(r.docKey, r.id, clean, { ...r, quote, title });
    r.blocks = clean;
    r.text = blocksToText(clean);
    r.images = blocksToImages(clean);
    r.quote = quote;
    r.title = title;
    startSig = contentSig();          // coi như đã lưu → Huỷ không cảnh báo lại phần này
  };

  // trạng thái gấp/mở menu đang hiển thị trong editor → dùng khi quay về xem
  const grabMenuOpen = () => [...boxEl.querySelectorAll('.rte-menu-h')]
    .map((h) => (h.dataset.open === '0' ? '0' : '1'));

  body.querySelector('.adoc-cancel').addEventListener('click', () => {
    if (contentSig() !== startSig &&
        !window.confirm('Bạn có chắc chắn huỷ?\nThay đổi chưa lưu sẽ mất.')) return;
    const mo = grabMenuOpen();
    body.__cleanupRte?.();
    if (isNew) {
      body.closest('.adoc-item')?.remove();   // gỡ trình soạn trước khi dựng lại list
      renderAndroidDocs();
    } else {
      renderAdocView(body, r, mo);
    }
  });
  body.querySelector('.adoc-save').addEventListener('click', async (e) => {
    body.__cleanupRte?.();
    // Đồng bộ lại từ DOM: gấp/mở menu đổi bằng JS không bắn 'input' nên blocks có thể cũ
    boxEl.querySelectorAll('.adoc-rte').forEach((rte) => {
      const b = blocks[+rte.dataset.bi];
      if (b) b.value = HTML_MARK + rteHTML(rte);
    });
    const quote = (quoteEl.value || '').trim();
    const title = (titleEl.value || '').trim();
    const clean = buildCleanBlocks();
    if (!clean.length && !quote && !title) {
      const btn = e.currentTarget;
      btn.textContent = 'Cần nội dung, tiêu đề hoặc trích dẫn';
      setTimeout(() => (btn.textContent = '💾 Lưu'), 1600);
      return;
    }
    await saveAndroidNote(r.docKey, r.id, clean, { ...r, quote, title });
    adocPendingOpen = { docKey: r.docKey, id: String(r.id) };
    renderAndroidDocs();
  });
}

// Giữ lại nhóm và trích dẫn của ghi chú cũ khi chỉnh sửa.
async function saveAndroidNote(docKey, id, blocks, meta) {
  await updateAndroidNotes((docsNotes) => {
    const arr = docsNotes[docKey] ??= [];
    let note = arr.find((x) => x.id === String(id));
    if (!note) {
      note = { id: String(id), page: meta.page ?? 1, xr: meta.xr ?? 0.9, yr: meta.yr ?? 0.05 };
      arr.unshift(note);
      reindexOrd(arr);
    }
    note.quote = meta.quote || '';
    note.title = meta.title || '';
    note.blocks = blocks;
    note.text = blocksToText(blocks);
    note.images = blocksToImages(blocks);
    note.ts = Date.now();
    return true;
  });
}

// Mở / thu gọn tất cả ghi chú
$('adoc-toggle-all')?.addEventListener('click', (e) => {
  const items = [...document.querySelectorAll('#adoc-list .adoc-item')];
  const anyClosed = items.some((it) => !it.querySelector('.adoc-title.open'));
  items.forEach((it) => {
    const t = it.querySelector('.adoc-title');
    if (!t) return;
    const isOpen = t.classList.contains('open');
    if (anyClosed !== isOpen) t.click();
  });
  e.currentTarget.textContent = anyClosed ? '⊟' : '⊞';
  e.currentTarget.title = anyClosed ? 'Thu gọn tất cả' : 'Mở tất cả';
});

async function deleteAndroidNote(docKey, id) {
  await updateAndroidNotes((docsNotes, tombstones) => {
    const entries = docsNotes[docKey];
    const note = entries?.find((n) => n.id === String(id));
    if (!note) return false;
    tombstones[note.id] = Math.max(Date.now(), note.ts || 0);
    const kept = entries.filter((n) => n !== note);
    if (kept.length) {
      docsNotes[docKey] = kept;
      reindexOrd(kept);
    } else {
      delete docsNotes[docKey];
    }
    return true;
  });
}

async function chooseAndroidDocsFolder() {
  try {
    const folder = await window.showDirectoryPicker({ id: 'android-docs', mode: 'readwrite' });
    await navigator.locks.request('android-docs-notes', () =>
      androidDocsFolderEntry('readwrite', (store) => store.put(folder, 'androidDocsDir')));
    await refreshAndroidDocs({ seedFolder: true });
  } catch (error) {
    if (error.name !== 'AbortError') setAndroidDocsFolderNotice('Không mở được thư mục ghi chú.');
  }
}

$('adoc-folder').addEventListener('click', chooseAndroidDocsFolder);
$('adoc-empty-restore').addEventListener('click', chooseAndroidDocsFolder);
$('adoc-grant-btn').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const folder = await getAndroidDocsFolder();
    if (folder && (await folder.requestPermission({ mode: button.dataset.mode })) === 'granted') {
      await refreshAndroidDocs();
    }
  } catch (_) {
    setAndroidDocsFolderNotice('Không cấp được quyền. Bạn có thể chọn lại thư mục.');
  } finally {
    button.disabled = false;
  }
});
$('adoc-refresh').addEventListener('click', () => refreshAndroidDocs());
$('adoc-search').addEventListener('input', () => renderAndroidDocs());
$('adoc-add').addEventListener('click', () => {
  adocPendingNew = true;
  renderAndroidDocs();
});

// Link trong ghi chú → mở bằng tab Chrome mới (không điều hướng side panel).
// - Lúc xem: bấm thẳng vào link.
// - Lúc soạn (contenteditable): giữ Ctrl/Cmd rồi bấm (để bấm thường vẫn đặt được con trỏ mà sửa).
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || !a.closest('.adoc-content, .md-body, .adoc-quote, .adoc-rte')) return;
  const editing = a.closest('[contenteditable="true"], [contenteditable=""]');
  if (editing && !(e.metaKey || e.ctrlKey)) return;
  const href = a.getAttribute('href') || '';
  if (!/^https?:\/\//i.test(href)) return;
  e.preventDefault();
  try { chrome.tabs.create({ url: href }); } catch (_) { window.open(href, '_blank'); }
});

// ---------- Menu gấp/mở trong ghi chú ----------
// 1 menu = <div class="rte-menu">
//            <div class="rte-menu-h" data-open="1"><span class="rte-menu-tw">▾</span> Header</div>
//            <div class="rte-menu-b"> …người dùng tự gõ item ở đây… </div>
//          </div>
// data-open="0" trên header → CSS ẩn .rte-menu-b (gấp lại).
// Icon .rte-menu-tw được chèn lúc hiển thị, KHÔNG lưu vào nội dung.
function decorateMenus(scope) {
  if (!scope) return;
  scope.querySelectorAll('.rte-menu-h').forEach((h) => {
    if (!h.dataset.open) h.dataset.open = '1';
    if (!h.querySelector('.rte-menu-tw')) {
      const tw = document.createElement('span');
      tw.className = 'rte-menu-tw';
      tw.setAttribute('contenteditable', 'false');
      tw.title = 'Gấp / mở';
      tw.addEventListener('mousedown', (e) => e.preventDefault());
      h.insertBefore(tw, h.firstChild);
    }
  });
}
// Bấm icon ▾ → gấp/mở. Lúc XEM: bấm cả header cũng được. (CSS lo phần ẩn/hiện body.)
document.addEventListener('click', (e) => {
  const tw = e.target.closest?.('.rte-menu-tw');
  let head = tw ? tw.closest('.rte-menu-h') : null;
  if (!head) {
    // bấm vào link trong header → để link tự mở, không gấp/mở
    if (e.target.closest?.('a[href]')) return;
    const h = e.target.closest?.('.rte-menu-h');
    if (h && h.closest('.adoc-content, .md-body, .adoc-quote') &&
        !h.closest('[contenteditable="true"], [contenteditable=""]')) head = h;
  }
  if (!head) return;
  e.preventDefault();
  head.dataset.open = head.dataset.open === '0' ? '1' : '0';
});

let adocFocusTimer;
function refreshAndroidDocsOnReturn() {
  if (activeTabId !== 'androiddocs' || document.visibilityState === 'hidden') return;
  clearTimeout(adocFocusTimer);
  adocFocusTimer = setTimeout(() => {
    if (activeTabId === 'androiddocs' && !$('adoc-list').querySelector('.adoc-rte')) refreshAndroidDocs();
  }, 300);
}
window.addEventListener('focus', refreshAndroidDocsOnReturn);
document.addEventListener('visibilitychange', refreshAndroidDocsOnReturn);
