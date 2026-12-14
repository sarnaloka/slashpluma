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
      { label: 'Línea horizontal', icon: ic('M4 12h16'), fn: () => Ed.insertNode(N.horizontal_rule.create()) },
      { label: 'Fecha de hoy', icon: ic('M5 6h14v14H5zM5 10h14M9 4v4M15 4v4'), fn: () => Ed.insertText(new Date().toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })) },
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
    Ed.focus();
    const cell = () => N.table_cell.createAndFill(), row = () => N.table_row.create(null, Array.from({ length: c }, cell));
    const t = N.table.create(null, Array.from({ length: r }, row));
    const st = view.state, tr = st.tr.replaceSelectionWith(t);
    // el cursor, a la primera celda (la tabla recién puesta es la anterior al cursor)
    let tpos = null; tr.doc.nodesBetween(0, tr.doc.content.size, (n, pos) => { if (n === t || (n.type === N.table && pos <= tr.selection.from && pos + n.nodeSize >= tr.selection.from - 2)) tpos = pos; return n.type !== N.table; });
    if (tpos != null) tr.setSelection(TextSelection.near(tr.doc.resolve(tpos + 3)));
    view.dispatch(tr.scrollIntoView());
  },
  cell(){ return !!view && T.isInTable(view.state); },
  op(cmd){ Ed.focus(); if (!run(cmd)) toast('Eso no se puede hacer aquí.'); },
  rowOp(where){ this.op(where === 'before' ? T.addRowBefore : T.addRowAfter); },
  colOp(where){ this.op(where === 'before' ? T.addColumnBefore : T.addColumnAfter); },
  delRow(){ this.op(T.deleteRow); },
  delCol(){ this.op(T.deleteColumn); },
  delTable(){ this.op(T.deleteTable); },
  headerRow(){ this.op(T.toggleHeaderRow); },
  tableMenuOps(btn, kb){
    if (!this.cell()) return;
    const st = view.state, rect = T.selectedRect(st), isH = rect.map.width && T.rowIsHeader(rect.map, rect.table, 0);
    const can = cmd => cmd(st);
    openMenu(btn, [
      { h: 'Filas' },
      { label: 'Insertar fila arriba', fn: () => this.rowOp('before') },
      { label: 'Insertar fila debajo', fn: () => this.rowOp('after') },
      { label: 'Borrar fila', fn: () => this.delRow() },
      { h: 'Columnas' },
      { label: 'Insertar columna a la izquierda', fn: () => this.colOp('before') },
      { label: 'Insertar columna a la derecha', fn: () => this.colOp('after') },
      { label: 'Borrar columna', fn: () => this.delCol() },
      { h: 'Celdas' },
      { label: 'Combinar celdas', disabled: !can(T.mergeCells), fn: () => this.op(T.mergeCells) },
      { label: 'Separar celda', disabled: !can(T.splitCell), fn: () => this.op(T.splitCell) },
      'sep',
      { label: 'Primera fila como encabezado', checked: !!isH, fn: () => this.headerRow() },
      { label: 'Borrar la tabla', danger: true, fn: () => this.delTable() },
    ], { label: 'Tabla', keyboard: kb });
  },

  /* ---------- Imágenes ---------- */
  async imageFile(file){
    try {
      const url = await shrink(file);
      const tmp = new Image(); tmp.src = url; await tmp.decode().catch(() => {});
      const cw = mm2px(Pag.dims()[0] - Pag.page.m[1] - Pag.page.m[3]);
      const pct = Math.min(100, Math.round((tmp.naturalWidth || cw) / cw * 100));
      Ed.insertNode(N.image.create({ src: url, width: pct + '%' }));
    } catch(e){ toast('No he podido abrir esa imagen.', { err: true }); }
  },
  /* La imagen elegida (con un toque) y su barra */
  img(){ const s = view?.state.selection; return s instanceof NodeSelection && s.node.type === N.image ? s : null; },
  syncImg(){
    const s = this.img(); $('#imgbar').hidden = !s; if (!s) return;
    const w = Math.round(parseFloat(s.node.attrs.width) || 100), al = s.$from.parent.attrs.align || 'left';
    $$('#imgbar [data-img]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.img == w || b.dataset.img === al)));
  },
  selectImg(){ /* compatibilidad */ },
  imgAction(a){
    const s = this.img(); if (!s) return;
    const tr = view.state.tr;
    if (a === 'del') tr.deleteSelection();
    else if (/^\d+$/.test(a)){ tr.setNodeMarkup(s.from, null, Object.assign({}, s.node.attrs, { width: a + '%' })); tr.setSelection(NodeSelection.create(tr.doc, s.from)); }
    else { const $p = s.$from, pos = $p.before($p.depth), par = $p.parent; if (par.type === N.paragraph || par.type === N.heading){ tr.setNodeMarkup(pos, null, Object.assign({}, par.attrs, { align: a === 'left' ? null : a })); tr.setSelection(NodeSelection.create(tr.doc, s.from)); } }
    view.dispatch(tr); view.focus();
  },

  /* ---------- Enlaces ---------- */
  async link(){
    Ed.focus();
    const st = view.state, { from, to, empty, $from } = st.selection;
    // ¿el cursor está en un enlace? entonces se edita entero
    let lf = from, lt = to, mark = null;
    st.doc.nodesBetween(from, Math.max(to, from + 1), n => { mark = mark || (n.isText && M.link.isInSet(n.marks)); });
    if (!mark) mark = M.link.isInSet($from.marks());
    if (mark){ const r = markRange($from, M.link); if (r){ lf = Math.min(r.from, from); lt = Math.max(r.to, to); } }
    const text = st.doc.textBetween(lf, lt, ' ');
    const v = await form({ title: mark ? 'Editar enlace' : 'Insertar enlace', ok: mark ? 'Guardar' : 'Insertar', fields: [
      { k: 'text', label: 'Texto', v: text, ph: 'Lo que se lee' },
      { k: 'url', label: 'Dirección', type: 'url', v: mark ? mark.attrs.href : '', ph: 'https://…', auto: true },
    ] });
    if (!v) return;
    let url = v.url.trim();
    const tr = view.state.tr;
    if (!url){ if (mark){ tr.removeMark(lf, lt, M.link); view.dispatch(tr); } view.focus(); return; }
    if (!/^(https?:|mailto:|tel:|#)/i.test(url)) url = (/^[^\s@]+@[^\s@]+$/.test(url) ? 'mailto:' : 'https://') + url;
    const label = v.text.trim() || url.replace(/^(https?:\/\/|mailto:)/, '');
    const marks = (view.state.doc.resolve(lf).marks() || []).filter(m => m.type !== M.link).concat(M.link.create({ href: url }));
    if (label !== text || lf === lt) tr.replaceWith(lf, lt, schema.text(label, marks));
    else { tr.removeMark(lf, lt, M.link); tr.addMark(lf, lt, M.link.create({ href: url })); }
    view.dispatch(tr.scrollIntoView()); view.focus();
  },
  pageBreak(){ Ed.insertNode(N.page_break.create()); },

  symbols(btn, kb){
    const S = '€ £ $ ¥ © ® ™ § ¶ † ° ± × ÷ ≈ ≠ ≤ ≥ ½ ¼ ¾ ¹ ² ³ µ α β π Ω ∑ √ ∞ → ← ↑ ↓ ↔ • · … – — « » ‹ › „ “ ” ‘ ’ ¡ ¿ ñ Ñ ç Ç ª º ✓ ✗ ★ ☆ ♥ ♪'.split(' ');
    const box = document.createElement('div'); box.className = 'swatches'; box.style.gridTemplateColumns = 'repeat(8, 34px)';
    box.innerHTML = S.map(s => `<button type="button" class="swatch" style="--sw:var(--color-paper-2);width:34px;height:34px;font-size:18px;color:var(--ink)" aria-label="${s}">${s}</button>`).join('');
    box.addEventListener('pointerdown', e => e.preventDefault());
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; closeMenu(); Ed.insertText(b.textContent); });
    openMenu(btn, [{ h: 'Símbolos' }, { el: box }], { force: true, keyboard: kb });
  },
};
/* Dónde empieza y acaba una marca (un enlace) alrededor de un punto */
function markRange($pos, type){
  const par = $pos.parent, start = $pos.start(), runs = []; let cur = null;
  par.forEach((n, off) => { const a = start + off, b = a + n.nodeSize, m = type.isInSet(n.marks);
    if (m && cur && cur.to === a && cur.m.eq(m)) cur.to = b; else { cur = m ? { from: a, to: b, m } : null; if (cur) runs.push(cur); } });
  return runs.find(r => r.from <= $pos.pos && r.to >= $pos.pos) || null;
}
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
$('#imgbar').addEventListener('pointerdown', e => e.preventDefault());
$('#imgbar').addEventListener('click', e => { const b = e.target.closest('[data-img]'); if (b) Insertar.imgAction(b.dataset.img); });
