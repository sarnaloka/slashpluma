/* /pluma · Insertar: tablas, imágenes, enlaces, saltos de página. Y lo que se hace con una tabla o una imagen ya puestas. */
const Insertar = {
  /* ---------- Menú Insertar ---------- */
  menu(btn, kb){
    openMenu(btn, [
      { label: 'Tabla…', icon: ic('M4 5h16v14H4zM4 10h16M4 14.5h16M10 5v14'), fn: () => this.tableMenu(btn, kb) },
      { label: 'Imagen…', icon: ic('M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01'), fn: () => { Ed.focus(); $('#imgInput').click(); } },
      { label: 'Enlace…', key: MOD + 'K', icon: ic('M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1'), fn: () => this.link() },
      'sep',
      { label: 'Salto de página', key: MOD + '↵', icon: ic('M4 4v5h16V4M4 20v-5h16v5M4 12h2M9 12h2M14 12h2M19 12h1'), fn: () => this.pageBreak() },
      { label: 'Línea horizontal', icon: ic('M4 12h16'), fn: () => { Ed.insertHTML('<hr><p><br></p>'); } },
      { label: 'Fecha de hoy', icon: ic('M5 6h14v14H5zM5 10h14M9 4v4M15 4v4'), fn: () => { Ed.focus(); document.execCommand('insertText', false, new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })); } },
      { label: 'Símbolo…', icon: ic('M12 4v16M5 8l14 8M19 8L5 16'), fn: () => this.symbols(btn, kb) },
    ], { label: 'Insertar', keyboard: kb });
  },

  /* ---------- Tablas ---------- */
  tableMenu(btn, kb){
    const box = document.createElement('div');
    box.innerHTML = `<div class="grid-pick" role="grid" aria-label="Tamaño de la tabla">${Array.from({ length: 64 }, (_, i) => `<button type="button" data-r="${(i / 8 | 0) + 1}" data-c="${i % 8 + 1}" aria-label="${(i / 8 | 0) + 1} filas por ${i % 8 + 1} columnas"></button>`).join('')}</div><div class="grid-lbl num">Elige filas × columnas</div>`;
    const lbl = box.querySelector('.grid-lbl');
    const hl = (r, c) => { box.querySelectorAll('[data-r]').forEach(b => b.classList.toggle('on', +b.dataset.r <= r && +b.dataset.c <= c)); lbl.textContent = `${r} × ${c}`; };
    box.addEventListener('pointerover', e => { const b = e.target.closest('[data-r]'); if (b) hl(+b.dataset.r, +b.dataset.c); });
    box.addEventListener('focusin', e => { const b = e.target.closest('[data-r]'); if (b) hl(+b.dataset.r, +b.dataset.c); });
    box.addEventListener('pointerdown', e => e.preventDefault());
    box.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; closeMenu(); this.table(+b.dataset.r, +b.dataset.c); });
    box.addEventListener('keydown', e => {
      const b = e.target.closest('[data-r]'); if (!b) return;
      let r = +b.dataset.r, c = +b.dataset.c;
      if (e.key === 'ArrowRight') c++; else if (e.key === 'ArrowLeft') c--; else if (e.key === 'ArrowDown') r++; else if (e.key === 'ArrowUp') r--; else return;
      e.preventDefault(); e.stopPropagation();
      box.querySelector(`[data-r="${clamp(r, 1, 8)}"][data-c="${clamp(c, 1, 8)}"]`)?.focus();
    });
    openMenu(btn, [{ h: 'Insertar tabla' }, { el: box }], { force: true, keyboard: kb });
    if (kb) box.querySelector('[data-r="2"][data-c="2"]').focus();
  },
  table(r, c){
    const row = tag => `<tr>${Array.from({ length: c }, () => `<${tag}><br></${tag}>`).join('')}</tr>`;
    Ed.insertHTML(`<table><tbody>${Array.from({ length: r }, () => row('td')).join('')}</tbody></table><p><br></p>`);
    // el cursor, a la primera celda
    const t = this.lastTable(); const td = t?.querySelector('td');
    if (td){ const nr = document.createRange(); nr.setStart(td, 0); nr.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(nr); }
    Ed.changed();
  },
  lastTable(){ const r = Ed.sel(); let n = r?.startContainer; while (n && n !== ed){ if (n.nodeName === 'TABLE') return n; n = n.parentNode; } const p = r && Ed.blocks(r)[0]; return p?.previousElementSibling?.nodeName === 'TABLE' ? p.previousElementSibling : $$('table', ed).pop(); },
  cell(){ const r = Ed.sel() || Ed.range; let n = r?.startContainer; while (n && n !== ed){ if (n.nodeName === 'TD' || n.nodeName === 'TH') return ed.contains(n) ? n : null; n = n.parentNode; } return null; },
  caretIn(cell){ const nr = document.createRange(); nr.selectNodeContents(cell); nr.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(nr); Ed.range = nr.cloneRange(); },
  tab(d){
    const td = this.cell(); if (!td) return;
    const t = td.closest('table'), cells = $$('td,th', t), i = cells.indexOf(td);
    if (d > 0 && i === cells.length - 1){ this.rowOp('after'); return; }
    const next = cells[clamp(i + d, 0, cells.length - 1)];
    const nr = document.createRange(); nr.selectNodeContents(next); const s = getSelection(); s.removeAllRanges(); s.addRange(nr);
  },
  rowOp(where){
    const td = this.cell(); if (!td) return;
    const tr = td.parentNode, n = [...tr.cells].reduce((a, c) => a + (c.colSpan || 1), 0);
    const nt = document.createElement('tr'); nt.innerHTML = Array.from({ length: n }, () => '<td><br></td>').join('');
    if (where === 'before') tr.before(nt); else tr.after(nt);
    this.caretIn(nt.cells[0]); Ed.changed();
  },
  colOp(where){
    const td = this.cell(); if (!td) return;
    const idx = td.cellIndex, t = td.closest('table');
    [...t.rows].forEach(tr => { const ref = tr.cells[Math.min(idx, tr.cells.length - 1)]; const c = document.createElement(ref?.nodeName === 'TH' ? 'th' : 'td'); c.innerHTML = '<br>'; if (!ref) tr.append(c); else if (where === 'before') ref.before(c); else ref.after(c); });
    $$('col', t).forEach(c => c.remove());
    this.caretIn(td.parentNode.cells[where === 'before' ? idx : idx + 1]); Ed.changed();
  },
  delRow(){
    const td = this.cell(); if (!td) return;
    const tr = td.parentNode, t = tr.closest('table');
    if (t.rows.length === 1) return this.delTable();
    const sib = tr.nextElementSibling || tr.previousElementSibling; tr.remove();
    this.caretIn(sib.cells[Math.min(td.cellIndex, sib.cells.length - 1)] || sib.cells[0]); Ed.changed();
  },
  delCol(){
    const td = this.cell(); if (!td) return;
    const idx = td.cellIndex, t = td.closest('table');
    if (Math.max(...[...t.rows].map(r => r.cells.length)) === 1) return this.delTable();
    const tr = td.parentNode;
    [...t.rows].forEach(r => r.cells[idx]?.remove());
    $$('col', t).forEach(c => c.remove());
    this.caretIn(tr.cells[Math.min(idx, tr.cells.length - 1)]); Ed.changed();
  },
  delTable(){
    const td = this.cell(); if (!td) return;
    const t = td.closest('table'); let p = t.nextElementSibling;
    if (!p || p.nodeName !== 'P'){ p = document.createElement('p'); p.innerHTML = '<br>'; t.after(p); }
    t.remove(); const nr = document.createRange(); nr.setStart(p, 0); const s = getSelection(); s.removeAllRanges(); s.addRange(nr); Ed.changed();
  },
  headerRow(){
    const td = this.cell(); if (!td) return;
    const t = td.closest('table'), first = t.rows[0], isH = [...first.cells].every(c => c.nodeName === 'TH');
    [...first.cells].forEach(c => { const n = document.createElement(isH ? 'td' : 'th'); [...c.attributes].forEach(a => n.setAttribute(a.name, a.value)); n.append(...c.childNodes); c.replaceWith(n); });
    Ed.changed();
  },
  tableMenuOps(btn, kb){
    const td = this.cell(); if (!td) return;
    const t = td.closest('table'), isH = [...t.rows[0].cells].every(c => c.nodeName === 'TH');
    openMenu(btn, [
      { h: 'Filas' },
      { label: 'Insertar fila arriba', fn: () => this.rowOp('before') },
      { label: 'Insertar fila debajo', fn: () => this.rowOp('after') },
      { label: 'Borrar fila', fn: () => this.delRow() },
      { h: 'Columnas' },
      { label: 'Insertar columna a la izquierda', fn: () => this.colOp('before') },
      { label: 'Insertar columna a la derecha', fn: () => this.colOp('after') },
      { label: 'Borrar columna', fn: () => this.delCol() },
      'sep',
      { label: 'Primera fila como encabezado', checked: isH, fn: () => this.headerRow() },
      { label: 'Borrar la tabla', danger: true, fn: () => this.delTable() },
    ], { label: 'Tabla', keyboard: kb });
  },

  /* ---------- Imágenes ---------- */
  async imageFile(file){
    try {
      const url = await shrink(file);
      const tmp = new Image(); tmp.src = url; await tmp.decode().catch(() => {});
      const cw = ed.clientWidth - mm2px(Pag.page.m[1] + Pag.page.m[3]);
      const pct = Math.min(100, Math.round((tmp.naturalWidth || cw) / cw * 100));
      Ed.insertHTML(`<img src="${url}" alt="" style="width:${pct}%">`);
      Ed.changed();
    } catch(e){ toast('No he podido abrir esa imagen.', { err: true }); }
  },
  current: null,
  selectImg(img){
    $$('img.sel', ed).forEach(i => { if (i !== img){ i.classList.remove('sel'); if (!i.className) i.removeAttribute('class'); } });
    this.current = img;
    if (img){ img.classList.add('sel'); const r = document.createRange(); r.selectNode(img); const s = getSelection(); s.removeAllRanges(); s.addRange(r); Ed.range = r.cloneRange(); }
    $('#imgbar').hidden = !img;
    if (img){ const w = Math.round(parseFloat(img.style.width) || 100); $$('#imgbar [data-img]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.img == w || b.dataset.img === getComputedStyle(img.parentNode).textAlign.replace('start', 'left')))); }
  },
  imgAction(a){
    const img = this.current; if (!img || !ed.contains(img)) return this.selectImg(null);
    if (a === 'del'){ const p = img.parentNode; img.remove(); if (p !== ed && !p.textContent.trim() && !p.querySelector('img,br')) p.innerHTML = '<br>'; this.selectImg(null); Ed.changed(); return; }
    if (/^\d+$/.test(a)) img.style.width = a + '%';
    else { let b = img.parentNode; if (b === ed || !/^(P|LI|TD|TH|H1|H2|H3|H4)$/.test(b.nodeName)){ const p = document.createElement('p'); img.before(p); p.append(img); b = p; } b.style.textAlign = a === 'left' ? '' : a; if (!b.getAttribute('style')) b.removeAttribute('style'); }
    Ed.changed(); this.selectImg(img);
  },

  /* ---------- Enlaces ---------- */
  async link(){
    Ed.focus();
    const r = Ed.sel() || Ed.range; if (!r) return;
    let a = r.startContainer; while (a && a !== ed && a.nodeName !== 'A') a = a.parentNode; if (a === ed) a = null;
    const saved = r.cloneRange();
    const text = a ? a.textContent : r.toString();
    const v = await form({ title: a ? 'Editar enlace' : 'Insertar enlace', ok: a ? 'Guardar' : 'Insertar', fields: [
      { k: 'text', label: 'Texto', v: text, ph: 'Lo que se lee' },
      { k: 'url', label: 'Dirección', type: 'url', v: a ? a.getAttribute('href') : '', ph: 'https://…', auto: true },
    ] });
    if (!v) return;
    let url = v.url.trim();
    const s = getSelection(); ed.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(saved);
    if (!url){ if (a){ const t = document.createTextNode(a.textContent); a.replaceWith(t); Ed.changed(); } return; }
    if (!/^(https?:|mailto:|tel:|#)/i.test(url)) url = (/^[^\s@]+@[^\s@]+$/.test(url) ? 'mailto:' : 'https://') + url;
    const label = v.text.trim() || url.replace(/^(https?:\/\/|mailto:)/, '');
    if (a){ a.href = url; if (a.textContent !== label) a.textContent = label; Ed.changed(); }
    else Ed.insertHTML(`<a href="${esc(url)}">${esc(label)}</a>`);
  },
  pageBreak(){ Ed.insertHTML('<hr class="salto"><p><br></p>'); Ed.changed(); },

  symbols(btn, kb){
    const S = '€ £ $ ¥ © ® ™ § ¶ † ° ± × ÷ ≈ ≠ ≤ ≥ ½ ¼ ¾ ¹ ² ³ µ α β π Ω ∑ √ ∞ → ← ↑ ↓ ↔ • · … – — « » ‹ › „ “ ” ‘ ’ ¡ ¿ ñ Ñ ç Ç ª º ✓ ✗ ★ ☆ ♥ ♪'.split(' ');
    const box = document.createElement('div'); box.className = 'swatches'; box.style.gridTemplateColumns = 'repeat(8, 34px)';
    box.innerHTML = S.map(s => `<button type="button" class="swatch" style="--sw:var(--color-paper-2);width:34px;height:34px;font-size:18px;color:var(--ink)" aria-label="${s}">${s}</button>`).join('');
    box.addEventListener('pointerdown', e => e.preventDefault());
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); Ed.focus(); document.execCommand('insertText', false, b.textContent); });
    openMenu(btn, [{ h: 'Símbolos' }, { el: box }], { force: true, keyboard: kb });
  },
};
function ic(d){ return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; }

/* Las fotos del móvil pesan mucho: se reducen a 1600 px de lado como mucho */
function shrink(file, max = 1600){
  return new Promise((ok, ko) => {
    const fr = new FileReader();
    fr.onerror = () => ko(fr.error);
    fr.onload = () => {
      const src = fr.result;
      if (/svg|gif/.test(file.type)) return ok(src);
      const im = new Image();
      im.onerror = () => ko(new Error('img'));
      im.onload = () => {
        const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        if (k === 1 && file.size < 600e3) return ok(src);
        const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
        const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
        ok(file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86));
      };
      im.src = src;
    };
    fr.readAsDataURL(file);
  });
}

$('#imgInput').addEventListener('change', e => { [...e.target.files].forEach(f => Insertar.imageFile(f)); e.target.value = ''; });
ed.addEventListener('click', e => {
  const img = e.target.closest('img');
  Insertar.selectImg(img && ed.contains(img) ? img : null);
  const a = e.target.closest('a[href]');
  if (a && isMod(e)){ e.preventDefault(); open(a.href, '_blank', 'noopener'); }
});
document.addEventListener('selectionchange', () => {
  const im = Insertar.current; if (!im) return;
  const r = Ed.sel(); if (!r || !(r.startContainer === im.parentNode && r.endContainer === im.parentNode && r.endOffset - r.startOffset === 1)) Insertar.selectImg(null);
});
$('#imgbar').addEventListener('pointerdown', e => e.preventDefault());
$('#imgbar').addEventListener('click', e => { const b = e.target.closest('[data-img]'); if (b) Insertar.imgAction(b.dataset.img); });
