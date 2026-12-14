/* /pluma · Arranque: une la barra, los menús y los atajos, y abre lo último. Va lo último. */

/* Los botones de la barra no se quedan el foco: así no se pierde la selección y el teclado del iPhone no se cierra */
$('#toolbar').addEventListener('pointerdown', e => { if (e.target.closest('.tb')) e.preventDefault(); });
$('#toolbar').addEventListener('click', e => {
  const b = e.target.closest('[data-cmd]'); if (!b) return;
  Ed.exec(b.dataset.cmd); scheduleUI();
});
const kbd = e => e.detail === 0; // abierto con teclado (Intro o espacio)

/* ---------- Menús de la barra ---------- */
$('#styleBtn').addEventListener('click', e => openMenu(e.currentTarget, STYLES.map(([k, l, css]) => ({ label: l, style: css, checked: curStyle() === k, fn: () => Ed.setBlock(k) })), { label: 'Estilo', keyboard: kbd(e) }));
$('#fontBtn').addEventListener('click', e => { const cur = curFont(); openMenu(e.currentTarget, [...FONTS.map(([l, css]) => ({ label: l, style: `font-family:${css}`, checked: cur === l, fn: () => Ed.setFont(css.split(',')[0].replace(/"/g, '')) })), 'sep', { label: `Letra del documento: ${Doc.base.font} ${String(Doc.base.size).replace('.', ',')}`, fn: () => baseFont() }], { label: 'Letra', keyboard: kbd(e) }); });
$('#sizeBtn').addEventListener('click', e => { const cur = Ed.pending?.size ? parseFloat(Ed.pending.size) : curSize(); openMenu(e.currentTarget, SIZES.map(s => ({ label: String(s).replace('.', ','), checked: Math.abs(s - cur) < 0.01, fn: () => Ed.setSize(s) })), { label: 'Tamaño', keyboard: kbd(e) }); });

const PALETTE = ['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#ffffff', '#c0392b', '#e67e22', '#d4a017', '#27ae60', '#16a085', '#2980b9', '#1f3a93', '#8e44ad', '#c2185b', '#795548', '#0b5394', '#38761d'];
const MARKS = [null, '#fff176', '#ffd54f', '#c5e1a5', '#b2ebf2', '#bbdefb', '#e1bee7', '#f8bbd0', '#ffccbc', '#d7ccc8', '#eeeeee', '#ffe082'];
function swatchMenu(btn, colors, onPick, title, kb){
  const box = document.createElement('div'); box.className = 'swatches'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', title);
  box.innerHTML = colors.map(c => `<button type="button" class="swatch${c ? '' : ' none'}" style="--sw:${c || 'transparent'}" data-c="${c || ''}" aria-label="${c ? c : 'Sin color'}" title="${c ? c : 'Sin color'}"></button>`).join('');
  box.addEventListener('pointerdown', e => e.preventDefault());
  box.addEventListener('click', e => { const s = e.target.closest('[data-c]'); if (!s) return; closeMenu(); onPick(s.dataset.c || null); });
  const custom = document.createElement('label'); custom.className = 'mi'; custom.innerHTML = `<span>Otro color…</span><input type="color" style="margin-left:auto;width:36px;height:28px;border:0;background:none;padding:0">`;
  custom.querySelector('input').addEventListener('change', e => { closeMenu(); onPick(e.target.value); });
  openMenu(btn, [{ h: title }, { el: box }, { el: custom }], { label: title, keyboard: kb });
}
$('#colorBtn').addEventListener('click', e => swatchMenu(e.currentTarget, PALETTE, c => { Ed.exec('foreColor', c || '#000000'); $('#colorBar').style.setProperty('--c', c || '#000'); }, 'Color de letra', kbd(e)));
$('#markBtn').addEventListener('click', e => swatchMenu(e.currentTarget, MARKS, c => { Ed.focus(); document.execCommand('styleWithCSS', false, true); if (!document.execCommand('hiliteColor', false, c || 'transparent')) document.execCommand('backColor', false, c || 'transparent'); if (c) $('#markBar').style.setProperty('--c', c); }, 'Resaltar', kbd(e)));
$('#alignBtn').addEventListener('click', e => { const a = curAlign(); openMenu(e.currentTarget, [['left', 'Izquierda', 'justifyLeft', 'L'], ['center', 'Centro', 'justifyCenter', 'E'], ['right', 'Derecha', 'justifyRight', 'R'], ['justify', 'Justificado', 'justifyFull', 'J']].map(([k, l, c, key]) => ({ label: l, key: '⇧' + MOD + key, icon: `<svg viewBox="0 0 24 24"><path d="${ALIGN_IC[k]}"/></svg>`, checked: a === k, fn: () => { Ed.exec(c); Ed.changed(); } })), { label: 'Alinear', keyboard: kbd(e) }); });
$('#spacingBtn').addEventListener('click', e => {
  const b = Ed.blocks()[0], lh = b && b.style.lineHeight ? b.style.lineHeight : '1.15';
  const after = b ? parseFloat(getComputedStyle(b).marginBottom) > 1 : true;
  openMenu(e.currentTarget, [{ h: 'Interlineado' }, ...['1', '1.15', '1.5', '2'].map(v => ({ label: v === '1' ? 'Sencillo' : v === '2' ? 'Doble' : v.replace('.', ','), checked: lh === v, fn: () => Ed.setLineHeight(v) })), 'sep', { label: after ? 'Quitar espacio después del párrafo' : 'Añadir espacio después del párrafo', fn: () => Ed.toggleSpaceAfter() }], { label: 'Interlineado', keyboard: kbd(e) });
});
$('#insertBtn').addEventListener('click', e => Insertar.menu(e.currentTarget, kbd(e)));
$('#tableBtn').addEventListener('click', e => Insertar.tableMenuOps(e.currentTarget, kbd(e)));

/* Letra predeterminada del documento */
async function baseFont(){
  const v = await form({ title: 'Letra del documento', lead: 'La que se usa en todo lo que no tiene otra elegida.', fields: [
    { k: 'font', label: 'Letra', type: 'select', v: Doc.base.font, options: [...FONTS.map(f => [f[0], f[0]]), ...(FONTS.some(f => f[0] === Doc.base.font) ? [] : [[Doc.base.font, Doc.base.font]])] },
    { k: 'size', label: 'Tamaño', type: 'select', v: String(Doc.base.size), options: SIZES.slice(0, 12).map(s => [String(s), String(s).replace('.', ',')]) },
  ], ok: 'Aplicar' });
  if (!v) return;
  Doc.base = { font: v.font, size: +v.size }; Doc.applyBase(); Doc.metaDirty = true; Doc.check(); Pag.schedule(); scheduleUI(); Copia.schedule();
}

/* ---------- Archivo ---------- */
function fileSheet(){
  const A = (id, t, d, key, path) => `<button type="button" class="act" data-a="${id}"><span class="ai">${ic(path)}</span><span><b>${t}</b>${d ? `<span class="d">${d}</span>` : ''}</span>${key ? `<span class="k">${key}</span>` : ''}</button>`;
  const b = openSheet({ title: 'Archivo', html: `<div class="acts">
    ${A('nuevo', 'Nuevo', '', '', 'M6 3h8l4 4v14H6zM14 3v4h4M12 11v6M9 14h6')}
    ${A('abrir', 'Abrir…', '/pluma, Word, LibreOffice, texto', MOD + 'O', 'M3 7h6l2 2h10v10H3zM3 7V5h6')}
    <hr>
    ${A('guardar', 'Guardar', Doc.kind ? `Como ${KINDS[Doc.kind].label} (.${KINDS[Doc.kind].ext})` : 'Eliges el formato la primera vez', MOD + 'S', 'M12 4v11M7 10l5 5 5-5M5 20h14')}
    ${A('como', 'Guardar como…', '/pluma, Word o LibreOffice', '⇧' + MOD + 'S', 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6')}
    ${A('pdf', 'Imprimir o PDF', 'Con las hojas tal cual', MOD + 'P', 'M7 9V3h10v6M7 17H4v-8h16v8h-3M7 14h10v7H7z')}
    <hr>
    ${A('pagina', 'Configurar página…', `${Pag.page.size}, ${Pag.page.orient === 'h' ? 'horizontal' : 'vertical'}`, '', 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h4')}
    ${A('recuento', 'Recuento de palabras', '', '', 'M5 6h14M5 12h14M5 18h8')}
    <hr>
    ${A('sobre', 'Sobre /pluma', 'Versión ' + APP_VERSION + ' · buscar actualización', '', 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z')}
  </div>
  <div class="btns"><button class="btn sec" value="cancel">Cerrar</button></div>` });
  b.querySelector('.acts').addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
    closeSheet('ok');
    setTimeout(() => ({ nuevo: () => Doc.nuevo(), abrir: () => Doc.abrir(), guardar: () => Doc.save(), como: () => Doc.saveAs(), pdf: () => Doc.pdf(), pagina: () => Pag.setup(), recuento: () => Sobre.recuento(), sobre: () => Sobre.show('info') })[a](), 280);
  });
}
$('#fileBtn').addEventListener('click', fileSheet);
$('#saveBtn').addEventListener('click', () => Doc.save());
$('#moreBtn').addEventListener('click', e => openMenu(e.currentTarget, [
  { label: 'Configurar página…', fn: () => Pag.setup() },
  { label: Pag.view === 'movil' ? 'Ver las hojas' : 'Vista móvil', fn: () => Pag.setView(Pag.view === 'movil' ? 'pagina' : 'movil') },
  { label: 'Letra del documento…', fn: () => baseFont() },
  { label: 'Recuento de palabras', fn: () => Sobre.recuento() },
  'sep',
  { label: 'Apariencia…', fn: () => Sobre.apariencia() },
  ...(matchMedia('(pointer:fine)').matches ? [{ label: 'Atajos de teclado', fn: () => Sobre.atajos() }] : []),
  { label: 'Sobre /pluma', fn: () => Sobre.show('info') },
], { label: 'Más', keyboard: kbd(e) }));

/* ---------- Abajo ---------- */
$('#pageInfo').addEventListener('click', e => openMenu(e.currentTarget, [
  { label: 'Configurar página…', fn: () => Pag.setup() },
  { label: 'Vista de hojas', checked: Pag.view === 'pagina', fn: () => Pag.view !== 'pagina' && Pag.setView('pagina') },
  { label: 'Vista móvil', checked: Pag.view === 'movil', fn: () => Pag.view !== 'movil' && Pag.setView('movil') },
], { label: 'Página' }));
$('#wordInfo').addEventListener('click', () => Sobre.recuento());
$('#zoomIn').addEventListener('click', () => Pag.step(1));
$('#zoomOut').addEventListener('click', () => Pag.step(-1));
$('#zoomLbl').addEventListener('click', e => {
  if (Pag.view === 'movil') return Pag.setView('pagina');
  openMenu(e.currentTarget, [{ label: 'Ajustar al ancho', checked: Pag.zoomPref === 'fit', fn: () => Pag.zoom('fit') }, ...[0.5, 0.75, 1, 1.25, 1.5, 2].map(z => ({ label: Math.round(z * 100) + ' %', checked: Pag.zoomPref === z, fn: () => Pag.zoom(z) }))], { label: 'Zoom' });
});

/* ---------- Atajos ---------- */
document.addEventListener('keydown', e => {
  if (!isMod(e)) return;
  const k = e.key.toLowerCase(), inDoc = ed.contains(document.activeElement) || document.activeElement === ed;
  const run = f => { e.preventDefault(); f(); };
  if (k === 's') return run(() => e.shiftKey ? Doc.saveAs() : Doc.save());
  if (k === 'o') return run(() => Doc.abrir());
  if (k === 'p') return run(() => Doc.pdf());
  if (k === 'f' && !e.altKey) return run(() => Buscar.show(false));
  if ((k === 'h' && !IS_MAC) || (k === 'f' && e.altKey) || e.code === 'KeyF' && e.altKey) return run(() => Buscar.show(true));
  if ((k === '=' || k === '+') && !inDoc) return run(() => Pag.step(1));
  if (k === '-' && !inDoc) return run(() => Pag.step(-1));
  if (!inDoc || dlg.open) return;
  if (k === 'z') return run(() => e.shiftKey ? Hist.redo() : Hist.undo());
  if (k === 'y' && !IS_MAC) return run(() => Hist.redo());
  if (k === 'b' && !e.shiftKey) return run(() => Ed.exec('bold'));
  if (k === 'i' && !e.shiftKey) return run(() => Ed.exec('italic'));
  if (k === 'u' && !e.shiftKey) return run(() => Ed.exec('underline'));
  if (k === 'x' && e.shiftKey) return run(() => Ed.exec('strikeThrough'));
  if (k === 'k') return run(() => Insertar.link());
  if (k === 'enter') return run(() => Insertar.pageBreak());
  if (k === '\\') return run(() => Ed.exec('clear'));
  if (e.key === ']' || e.code === 'BracketRight') return run(() => Ed.stepSize(1));
  if (e.key === '[' || e.code === 'BracketLeft') return run(() => Ed.stepSize(-1));
  if (e.shiftKey && (e.code === 'Digit8' || k === '*')) return run(() => Ed.exec('insertUnorderedList'));
  if (e.shiftKey && (e.code === 'Digit7' || k === '/' || k === '&')) return run(() => Ed.exec('insertOrderedList'));
  if (e.shiftKey && /^Key[LERJ]$/.test(e.code)) return run(() => { Ed.exec({ KeyL: 'justifyLeft', KeyE: 'justifyCenter', KeyR: 'justifyRight', KeyJ: 'justifyFull' }[e.code]); Ed.changed(); });
  if (e.altKey && /^Digit[0-4]$/.test(e.code)) return run(() => Ed.setBlock(['p', 'h1', 'h2', 'h3', 'h4'][+e.code.slice(5)]));
});

/* En el móvil, con el teclado fuera, la barra de abajo se esconde para dejar sitio */
if (window.visualViewport && matchMedia('(pointer:coarse)').matches){
  const kb = () => document.body.classList.toggle('kb', innerHeight - visualViewport.height > 150);
  visualViewport.addEventListener('resize', kb);
}

/* ---------- Empezar ---------- */
(async () => {
  Pag.apply();
  Doc.applyBase();
  const had = await Copia.restore().catch(() => false);
  if (!had){ Doc.reset({}); }
  wordCount();
  Sobre.news();
  // primera vez en el ordenador: el cursor ya en la hoja
  if (matchMedia('(pointer:fine)').matches && !dlg.open) Ed.focus();
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
