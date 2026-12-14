/* /pluma · Editor: el documento, sus órdenes de formato, deshacer y pegar.
   El texto vive en un contenteditable (#doc). Deshacer es propio: el del navegador se pierde con los cambios
   que hacemos por código (tablas, imágenes, páginas), y así funciona igual en el iPhone y en el Mac. */
const ed = $('#doc');
try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch(e){}

const BLOCKS = 'P,H1,H2,H3,H4,BLOCKQUOTE,PRE,UL,OL,LI,TABLE,HR,DIV,TD,TH,TR,TBODY,THEAD';
const isBlock = n => n && n.nodeType === 1 && BLOCKS.split(',').includes(n.nodeName);
const SIZES = [8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 40, 48, 60, 72];
const FONTS = [
  ['Arial', 'Arial, "Liberation Sans", Helvetica, sans-serif'],
  ['Calibri', 'Calibri, Carlito, "Segoe UI", Arial, sans-serif'],
  ['Georgia', 'Georgia, "Times New Roman", serif'],
  ['Times New Roman', '"Times New Roman", "Liberation Serif", Times, serif'],
  ['Verdana', 'Verdana, Geneva, sans-serif'],
  ['Courier New', '"Courier New", "Liberation Mono", Courier, monospace'],
  ['Figtree', 'Figtree, ui-sans-serif, sans-serif'],
];
const STYLES = [
  ['p', 'Texto normal', 'font-size:15.5px'],
  ['title', 'Título', 'font-size:24px;font-weight:400'],
  ['subtitle', 'Subtítulo', 'font-size:17px;color:#666'],
  ['h1', 'Título 1', 'font-size:21px;font-weight:700'],
  ['h2', 'Título 2', 'font-size:18px;font-weight:700'],
  ['h3', 'Título 3', 'font-size:16px;font-weight:700'],
  ['blockquote', 'Cita', 'font-style:italic;color:#555'],
  ['pre', 'Código', 'font-family:"Courier New",monospace;font-size:14px'],
];

const Ed = {
  range: null,        // la última selección dentro del documento
  pending: null,      // tamaño de letra elegido sin texto seleccionado: se aplica a lo próximo que escribas
  onChange: [],       // archivo.js, paginas.js… se apuntan aquí

  /* ---------- Selección ---------- */
  sel(){ const s = getSelection(); return s.rangeCount && ed.contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null; },
  focus(){
    if (document.activeElement !== ed) ed.focus({ preventScroll: true });
    if (this.range && !this.sel()){ const s = getSelection(); s.removeAllRanges(); s.addRange(this.range); }
  },
  /* Los bloques (párrafos, títulos, elementos de lista…) que toca la selección */
  blocks(r = this.sel() || this.range){
    if (!r) return [];
    const blk = n => { while (n && n !== ed){ if (n.nodeType === 1 && /^(P|H1|H2|H3|H4|LI|BLOCKQUOTE|PRE)$/.test(n.nodeName) && !(n.nodeName === 'BLOCKQUOTE' && n.querySelector('p'))) return n; n = n.parentNode; } return null; };
    const a = blk(r.startContainer), b = blk(r.endContainer);
    if (!a) return [];
    if (a === b || !b) return [a];
    const out = [], w = document.createTreeWalker(ed, NodeFilter.SHOW_ELEMENT);
    w.currentNode = a; let n = a, inside = true;
    out.push(a);
    while ((n = w.nextNode())){
      if (/^(P|H1|H2|H3|H4|LI|PRE)$/.test(n.nodeName) && r.intersectsNode(n) && !out.some(o => o.contains(n))) out.push(n);
      if (n === b) break;
    }
    return out;
  },
  /* Ruta de un punto (índices de hijos desde #doc): sirve para volver al mismo sitio después de deshacer */
  path(node, off){ const p = []; while (node && node !== ed){ p.unshift([...node.parentNode.childNodes].indexOf(node)); node = node.parentNode; } return node ? { p, off } : null; },
  unpath(x){
    if (!x) return null; let n = ed;
    for (const i of x.p){ const c = n.childNodes[Math.min(i, n.childNodes.length - 1)]; if (!c) break; n = c; }
    const max = n.nodeType === 3 ? n.length : n.childNodes.length;
    return [n, Math.min(x.off, max)];
  },
  selState(){ const r = this.sel() || this.range; return r ? { a: this.path(r.startContainer, r.startOffset), b: this.path(r.endContainer, r.endOffset) } : null; },
  setSelState(st){
    if (!st) return;
    try { const a = this.unpath(st.a), b = this.unpath(st.b) || a; if (!a) return;
      const r = document.createRange(); r.setStart(...a); r.setEnd(...b);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.range = r.cloneRange(); } catch(e){}
  },

  /* ---------- Cambios ---------- */
  changed(kind = 'cmd'){
    normalizeTop();
    Hist.record(kind);
    this.onChange.forEach(f => f(kind));
    scheduleUI();
  },

  /* ---------- Órdenes ---------- */
  exec(cmd, val = null){
    this.focus();
    if (cmd === 'undo') return Hist.undo();
    if (cmd === 'redo') return Hist.redo();
    if (cmd === 'bigger' || cmd === 'smaller') return this.stepSize(cmd === 'bigger' ? 1 : -1);
    if (cmd === 'clear'){ document.execCommand('removeFormat'); document.execCommand('unlink'); this.pending = null; return; }
    if (cmd === 'insertUnorderedList' || cmd === 'insertOrderedList') return Listas.toggle(cmd === 'insertOrderedList' ? 'OL' : 'UL');
    if (/^(indent|outdent)$/.test(cmd)) return this.inList() ? Listas.shift(cmd === 'indent' ? 1 : -1) : this.indentBlocks(cmd === 'indent' ? 1 : -1);
    document.execCommand('styleWithCSS', false, /Color$/.test(cmd) || cmd === 'fontName');
    document.execCommand(cmd, false, val);
    if (/^justify/.test(cmd)) this.blocks().forEach(b => { if (b.getAttribute('align')){ b.style.textAlign = b.getAttribute('align'); b.removeAttribute('align'); } });
  },
  inList(){ const r = this.sel() || this.range; let n = r?.startContainer; while (n && n !== ed){ if (n.nodeName === 'LI') return true; n = n.parentNode; } return false; },
  /* Sangría de párrafos que no son lista: margen izquierdo de 1,25 cm, como en Word */
  indentBlocks(d){
    const bs = this.blocks(); if (!bs.length) return;
    bs.forEach(b => { const cur = parseFloat(b.style.marginLeft) || 0; const v = Math.max(0, cur + d * 36); b.style.marginLeft = v ? v + 'pt' : ''; if (!b.getAttribute('style')) b.removeAttribute('style'); });
    this.changed();
  },
  setBlock(kind){
    this.focus();
    const tag = kind === 'title' || kind === 'subtitle' ? 'p' : kind;
    document.execCommand('formatBlock', false, '<' + tag + '>');
    this.blocks().forEach(b => {
      b.classList.remove('title', 'subtitle');
      if (tag !== kind) b.classList.add(kind);
      if (!b.className) b.removeAttribute('class');
    });
    this.changed();
  },
  setFont(css){ this.focus(); document.execCommand('styleWithCSS', false, true); document.execCommand('fontName', false, css); },
  /* Tamaño de letra en puntos. Con texto elegido lo envuelve; sin selección, se aplica a lo próximo que escribas */
  setSize(pt){
    this.focus();
    const r = this.sel(); if (!r) return;
    if (r.collapsed){ this.pending = { size: pt + 'pt', at: this.path(r.startContainer, r.startOffset) }; scheduleUI(); return; }
    document.execCommand('styleWithCSS', false, false);
    this.busy = true; try { document.execCommand('fontSize', false, '7'); } finally { this.busy = false; }
    const made = [];
    $$('font[size="7"]', ed).forEach(f => {
      const sp = document.createElement('span'); sp.style.fontSize = pt + 'pt';
      if (f.getAttribute('style')) sp.style.cssText += ';' + f.getAttribute('style');
      sp.style.fontSize = pt + 'pt';
      sp.append(...f.childNodes); f.replaceWith(sp);
      sp.querySelectorAll('[style]').forEach(x => { x.style.fontSize = ''; if (!x.getAttribute('style')) x.removeAttribute('style'); if (x.nodeName === 'SPAN' && !x.attributes.length) x.replaceWith(...x.childNodes); });
      made.push(sp);
    });
    // Chrome a veces pone font-size: xxx-large en vez de <font size=7>
    $$('span[style*="xxx-large"],span[style*="-webkit-xxx-large"]', ed).forEach(sp => { sp.style.fontSize = pt + 'pt'; made.push(sp); });
    if (made.length){
      const nr = document.createRange(); nr.setStart(made[0], 0); const last = made[made.length - 1]; nr.setEnd(last, last.childNodes.length);
      const s = getSelection(); s.removeAllRanges(); s.addRange(nr); this.range = nr.cloneRange();
    }
    this.changed();
  },
  stepSize(d){
    const cur = this.pending?.size ? parseFloat(this.pending.size) : curSize();
    const next = d > 0 ? (SIZES.find(s => s > cur + 0.01) || 96) : ([...SIZES].reverse().find(s => s < cur - 0.01) || 6);
    this.setSize(next);
  },
  setLineHeight(v){ const bs = this.blocks(); bs.forEach(b => { b.style.lineHeight = v === '1.15' ? '' : v; if (!b.getAttribute('style')) b.removeAttribute('style'); }); this.changed(); },
  toggleSpaceAfter(){
    const bs = this.blocks(); if (!bs.length) return;
    const has = parseFloat(getComputedStyle(bs[0]).marginBottom) > 1;
    bs.forEach(b => { b.style.marginBottom = has ? '0' : ''; if (!b.getAttribute('style')) b.removeAttribute('style'); });
    this.changed();
  },
  /* Insertar HTML ya limpio donde está el cursor */
  insertHTML(html){ this.focus(); document.execCommand('insertHTML', false, html); },
};


/* ---------- Listas propias ----------
   Los navegadores las hacen distintas (Chrome mete la lista dentro del párrafo), así que aquí se hacen a mano:
   viñetas y números que se ponen y se quitan, Tab para bajar un nivel, Intro en vacío para salir. */
const Listas = {
  /* guardar y recuperar la selección aunque los párrafos cambien de etiqueta */
  mark(){ const r = Ed.sel() || Ed.range; if (!r) return null; return { a: [r.startContainer, r.startOffset], b: [r.endContainer, r.endOffset] }; },
  remap: new Map(),
  restore(m){
    if (!m) return;
    const fix = ([n, o]) => { while (this.remap.has(n)) n = this.remap.get(n); return [n, Math.min(o, n.nodeType === 3 ? n.length : n.childNodes.length)]; };
    try { const r = document.createRange(); r.setStart(...fix(m.a)); r.setEnd(...fix(m.b)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); Ed.range = r.cloneRange(); } catch(e){}
    this.remap.clear();
  },
  retag(el, tag){
    const n = document.createElement(tag);
    [...el.attributes].forEach(a => { if (a.name === 'style' || a.name === 'class' && tag === 'P') n.setAttribute(a.name, a.value); });
    n.append(...el.childNodes); el.replaceWith(n); this.remap.set(el, n);
    return n;
  },
  items(){ return Ed.blocks().map(b => b.nodeName === 'LI' ? b : b.closest('li') && ed.contains(b.closest('li')) && b.parentNode.nodeName === 'LI' ? b.parentNode : b).filter((b, i, a) => a.indexOf(b) === i); },
  type(){ const n = curNode(); const li = n && n.closest('li'); return li && ed.contains(li) ? li.parentNode.nodeName : null; },
  toggle(type){
    const m = this.mark(), its = this.items(); if (!its.length) return;
    const allSame = its.every(b => b.nodeName === 'LI' && b.parentNode.nodeName === type);
    if (allSame){ its.forEach(li => this.unlist(li)); }
    else {
      let cur = null;
      its.forEach(b => {
        if (b.nodeName === 'LI'){ if (b.parentNode.nodeName !== type) this.retag(b.parentNode, type); cur = null; return; }
        if (b.parentNode.nodeName === 'TD' || b.parentNode.nodeName === 'TH' || b.parentNode === ed || b.parentNode.nodeName === 'BLOCKQUOTE'){
          const prev = b.previousElementSibling;
          if (!cur){ cur = prev && prev.nodeName === type ? prev : document.createElement(type); if (cur !== prev) b.before(cur); }
          const li = this.retag(b, 'LI'); if (/^H[1-4]$/.test(b.nodeName)){ /* el título pasa a texto normal en la lista */ }
          cur.append(li);
          const next = cur.nextElementSibling; if (next && next.nodeName === type && b === its[its.length - 1]){ cur.append(...next.childNodes); next.remove(); }
        }
      });
    }
    this.restore(m); Ed.changed();
  },
  /* sacar un elemento de su lista (partiéndola si hace falta) */
  unlist(li){
    const U = li.parentNode, rest = [];
    for (let n = li.nextSibling; n; n = n.nextSibling) rest.push(n);
    const subs = [...li.children].filter(c => c.nodeName === 'UL' || c.nodeName === 'OL');
    subs.forEach(x => x.remove());
    const p = this.retag(li, 'P');
    U.after(p);
    let tail = p; subs.forEach(x => { tail.after(x); tail = x; });
    if (rest.length){ const after = document.createElement(U.nodeName); [...U.attributes].forEach(a => after.setAttribute(a.name, a.value)); after.append(...rest); tail.after(after); }
    if (!U.children.length) U.remove();
    if (!p.firstChild) p.innerHTML = '<br>';
    p.removeAttribute('class');
    return p;
  },
  shift(d){
    const m = this.mark(), its = this.items().filter(b => b.nodeName === 'LI');
    if (!its.length) return;
    if (d > 0){
      its.forEach(li => {
        const prev = li.previousElementSibling; if (!prev || prev.nodeName !== 'LI') return;
        let sub = [...prev.children].reverse().find(c => c.nodeName === 'UL' || c.nodeName === 'OL');
        if (!sub){ sub = document.createElement(li.parentNode.nodeName); prev.append(sub); }
        sub.append(li);
      });
    } else {
      [...its].reverse().forEach(li => {
        const U = li.parentNode, PL = U.parentNode;
        if (PL.nodeName !== 'LI'){ this.unlist(li); return; }
        // los que van detrás pasan a colgar de este
        const rest = []; let n = li.nextElementSibling; while (n){ rest.push(n); n = n.nextElementSibling; }
        if (rest.length){ let sub = [...li.children].find(c => c.nodeName === U.nodeName); if (!sub){ sub = document.createElement(U.nodeName); li.append(sub); } rest.forEach(r => sub.append(r)); }
        PL.after(li); if (!U.children.length) U.remove();
      });
    }
    this.restore(m); Ed.changed();
  },
};

/* ---------- Seguir la selección ---------- */
document.addEventListener('selectionchange', () => {
  const r = Ed.sel();
  if (r){
    Ed.range = r.cloneRange();
    if (Ed.pending && Ed.pending.at){ const p = Ed.path(r.startContainer, r.startOffset); if (!r.collapsed || JSON.stringify(p) !== JSON.stringify(Ed.pending.at)) Ed.pending = null; }
  }
  scheduleUI();
});

/* El párrafo de arriba del todo: nunca texto suelto en #doc */
function normalizeTop(){
  const loose = [...ed.childNodes].filter(n => (n.nodeType === 3 && n.data.length) || (n.nodeType === 1 && !isBlock(n) && n.nodeName !== 'FIGURE'));
  [...ed.childNodes].forEach(n => { if (n.nodeType === 3 && !n.data.length) n.remove(); else if (n.nodeType === 8) n.remove(); });
  if (loose.length){
    const st = Ed.selState();
    let p = null;
    [...ed.childNodes].forEach(n => {
      const inl = (n.nodeType === 3) || (n.nodeType === 1 && !isBlock(n));
      if (inl){ if (n.nodeName === 'BR' && !p){ const q = document.createElement('p'); n.before(q); q.append(n); return; } if (!p){ p = document.createElement('p'); n.before(p); } p.append(n); }
      else p = null;
    });
    Ed.setSelState(st);
  }
  $$(':scope > div:not([class])', ed).forEach(d => { if (![...d.children].some(isBlock)){ const p = document.createElement('p'); [...d.attributes].forEach(a => p.setAttribute(a.name, a.value)); const st = Ed.selState(); p.append(...d.childNodes); d.replaceWith(p); Ed.setSelState(st); } });
  if (!ed.firstElementChild){ ed.innerHTML = '<p><br></p>'; const r = document.createRange(); r.setStart(ed.firstChild, 0); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
}

/* ---------- Deshacer propio ---------- */
const Hist = {
  stack: [], i: -1, last: { kind: '', at: 0 },
  reset(){ this.stack = [{ html: ed.innerHTML, sel: null }]; this.i = 0; this.last = { kind: '', at: 0 }; ui(); },
  record(kind){
    const st = { html: ed.innerHTML, sel: Ed.selState() };
    const typing = /^(insertText|insertCompositionText|deleteContentBackward|deleteContentForward|insertReplacementText)$/.test(kind);
    const grp = typing ? (kind.startsWith('delete') ? 'del' : 'ins') : '';
    const now = Date.now();
    if (grp && this.last.kind === grp && now - this.last.at < 1500 && this.i === this.stack.length - 1 && this.i > 0){
      this.stack[this.i] = st;
    } else {
      if (this.stack[this.i] && this.stack[this.i].html === st.html) { this.stack[this.i].sel = st.sel; return; }
      this.stack.length = this.i + 1; this.stack.push(st); this.i++;
      if (this.stack.length > 300){ this.stack.shift(); this.i--; }
    }
    this.last = { kind: grp, at: now };
  },
  /* La palabra en curso se cierra si mueves el cursor a otro sitio */
  breakGroup(){ this.last.kind = ''; },
  go(d){
    const j = this.i + d; if (j < 0 || j >= this.stack.length) return false;
    this.i = j; const st = this.stack[j];
    ed.innerHTML = st.html;
    // la selección del estado al que vuelves; si era el de antes, la del cambio que deshaces
    Ed.setSelState(d < 0 ? (this.stack[j + 1]?.sel && st.sel ? st.sel : this.stack[j + 1]?.sel || st.sel) : st.sel);
    this.last.kind = '';
    Ed.onChange.forEach(f => f('history'));
    scheduleUI();
    return true;
  },
  undo(){ if (!this.go(-1)) toast('No hay nada que deshacer.'); },
  redo(){ if (!this.go(1)) toast('No hay nada que rehacer.'); },
};

ed.addEventListener('beforeinput', e => {
  if (e.inputType === 'historyUndo'){ e.preventDefault(); Hist.undo(); return; }
  if (e.inputType === 'historyRedo'){ e.preventDefault(); Hist.redo(); return; }
  // Tamaño elegido sin selección: lo próximo que escribes va dentro de un trozo con ese tamaño
  if (Ed.pending && e.inputType === 'insertText' && e.data){
    e.preventDefault();
    const r = Ed.sel(); if (!r) return;
    const sp = document.createElement('span'); sp.style.fontSize = Ed.pending.size; sp.textContent = e.data;
    r.deleteContents(); r.insertNode(sp);
    const nr = document.createRange(); nr.setStart(sp.firstChild, sp.firstChild.length); nr.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(nr);
    Ed.pending = null; Ed.changed('insertText');
  }
});
ed.addEventListener('input', e => { if (!Ed.busy) Ed.changed(e.inputType || 'cmd'); });
ed.addEventListener('pointerdown', () => Hist.breakGroup());

/* ---------- Pegar y soltar: siempre limpio ---------- */
ed.addEventListener('paste', e => {
  const dt = e.clipboardData; if (!dt) return;
  const imgs = [...dt.files].filter(f => f.type.startsWith('image/'));
  const html = dt.getData('text/html'), text = dt.getData('text/plain');
  e.preventDefault();
  if (imgs.length && !html){ imgs.forEach(f => Insertar.imageFile(f)); return; }
  if (html){ Ed.insertHTML(sanitize(html, { paste: true })); return; }
  if (text){
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (lines.length === 1) document.execCommand('insertText', false, text);
    else Ed.insertHTML(lines.map(l => `<p>${l ? esc(l) : '<br>'}</p>`).join(''));
  }
});
ed.addEventListener('drop', e => {
  const imgs = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
  if (imgs.length){
    e.preventDefault();
    const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (pos){ const s = getSelection(); s.removeAllRanges(); s.addRange(pos); Ed.range = pos; }
    imgs.forEach(f => Insertar.imageFile(f));
  }
});

/* ---------- Limpiar HTML de fuera (pegar, abrir archivos) ----------
   Solo deja lo que /pluma sabe guardar: nada de scripts, clases raras ni atributos de eventos. */
const OK_TAGS = new Set('P H1 H2 H3 H4 BLOCKQUOTE PRE UL OL LI TABLE THEAD TBODY TFOOT TR TD TH COLGROUP COL B STRONG I EM U S DEL STRIKE SUB SUP A SPAN BR IMG HR CODE MARK'.split(' '));
const MAP_TAGS = { H5: 'H4', H6: 'H4', DIV: 'P', SECTION: 'P', ARTICLE: 'P', HEADER: 'P', FOOTER: 'P', MAIN: 'P', ASIDE: 'P', NAV: 'P', DT: 'P', DD: 'P', FIGURE: 'P', FIGCAPTION: 'P', CENTER: 'P', INS: 'U', FONT: 'SPAN', BIG: 'SPAN', SMALL: 'SPAN', TT: 'CODE', KBD: 'CODE', LABEL: 'SPAN', ABBR: 'SPAN', CITE: 'I', Q: 'SPAN', DL: 'P' };
const OK_STYLE = ['color', 'background-color', 'font-size', 'font-family', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align', 'line-height', 'margin-left', 'margin-bottom', 'width', 'vertical-align', 'text-indent'];
const DROP_TAGS = new Set('SCRIPT STYLE META LINK TITLE HEAD IFRAME OBJECT EMBED NOSCRIPT TEMPLATE SVG MATH CANVAS VIDEO AUDIO INPUT BUTTON SELECT TEXTAREA FORM'.split(' '));
function sanitize(html, opt = {}){
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const root = doc.body;
  const fix = el => {
    for (const n of [...el.childNodes]){
      if (n.nodeType === 8){ n.remove(); continue; }
      if (n.nodeType === 3){
        if (opt.paste && !n.parentElement.closest('pre')) n.data = n.data.replace(/[\t\n\r ]+/g, ' ');
        continue;
      }
      if (n.nodeType !== 1){ n.remove(); continue; }
      let tag = n.nodeName;
      if (DROP_TAGS.has(tag)){ n.remove(); continue; }
      // Google Docs envuelve todo en <b style="font-weight:normal">
      if ((tag === 'B' || tag === 'STRONG') && /font-weight\s*:\s*(normal|400)/.test(n.getAttribute('style') || '')) tag = 'SPAN';
      if (MAP_TAGS[tag]) tag = MAP_TAGS[tag];
      if (!OK_TAGS.has(tag)){ fix(n); n.replaceWith(...n.childNodes); continue; }
      let m = n;
      if (tag !== n.nodeName){ m = doc.createElement(tag); m.append(...n.childNodes); n.replaceWith(m); }
      // atributos
      const style = n.getAttribute('style') || '', href = n.getAttribute('href'), src = n.getAttribute('src'), cls = n.getAttribute('class') || '';
      const colspan = n.getAttribute('colspan'), rowspan = n.getAttribute('rowspan'), align = n.getAttribute('align'), size = n.getAttribute('size'), face = n.getAttribute('face'), color = n.getAttribute('color'), width = n.getAttribute('width');
      [...m.attributes].forEach(a => m.removeAttribute(a.name));
      const st = {};
      style.split(';').forEach(d => { const i = d.indexOf(':'); if (i < 0) return; const k = d.slice(0, i).trim().toLowerCase(), v = d.slice(i + 1).trim(); if (OK_STYLE.includes(k) && v && !/url\(|expression|javascript/i.test(v)) st[k] = v; });
      if (n.nodeName === 'FONT'){ if (face) st['font-family'] = face; if (color) st.color = color; if (size){ const s = { 1: '8pt', 2: '10pt', 3: '12pt', 4: '14pt', 5: '18pt', 6: '24pt', 7: '36pt' }[size]; if (s) st['font-size'] = s; } }
      if (n.nodeName === 'CENTER') st['text-align'] = 'center';
      if (align && /^(left|right|center|justify)$/i.test(align) && !/^(IMG|TABLE)$/.test(tag)) st['text-align'] = align.toLowerCase();
      if (st['background-color'] && /^(transparent|rgba\(0, 0, 0, 0\)|white|#fff(fff)?|rgb\(255, 255, 255\))$/i.test(st['background-color']) && opt.paste) delete st['background-color'];
      if (st.color && opt.paste && /^(black|#000(000)?|rgb\(0, 0, 0\)|windowtext)$/i.test(st.color)) delete st.color;
      if (opt.paste){ delete st['line-height']; delete st['margin-bottom']; if (st['font-weight'] && /^(normal|400)$/.test(st['font-weight'])) delete st['font-weight']; if (st['font-style'] === 'normal') delete st['font-style']; if (st['vertical-align'] === 'baseline') delete st['vertical-align']; if (/^(none)$/.test(st['text-decoration'] || '')) delete st['text-decoration']; }
      if (st['font-weight'] && /^(bold|[6-9]00)$/.test(st['font-weight'])) st['font-weight'] = 'bold';
      if (tag !== 'IMG' && tag !== 'TD' && tag !== 'TH' && tag !== 'COL') delete st.width;
      if (tag === 'IMG' && width && !st.width) st.width = /%$/.test(width) ? width : width + 'px';
      const css = Object.entries(st).map(([k, v]) => `${k}:${v}`).join(';');
      if (css) m.setAttribute('style', css);
      if (tag === 'A' && href && /^(https?:|mailto:|tel:|#)/i.test(href.trim())) m.setAttribute('href', href.trim());
      if (tag === 'IMG'){ if (src && /^(data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml);|https?:|blob:)/i.test(src)) m.setAttribute('src', src); else { m.remove(); continue; } m.setAttribute('alt', n.getAttribute('alt') || ''); }
      if ((tag === 'TD' || tag === 'TH')){ if (colspan > 1) m.setAttribute('colspan', colspan); if (rowspan > 1) m.setAttribute('rowspan', rowspan); }
      if (tag === 'HR' && /\bsalto\b/.test(cls)) m.className = 'salto';
      if (tag === 'P' && /\b(title|subtitle)\b/.test(cls)) m.className = cls.match(/\b(title|subtitle)\b/)[1];
      if (tag === 'SPAN' && !m.attributes.length){ fix(m); m.replaceWith(...m.childNodes); continue; }
      fix(m);
    }
  };
  fix(root);
  // Un párrafo dentro de otro no existe: se sacan
  $$('p p, h1 p, h2 p, h3 p, h4 p', root).forEach(p => { p.replaceWith(...p.childNodes, doc.createElement('br')); });
  $$('p', root).forEach(p => { if ([...p.children].some(c => /^(P|UL|OL|TABLE|BLOCKQUOTE|PRE|H1|H2|H3|H4)$/.test(c.nodeName))){ p.replaceWith(...p.childNodes); } });
  // Entre bloques no se deja espacio suelto (con pre-wrap se vería)
  const trimWs = el => [...el.childNodes].forEach(n => { if (n.nodeType === 3 && !n.data.trim() && (isBlock(n.previousSibling) || isBlock(n.nextSibling) || !n.previousSibling || !n.nextSibling) && /^(BODY|UL|OL|TABLE|TBODY|THEAD|TR|BLOCKQUOTE|TD|TH|LI)$/.test(el.nodeName) && (el.nodeName !== 'TD' && el.nodeName !== 'TH' && el.nodeName !== 'LI' || isBlock(n.previousSibling) || isBlock(n.nextSibling))) n.remove(); else if (n.nodeType === 1) trimWs(n); });
  trimWs(root);
  $$('ul > :not(li), ol > :not(li)', root).forEach(x => { if (x.nodeName !== 'UL' && x.nodeName !== 'OL'){ const li = doc.createElement('li'); x.replaceWith(li); li.append(x); } });
  $$('p:empty, h1:empty, h2:empty, h3:empty, h4:empty, li:empty, td:empty, th:empty', root).forEach(p => p.append(doc.createElement('br')));
  return root.innerHTML;
}

/* ---------- Teclas dentro del documento ---------- */
ed.addEventListener('keydown', e => {
  if (e.key === 'Tab' && !isMod(e) && !e.altKey){
    if (Insertar.cell()){ e.preventDefault(); Insertar.tab(e.shiftKey ? -1 : 1); return; }
    e.preventDefault();
    if (Ed.inList() || e.shiftKey) Ed.exec(e.shiftKey ? 'outdent' : 'indent');
    else document.execCommand('insertText', false, '\t');
    return;
  }
  // Intro al final de un título: el siguiente es texto normal (Chrome a veces repite el título)
  if (e.key === 'Enter' && !e.shiftKey && !isMod(e)){
    const r = Ed.sel(); const b = Ed.blocks(r)[0];
    if (r && r.collapsed && b && (/^(H[1-4])$/.test(b.nodeName) || /\b(title|subtitle)\b/.test(b.className))){
      const end = document.createRange(); end.selectNodeContents(b); end.setStart(r.endContainer, r.endOffset);
      if (!end.toString().length){
        e.preventDefault();
        const p = document.createElement('p'); p.innerHTML = '<br>'; b.after(p);
        const nr = document.createRange(); nr.setStart(p, 0); const s = getSelection(); s.removeAllRanges(); s.addRange(nr);
        Ed.changed();
      }
    }
  }
  // Listas: Intro en un elemento vacío o Retroceso al principio → sube un nivel o sale de la lista
  if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Backspace'){
    const r = Ed.sel(), n = r && r.collapsed && (r.startContainer.nodeType === 3 ? r.startContainer.parentNode : r.startContainer);
    const li = n && n.closest && n.closest('li');
    if (li && ed.contains(li)){
      const own = document.createRange(); own.selectNodeContents(li); own.setEnd(r.startContainer, r.startOffset);
      const head = own.cloneContents(); head.querySelectorAll('ul,ol').forEach(x => x.remove());
      const atStart = !head.textContent.length && !head.querySelector('img');
      const txt = [...li.childNodes].filter(c => c.nodeName !== 'UL' && c.nodeName !== 'OL').map(c => c.textContent).join('');
      if ((e.key === 'Enter' && !txt.length && !li.querySelector('img')) || (e.key === 'Backspace' && atStart)){
        e.preventDefault(); Listas.shift(-1); return;
      }
    }
  }
  // Borrar justo detrás de un salto de página: se quita el salto
  if (e.key === 'Backspace'){
    const r = Ed.sel(); const b = Ed.blocks(r)[0];
    if (r && r.collapsed && b && b.previousElementSibling?.matches('hr.salto')){
      const pre = document.createRange(); pre.selectNodeContents(b); pre.setEnd(r.startContainer, r.startOffset);
      if (!pre.toString().length && !pre.cloneContents().querySelector('img')){ e.preventDefault(); b.previousElementSibling.remove(); Ed.changed(); }
    }
  }
});

/* ---------- La barra de formato, al día con lo que tienes elegido ---------- */
let uiQueued = false;
function scheduleUI(){ if (!uiQueued){ uiQueued = true; requestAnimationFrame(() => { uiQueued = false; ui(); }); } }
function curNode(){ const r = Ed.sel() || Ed.range; if (!r) return null; let n = r.startContainer; if (n.nodeType === 3) n = n.parentNode; else if (n.childNodes[r.startOffset] && n.childNodes[r.startOffset].nodeType === 1 && !isBlock(n.childNodes[r.startOffset])) n = n.childNodes[r.startOffset]; return ed.contains(n) ? n : null; }
function curSize(){ const n = curNode(); if (!n) return 11; return Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75 * 2) / 2; }
function curFont(){
  const n = curNode(); if (!n) return 'Arial';
  const ff = getComputedStyle(n).fontFamily.split(',')[0].replace(/["']/g, '').trim();
  const hit = FONTS.find(f => f[0].toLowerCase() === ff.toLowerCase() || f[1].split(',')[0].replace(/["']/g, '').trim().toLowerCase() === ff.toLowerCase());
  return hit ? hit[0] : ff;
}
function curStyle(){
  let n = curNode();
  while (n && n !== ed){
    if (n.nodeName === 'P') return n.classList.contains('title') ? 'title' : n.classList.contains('subtitle') ? 'subtitle' : 'p';
    if (/^(H1|H2|H3|H4|BLOCKQUOTE|PRE)$/.test(n.nodeName)) return n.nodeName.toLowerCase();
    n = n.parentNode;
  }
  return 'p';
}
function curAlign(){ const n = curNode(); if (!n) return 'left'; let b = n; while (b && b !== ed && !/^(P|H1|H2|H3|H4|LI|BLOCKQUOTE|PRE|TD|TH)$/.test(b.nodeName)) b = b.parentNode; const a = b && b !== ed ? getComputedStyle(b).textAlign : 'left'; return /center/.test(a) ? 'center' : /right|end/.test(a) ? 'right' : /justify/.test(a) ? 'justify' : 'left'; }
const ALIGN_IC = { left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10', justify: 'M4 6h16M4 10h16M4 14h16M4 18h16' };
function ui(){
  const lt = Listas.type();
  $$('#toolbar [data-cmd][aria-pressed]').forEach(b => { let on = false; const c = b.dataset.cmd;
    if (c === 'insertUnorderedList') on = lt === 'UL'; else if (c === 'insertOrderedList') on = lt === 'OL'; else try { on = document.queryCommandState(c); } catch(e){}
    b.setAttribute('aria-pressed', String(!!on && !!Ed.range)); });
  const st = curStyle(); $('#styleLbl').textContent = (STYLES.find(s => s[0] === st) || STYLES[0])[1];
  $('#fontLbl').textContent = curFont();
  $('#sizeLbl').textContent = String(Ed.pending?.size ? parseFloat(Ed.pending.size) : curSize()).replace('.', ',');
  $('#alignIc').innerHTML = `<path d="${ALIGN_IC[curAlign()]}"/>`;
  const n = curNode(); if (n){ const c = getComputedStyle(n).color; $('#colorBar').style.setProperty('--c', c); }
  $('[data-cmd="undo"]').disabled = Hist.i <= 0;
  $('[data-cmd="redo"]').disabled = Hist.i >= Hist.stack.length - 1;
  $('#tableBtn').hidden = !Insertar.cell();
}

/* El documento, limpio, para guardar: sin los empujones de las páginas ni las marcas de la interfaz */
Ed.html = function(){
  const c = ed.cloneNode(true);
  [...ed.children].forEach((orig, i) => { if (orig.dataset.pb != null){ const x = c.children[i]; x.style.marginTop = ''; x.removeAttribute('data-pb'); if (!x.getAttribute('style')) x.removeAttribute('style'); } });
  $$('img.sel', c).forEach(i => { i.classList.remove('sel'); if (!i.className) i.removeAttribute('class'); });
  $$('td.on, th.on', c).forEach(i => { i.classList.remove('on'); if (!i.className) i.removeAttribute('class'); });
  $$('[data-pb]', c).forEach(x => x.removeAttribute('data-pb'));
  return c.innerHTML;
};
Ed.setHTML = function(html, trusted){
  ed.innerHTML = trusted ? html : sanitize(html);
  normalizeTop();
  Hist.reset();
  Ed.range = null; Ed.pending = null;
  Ed.onChange.forEach(f => f('load'));
  scheduleUI();
};
Ed.text = () => ed.innerText || '';
