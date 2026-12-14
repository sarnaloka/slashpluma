/* /pluma · Editor: el documento, sobre ProseMirror (libre, MIT; empaquetado en vendor/prosemirror.js).
   Aquí están el esquema (lo que puede haber en un documento), las órdenes de formato, las teclas,
   pegar y soltar, y lo que la barra necesita saber de la selección. El documento entra y sale como HTML limpio,
   el mismo que leen y escriben los formatos (.prtf, .docx, .odt). */
const ed = $('#doc');
const { Schema, DOMParser: PMParser, DOMSerializer, Fragment, Slice } = PM.model;
const { EditorState, TextSelection, NodeSelection, Plugin, PluginKey } = PM.state;
const { EditorView, Decoration, DecorationSet } = PM.view;
const C = PM.commands, PL = PM.list, T = PM.tables;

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
const BLOCKS = 'P,H1,H2,H3,H4,BLOCKQUOTE,PRE,UL,OL,LI,TABLE,HR,DIV,TD,TH,TR,TBODY,THEAD';
const isBlock = n => n && n.nodeType === 1 && BLOCKS.split(',').includes(n.nodeName);
const ptOf = v => { const m = String(v || '').trim().match(/^(-?[\d.]+)\s*(pt|px|cm|mm|in)?$/i); if (!m) return null; const n = parseFloat(m[1]); return { pt: n, px: n * .75, cm: n * 28.3465, mm: n * 2.83465, in: n * 72 }[(m[2] || 'px').toLowerCase()]; };

/* ---------- El esquema ---------- */
const BA = { align: { default: null }, indent: { default: null }, lh: { default: null }, mb0: { default: false } };
const readBlock = d => { const s = d.style, ta = s.textAlign; return {
  align: /^(center|right|justify)$/.test(ta) ? ta : ta === 'end' ? 'right' : null,
  indent: s.marginLeft ? (Math.round(ptOf(s.marginLeft) || 0) || null) : null,
  lh: s.lineHeight && /^[\d.]+$/.test(s.lineHeight) ? s.lineHeight : null,
  mb0: s.marginBottom !== '' && parseFloat(s.marginBottom) === 0 }; };
const blockStyle = a => { let st = ''; if (a.align) st += `text-align:${a.align};`; if (a.indent) st += `margin-left:${a.indent}pt;`; if (a.lh) st += `line-height:${a.lh};`; if (a.mb0) st += 'margin-bottom:0;'; return st ? { style: st } : {}; };
const famOf = v => String(v || '').split(',')[0].replace(/["']/g, '').trim();
const famCss = f => /[\s\d]/.test(f) ? `'${f}'` : f;
const tn = T.tableNodes({ tableGroup: 'block', cellContent: 'block+', cellAttributes: {
  background: { default: null, getFromDOM: d => d.style.backgroundColor || null, setDOMAttr: (v, a) => { if (v) a.style = (a.style || '') + `background-color:${v};`; } } } });
const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*', attrs: Object.assign({ cls: { default: null } }, BA),
      parseDOM: [{ tag: 'p', getAttrs: d => Object.assign(readBlock(d), { cls: d.classList.contains('title') ? 'title' : d.classList.contains('subtitle') ? 'subtitle' : null }) }],
      toDOM: n => ['p', Object.assign(blockStyle(n.attrs), n.attrs.cls ? { class: n.attrs.cls } : {}), 0] },
    heading: { group: 'block', content: 'inline*', defining: true, attrs: Object.assign({ level: { default: 1 } }, BA),
      parseDOM: [1, 2, 3, 4, 5, 6].map(l => ({ tag: 'h' + l, getAttrs: d => Object.assign(readBlock(d), { level: Math.min(4, l) }) })),
      toDOM: n => ['h' + n.attrs.level, blockStyle(n.attrs), 0] },
    blockquote: { group: 'block', content: 'block+', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    code_block: { group: 'block', content: 'text*', marks: '', code: true, defining: true, parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }], toDOM: () => ['pre', 0] },
    page_break: { group: 'block', atom: true, selectable: true, parseDOM: [{ tag: 'hr.salto', priority: 60 }], toDOM: () => ['hr', { class: 'salto' }] },
    horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    ordered_list: { group: 'block', content: 'list_item+', attrs: { order: { default: 1 } },
      parseDOM: [{ tag: 'ol', getAttrs: d => ({ order: d.hasAttribute('start') ? +d.getAttribute('start') || 1 : 1 }) }],
      toDOM: n => n.attrs.order === 1 ? ['ol', 0] : ['ol', { start: n.attrs.order }, 0] },
    bullet_list: { group: 'block', content: 'list_item+', parseDOM: [{ tag: 'ul' }], toDOM: () => ['ul', 0] },
    list_item: { content: 'paragraph block*', defining: true, parseDOM: [{ tag: 'li' }], toDOM: () => ['li', 0] },
    table: tn.table, table_row: tn.table_row, table_cell: tn.table_cell, table_header: tn.table_header,
    text: { group: 'inline' },
    image: { inline: true, group: 'inline', draggable: true, attrs: { src: {}, alt: { default: '' }, width: { default: null } },
      parseDOM: [{ tag: 'img[src]', getAttrs: d => ({ src: d.getAttribute('src'), alt: d.getAttribute('alt') || '', width: d.style.width || null }) }],
      toDOM: n => ['img', Object.assign({ src: n.attrs.src, alt: n.attrs.alt }, n.attrs.width ? { style: `width:${n.attrs.width}` } : {})] },
    hard_break: { inline: true, group: 'inline', selectable: false, toDOM: () => ['br'],
      // un <br> al final de un párrafo no se ve en el navegador (está para que no quede vacío): no es un salto de línea
      parseDOM: [{ tag: 'br', getAttrs: d => { let n = d.nextSibling; while (n && n.nodeType === 3 && !n.data) n = n.nextSibling; return !n && d.parentNode && isBlock(d.parentNode) ? false : null; } }] },
  },
  marks: {
    link: { attrs: { href: {} }, inclusive: false, parseDOM: [{ tag: 'a[href]', getAttrs: d => ({ href: d.getAttribute('href') }) }], toDOM: m => ['a', { href: m.attrs.href }, 0] },
    bold: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: d => !/^(normal|400)$/.test(d.style.fontWeight) && null }, { style: 'font-weight', getAttrs: v => /^(bold(er)?|[6-9]\d\d)$/.test(v) && null }], toDOM: () => ['b', 0] },
    italic: { parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }], toDOM: () => ['i', 0] },
    underline: { parseDOM: [{ tag: 'u' }, { style: 'text-decoration', getAttrs: v => /underline/.test(v) && null }, { style: 'text-decoration-line', getAttrs: v => /underline/.test(v) && null }], toDOM: () => ['u', 0] },
    strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }, { tag: 'strike' }, { style: 'text-decoration', getAttrs: v => /line-through/.test(v) && null }, { style: 'text-decoration-line', getAttrs: v => /line-through/.test(v) && null }], toDOM: () => ['s', 0] },
    sup: { excludes: 'sup sub', parseDOM: [{ tag: 'sup' }, { style: 'vertical-align=super' }], toDOM: () => ['sup', 0] },
    sub: { excludes: 'sup sub', parseDOM: [{ tag: 'sub' }, { style: 'vertical-align=sub' }], toDOM: () => ['sub', 0] },
    code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
    color: { attrs: { color: {} }, parseDOM: [{ style: 'color', getAttrs: v => v ? { color: v } : false }], toDOM: m => ['span', { style: `color:${m.attrs.color}` }, 0] },
    highlight: { attrs: { color: {} }, parseDOM: [{ tag: 'mark', getAttrs: () => ({ color: '#fff176' }) }, { style: 'background-color', getAttrs: v => v && !/^(transparent|initial|inherit|rgba\(0, 0, 0, 0\))$/.test(v) ? { color: v } : false }],
      toDOM: m => ['span', { style: `background-color:${m.attrs.color}` }, 0] },
    fontSize: { attrs: { size: {} }, parseDOM: [{ style: 'font-size', getAttrs: v => { const p = ptOf(v); return p ? { size: Math.round(p * 2) / 2 + 'pt' } : false; } }], toDOM: m => ['span', { style: `font-size:${m.attrs.size}` }, 0] },
    fontFamily: { attrs: { family: {} }, parseDOM: [{ style: 'font-family', getAttrs: v => famOf(v) ? { family: famOf(v) } : false }], toDOM: m => ['span', { style: `font-family:${famCss(m.attrs.family)}` }, 0] },
  },
});
const N = schema.nodes, M = schema.marks;
const parser = PMParser.fromSchema(schema), serializer = DOMSerializer.fromSchema(schema);

/* ---------- Órdenes ---------- */
const run = cmd => { if (!view) return false; return cmd(view.state, view.dispatch, view); };
/* Atributos de párrafo (alineación, sangría, interlineado…) en todos los párrafos que toca la selección */
function setBlockAttrs(fn){
  return (state, dispatch) => {
    const { from, to } = state.selection; const tr = state.tr; let any = false;
    state.doc.nodesBetween(from, to, (n, pos) => { if (n.type === N.paragraph || n.type === N.heading){ const a = fn(n.attrs, n); if (a){ tr.setNodeMarkup(pos, null, Object.assign({}, n.attrs, a)); any = true; } return false; } });
    if (any && dispatch) dispatch(tr.scrollIntoView());
    return any;
  };
}
/* Una marca con valor (color, tamaño, letra): sustituye a la que hubiera; sin selección, para lo próximo que escribas */
function setMark(type, attrs){
  return (state, dispatch) => {
    const { empty, $cursor, ranges } = state.selection, tr = state.tr;
    if (empty || $cursor){ tr.removeStoredMark(type); if (attrs) tr.addStoredMark(type.create(attrs)); }
    else for (const r of ranges){ tr.removeMark(r.$from.pos, r.$to.pos, type); if (attrs) tr.addMark(r.$from.pos, r.$to.pos, type.create(attrs)); }
    dispatch && dispatch(tr.scrollIntoView()); return true;
  };
}
/* Un tipo de párrafo (normal, título 1…), conservando su alineación y demás */
function setTextblock(type, extra){
  return (state, dispatch) => {
    let code = type === N.code_block;
    const { from, to } = state.selection, tr = state.tr;
    state.doc.nodesBetween(from, to, n => { if (n.type === N.code_block) code = true; return !n.isTextblock; });
    if (code) return C.setBlockType(type, extra)(state, dispatch);
    let any = false;
    state.doc.nodesBetween(from, to, (n, pos) => {
      if (!n.isTextblock) return true;
      const keep = {}; Object.keys(BA).forEach(k => keep[k] = n.attrs[k] ?? BA[k].default);
      tr.setNodeMarkup(pos, type, Object.assign(keep, extra)); any = true; return false;
    });
    if (any && dispatch) dispatch(tr); return any;
  };
}
function listAround(state){ const $f = state.selection.$from; for (let d = $f.depth; d > 0; d--){ const n = $f.node(d); if (n.type === N.bullet_list || n.type === N.ordered_list) return { node: n, pos: $f.before(d), depth: d }; } return null; }
function toggleList(type){
  return (state, dispatch, v = view) => {
    if (!dispatch) return true;
    const l = listAround(state);
    if (l && l.node.type === type){ // quitarla del todo, aunque esté en un nivel de dentro
      for (let i = 0; i < 8 && listAround(v.state); i++) if (!PL.liftListItem(N.list_item)(v.state, v.dispatch)) break;
      return true;
    }
    if (l){ dispatch(state.tr.setNodeMarkup(l.pos, type)); return true; }
    // los títulos no pueden ser elementos de lista: pasan a texto normal
    const { from, to } = state.selection, tr = state.tr;
    state.doc.nodesBetween(from, to, (n, pos) => { if (n.type === N.heading) tr.setNodeMarkup(pos, N.paragraph, { align: n.attrs.align, lh: n.attrs.lh }); return !n.isTextblock; });
    if (tr.docChanged) v.dispatch(tr);
    return PL.wrapInList(type)(v.state, v.dispatch);
  };
}
const insertTab = (state, dispatch) => { dispatch && dispatch(state.tr.insertText('\t').scrollIntoView()); return true; };
const tabInTable = (state, dispatch) => {
  if (!T.isInTable(state)) return false;
  if (T.goToNextCell(1)(state, dispatch)) return true;
  if (!dispatch) return true;
  // última celda: fila nueva y el cursor a su primera celda
  T.addRowAfter(state, tr => { T.goToNextCell(1)(state.apply(tr), t2 => tr.setSelection(t2.selection)); dispatch(tr.scrollIntoView()); });
  return true;
};
/* Retroceso al principio de un elemento de lista: se quita la viñeta (como en Word) */
const liftAtStart = (state, dispatch) => {
  const { $cursor } = state.selection; if (!$cursor || $cursor.parentOffset > 0) return false;
  const d = $cursor.depth - 1; if (d < 1 || $cursor.node(d).type !== N.list_item || $cursor.index(d) !== 0) return false;
  return PL.liftListItem(N.list_item)(state, dispatch);
};
const indentBlock = d => setBlockAttrs(a => ({ indent: Math.max(0, (a.indent || 0) + d * 36) || null }));
const shiftTab = C.chainCommands((s, dd) => T.goToNextCell(-1)(s, dd), PL.liftListItem(N.list_item), indentBlock(-1));
const markActive = (state, type) => { const { from, $from, to, empty } = state.selection; return empty ? !!type.isInSet(state.storedMarks || $from.marks()) : state.doc.rangeHasMark(from, to, type); };
const markAttr = (state, type) => { const { $from, empty, from, to } = state.selection; let m = (empty ? (state.storedMarks || $from.marks()) : $from.marks()).find(x => x.type === type); if (!m && !empty){ state.doc.nodesBetween(from, to, n => { if (!m && n.isText) m = n.marks.find(x => x.type === type); }); } return m ? m.attrs : null; };

const Ed = {
  onChange: [], plugins: [],
  focus(){ if (view && !view.hasFocus()) view.focus(); },
  changed(){ /* compatibilidad: los cambios se avisan solos */ },
  exec(cmd, val = null){
    this.focus();
    const tog = t => run(C.toggleMark(t));
    switch (cmd){
      case 'undo': return Hist.undo();
      case 'redo': return Hist.redo();
      case 'bold': return tog(M.bold);
      case 'italic': return tog(M.italic);
      case 'underline': return tog(M.underline);
      case 'strikeThrough': return tog(M.strike);
      case 'superscript': return tog(M.sup);
      case 'subscript': return tog(M.sub);
      case 'insertUnorderedList': return run(toggleList(N.bullet_list));
      case 'insertOrderedList': return run(toggleList(N.ordered_list));
      case 'indent': return run(C.chainCommands(PL.sinkListItem(N.list_item), indentBlock(1)));
      case 'outdent': return run(C.chainCommands(PL.liftListItem(N.list_item), indentBlock(-1)));
      case 'justifyLeft': return run(setBlockAttrs(() => ({ align: null })));
      case 'justifyCenter': return run(setBlockAttrs(() => ({ align: 'center' })));
      case 'justifyRight': return run(setBlockAttrs(() => ({ align: 'right' })));
      case 'justifyFull': return run(setBlockAttrs(() => ({ align: 'justify' })));
      case 'foreColor': return run(setMark(M.color, val && !/^#?0{3}(0{3})?$/.test(val) ? { color: val } : null));
      case 'hiliteColor': return run(setMark(M.highlight, val ? { color: val } : null));
      case 'bigger': return this.stepSize(1);
      case 'smaller': return this.stepSize(-1);
      case 'clear': return run((state, dispatch) => {
        const tr = state.tr, kill = [M.bold, M.italic, M.underline, M.strike, M.sup, M.sub, M.code, M.color, M.highlight, M.fontSize, M.fontFamily];
        const { from, to, empty } = state.selection;
        if (empty) kill.forEach(t => tr.removeStoredMark(t)); else kill.forEach(t => tr.removeMark(from, to, t));
        dispatch(tr); return true; });
    }
  },
  setBlock(kind){
    this.focus();
    if (kind === 'blockquote'){ const $f = view.state.selection.$from; for (let d = $f.depth; d > 0; d--) if ($f.node(d).type === N.blockquote) return run(C.lift); return run(C.wrapIn(N.blockquote)); }
    if (kind === 'pre') return run(C.setBlockType(N.code_block));
    if (/^h[1-4]$/.test(kind)) return run(setTextblock(N.heading, { level: +kind[1] }));
    return run(setTextblock(N.paragraph, { cls: kind === 'title' || kind === 'subtitle' ? kind : null }));
  },
  setFont(name){ this.focus(); run(setMark(M.fontFamily, name ? { family: famOf(name) } : null)); },
  setSize(pt){ this.focus(); run(setMark(M.fontSize, { size: pt + 'pt' })); },
  stepSize(d){
    const cur = curSize();
    const next = d > 0 ? (SIZES.find(s => s > cur + 0.01) || 96) : ([...SIZES].reverse().find(s => s < cur - 0.01) || 6);
    this.setSize(next);
  },
  setLineHeight(v){ this.focus(); run(setBlockAttrs(() => ({ lh: v === '1.15' ? null : v }))); },
  toggleSpaceAfter(){ this.focus(); const p = view.state.selection.$from.parent; const has = !p.attrs.mb0; run(setBlockAttrs(() => ({ mb0: has }))); },
  spaceAfter(){ const p = view?.state.selection.$from.parent; return !(p && p.attrs.mb0); },
  lineHeight(){ const p = view?.state.selection.$from.parent; return (p && p.attrs.lh) || '1.15'; },
  inList(){ return !!(view && listAround(view.state)); },
  listType(){ const l = view && listAround(view.state); return l ? (l.node.type === N.bullet_list ? 'UL' : 'OL') : null; },
  /* HTML limpio → donde está el cursor */
  insertHTML(html){
    this.focus();
    const box = document.createElement('div'); box.innerHTML = sanitize(html);
    const slice = parser.parseSlice(box);
    view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
  },
  insertNode(node){ this.focus(); view.dispatch(view.state.tr.replaceSelectionWith(node).scrollIntoView()); },
  insertText(t){ this.focus(); view.dispatch(view.state.tr.insertText(t).scrollIntoView()); },
  html(){ if (!view) return ''; const box = document.createElement('div'); box.append(serializer.serializeFragment(view.state.doc.content)); return box.innerHTML; },
  text(){ return view ? view.state.doc.textBetween(0, view.state.doc.content.size, '\n', ' ') : ''; },
  selectedText(){ if (!view) return ''; const { from, to, empty } = view.state.selection; return empty ? '' : view.state.doc.textBetween(from, to, '\n', ' '); },
  docFrom(html, trusted){ const box = document.createElement('div'); box.innerHTML = trusted ? html : sanitize(html); return parser.parse(box); },
  newState(doc){ return EditorState.create({ doc, schema, plugins: plugins() }); },
  setHTML(html, trusted){
    const doc = this.docFrom(html || '<p></p>', trusted);
    if (!view) mount(doc); else view.updateState(this.newState(doc));
    this.onChange.forEach(f => f('load'));
    scheduleUI();
  },
};
const Hist = {
  undo(){ if (!run(PM.history.undo)) toast('No hay nada que deshacer.'); },
  redo(){ if (!run(PM.history.redo)) toast('No hay nada que rehacer.'); },
};

/* ---------- Teclas ---------- */
const align = a => setBlockAttrs(() => ({ align: a }));
function keys(){
  const k = PM.keymap.keymap, mod = {
    'Mod-z': PM.history.undo, 'Shift-Mod-z': PM.history.redo, 'Mod-y': PM.history.redo,
    'Mod-b': C.toggleMark(M.bold), 'Mod-i': C.toggleMark(M.italic), 'Mod-u': C.toggleMark(M.underline), 'Mod-Shift-x': C.toggleMark(M.strike),
    'Mod-.': C.toggleMark(M.sup), 'Mod-,': C.toggleMark(M.sub),
    'Enter': PL.splitListItem(N.list_item),
    'Shift-Enter': (s, d) => { d && d(s.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView()); return true; },
    'Mod-Enter': (s, d) => { if (d){ const tr = s.tr.replaceSelectionWith(N.page_break.create()); d(tr.scrollIntoView()); } return true; },
    'Tab': C.chainCommands(tabInTable, PL.sinkListItem(N.list_item), insertTab),
    'Shift-Tab': shiftTab,
    'Backspace': C.chainCommands(PM.inputrules.undoInputRule, liftAtStart),
    'Mod-Shift-8': toggleList(N.bullet_list), 'Mod-Shift-7': toggleList(N.ordered_list),
    'Mod-Shift-l': align(null), 'Mod-Shift-e': align('center'), 'Mod-Shift-r': align('right'), 'Mod-Shift-j': align('justify'),
    'Mod-Alt-0': setTextblock(N.paragraph, { cls: null }), 'Mod-Alt-1': setTextblock(N.heading, { level: 1 }), 'Mod-Alt-2': setTextblock(N.heading, { level: 2 }), 'Mod-Alt-3': setTextblock(N.heading, { level: 3 }), 'Mod-Alt-4': setTextblock(N.heading, { level: 4 }),
    'Mod-]': () => { Ed.stepSize(1); return true; }, 'Mod-[': () => { Ed.stepSize(-1); return true; },
    'Mod-\\': () => { Ed.exec('clear'); return true; },
    'Mod-k': () => { Insertar.link(); return true; },
  };
  return [k(mod), k(C.baseKeymap)];
}
/* Escribir «- », «* » o «1. » al principio de un párrafo empieza una lista; «> », una cita */
function rules(){
  const R = PM.inputrules;
  return R.inputRules({ rules: [
    R.wrappingInputRule(/^\s*([-+*•])\s$/, N.bullet_list),
    R.wrappingInputRule(/^(\d+)[.)]\s$/, N.ordered_list, m => ({ order: +m[1] }), (m, n) => n.childCount + n.attrs.order === +m[1]),
    R.wrappingInputRule(/^\s*>\s$/, N.blockquote),
    R.textblockTypeInputRule(/^```$/, N.code_block),
  ] });
}

/* ---------- Pegar y soltar ---------- */
function imageFiles(list){ return [...(list || [])].filter(f => f.type.startsWith('image/')); }
const props = {
  transformPastedHTML: html => sanitize(html, { paste: true }),
  handlePaste(view, e){
    const dt = e.clipboardData; if (!dt) return false;
    const imgs = imageFiles(dt.files);
    if (imgs.length && !dt.getData('text/html')){ imgs.forEach(f => Insertar.imageFile(f)); return true; }
    return false;
  },
  handleDrop(view, e){
    const imgs = imageFiles(e.dataTransfer?.files); if (!imgs.length) return false;
    const p = view.posAtCoords({ left: e.clientX, top: e.clientY });
    if (p) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(p.pos))));
    imgs.forEach(f => Insertar.imageFile(f)); return true;
  },
  handleClickOn(view, pos, node, nodePos, e){
    if (isMod(e)){ const a = e.target.closest?.('a[href]'); if (a){ open(a.href, '_blank', 'noopener'); return true; } }
    return false;
  },
  attributes: { spellcheck: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Documento', translate: 'no', class: 'doc' },
};
function plugins(){
  return [rules(), ...keys(), PM.history.history({ newGroupDelay: 800 }), PM.dropcursor.dropCursor({ color: '#c99a00', width: 2 }), PM.gapcursor.gapCursor(),
    T.columnResizing({ cellMinWidth: 40 }), T.tableEditing(), ...Ed.plugins];
}

/* ---------- La vista ---------- */
let view = null;
function mount(doc){
  ed.innerHTML = ''; ed.removeAttribute('contenteditable');
  view = new EditorView({ mount: ed }, Object.assign({
    state: Ed.newState(doc),
    dispatchTransaction(tr){
      const s = view.state.apply(tr); view.updateState(s);
      if (tr.docChanged) Ed.onChange.forEach(f => f(tr.getMeta('kind') || 'edit'));
      scheduleUI();
    },
  }, props));
}

/* ---------- Limpiar HTML de fuera ---------- */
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


/* ---------- La barra de formato, al día con lo que tienes elegido ---------- */
let uiQueued = false;
function scheduleUI(){ if (!uiQueued){ uiQueued = true; requestAnimationFrame(() => { uiQueued = false; ui(); }); } }
function curEl(){ if (!view) return null; try { const d = view.domAtPos(view.state.selection.from); let n = d.node; if (n.nodeType === 3) n = n.parentNode; else if (n.childNodes[d.offset] && n.childNodes[d.offset].nodeType === 1 && !isBlock(n.childNodes[d.offset])) n = n.childNodes[d.offset]; return ed.contains(n) ? n : ed; } catch(e){ return ed; } }
function curSize(){ if (!view) return Doc?.base?.size || 11; const a = markAttr(view.state, M.fontSize); if (a) return parseFloat(a.size); const n = curEl(); return n ? Math.round(parseFloat(getComputedStyle(n).fontSize) * 0.75 * 2) / 2 : 11; }
function curFont(){
  if (!view) return 'Arial';
  const a = markAttr(view.state, M.fontFamily); let ff = a ? a.family : null;
  if (!ff){ const n = curEl(); ff = n ? famOf(getComputedStyle(n).fontFamily) : 'Arial'; }
  const hit = FONTS.find(f => f[0].toLowerCase() === ff.toLowerCase() || famOf(f[1]).toLowerCase() === ff.toLowerCase());
  return hit ? hit[0] : ff;
}
function curStyle(){
  if (!view) return 'p';
  const $f = view.state.selection.$from, p = $f.parent;
  for (let d = $f.depth; d > 0; d--) if ($f.node(d).type === N.blockquote) return 'blockquote';
  if (p.type === N.heading) return 'h' + p.attrs.level;
  if (p.type === N.code_block) return 'pre';
  return p.attrs.cls || 'p';
}
function curAlign(){ const p = view?.state.selection.$from.parent; return (p && p.attrs.align) || 'left'; }
const ALIGN_IC = { left: 'M4 6h16M4 10h10M4 14h16M4 18h10', center: 'M4 6h16M7 10h10M4 14h16M7 18h10', right: 'M4 6h16M10 10h10M4 14h16M10 18h10', justify: 'M4 6h16M4 10h16M4 14h16M4 18h16' };
function ui(){
  if (!view) return;
  const s = view.state, lt = Ed.listType();
  const on = { bold: M.bold, italic: M.italic, underline: M.underline, strikeThrough: M.strike };
  $$('#toolbar [data-cmd][aria-pressed]').forEach(b => { const c = b.dataset.cmd; let v = false;
    if (on[c]) v = markActive(s, on[c]); else if (c === 'insertUnorderedList') v = lt === 'UL'; else if (c === 'insertOrderedList') v = lt === 'OL';
    b.setAttribute('aria-pressed', String(v)); });
  const st = curStyle(); $('#styleLbl').textContent = (STYLES.find(x => x[0] === st) || STYLES[0])[1];
  $('#fontLbl').textContent = curFont();
  $('#sizeLbl').textContent = String(curSize()).replace('.', ',');
  $('#alignIc').innerHTML = `<path d="${ALIGN_IC[curAlign()]}"/>`;
  const col = markAttr(s, M.color); $('#colorBar').style.setProperty('--c', col ? col.color : '#000');
  $('[data-cmd="undo"]').disabled = PM.history.undoDepth(s) === 0;
  $('[data-cmd="redo"]').disabled = PM.history.redoDepth(s) === 0;
  $('#tableBtn').hidden = !T.isInTable(s);
  Insertar.syncImg?.();
}
