/* /pluma · Buscar y reemplazar. Sin «Distinguir mayúsculas», tampoco distingue acentos: «cancion» encuentra «canción».
   Lo encontrado se resalta con decoraciones de ProseMirror: no toca el documento ni la selección. */
const findKey = new PluginKey('buscar');
Ed.plugins.push(new Plugin({
  key: findKey,
  state: {
    init: () => DecorationSet.empty,
    apply(tr, set){ const m = tr.getMeta(findKey); return m !== undefined ? m : set.map(tr.mapping, tr.doc); },
  },
  props: { decorations(s){ return findKey.getState(s); } },
}));

const Buscar = {
  hits: [], cur: -1, open: false,
  bar: $('#findbar'), q: $('#findQ'), rep: $('#repQ'),

  show(replace){
    this.bar.hidden = false; this.open = true;
    $('#findBtn').setAttribute('aria-pressed', 'true');
    if (replace){ $('#repRow').hidden = false; $('#findRepTgl').setAttribute('aria-pressed', 'true'); }
    const s = Ed.selectedText();
    if (s && s.length < 80 && !s.includes('\n')) this.q.value = s;
    this.q.focus(); this.q.select();
    this.run(true); this.paint(true);
  },
  hide(){
    this.bar.hidden = true; this.open = false; $('#findBtn').setAttribute('aria-pressed', 'false');
    const h = this.hits[this.cur];
    this.hits = []; this.cur = -1; this.paint();
    if (h) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, h.from, h.to)).scrollIntoView());
    view.focus();
  },

  norm(s, cs){ if (cs) return s; let o = ''; for (const ch of s){ const n = ch.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); o += n.length === ch.length ? n : ch.toLowerCase(); } return o; },
  /* Busca párrafo a párrafo: en cada uno, cada letra es una posición del documento (las imágenes cuentan como una) */
  run(keep){
    const q = this.q.value, cs = $('#findCase').checked, word = $('#findWord').checked, prev = this.hits[this.cur];
    this.hits = [];
    if (q && view){
      const Q = this.norm(q, cs), isW = c => c && /[\p{L}\p{N}_]/u.test(c);
      view.state.doc.descendants((n, pos) => {
        if (!n.isTextblock) return true;
        const T = this.norm(n.textBetween(0, n.content.size, undefined, '￼'), cs);
        let i = 0;
        while ((i = T.indexOf(Q, i)) >= 0 && this.hits.length < 5000){
          if (!word || (!isW(T[i - 1]) && !isW(T[i + Q.length]))) this.hits.push({ from: pos + 1 + i, to: pos + 1 + i + Q.length });
          i += Math.max(1, Q.length);
        }
        return false;
      });
    }
    if (keep && prev){ const j = this.hits.findIndex(h => h.from >= prev.from); this.cur = j < 0 ? (this.hits.length ? 0 : -1) : j; }
    else this.cur = this.hits.length ? this.nearest() : -1;
  },
  nearest(){ const at = view.state.selection.from; const i = this.hits.findIndex(h => h.from >= at); return i < 0 ? 0 : i; },
  paint(scroll){
    const c = $('#findCount');
    c.textContent = !this.q.value || !this.open ? '' : this.hits.length ? `${this.cur + 1} de ${this.hits.length}` : 'Ninguno';
    if (!view) return;
    const deco = this.open ? this.hits.map((h, i) => Decoration.inline(h.from, h.to, { class: i === this.cur ? 'find find-now' : 'find' })) : [];
    view.dispatch(view.state.tr.setMeta(findKey, DecorationSet.create(view.state.doc, deco)).setMeta('addToHistory', false));
    const h = this.hits[this.cur];
    if (h && scroll){
      const b = view.coordsAtPos(h.from), top = $('#chrome').getBoundingClientRect().bottom + 20, bottom = innerHeight - 90;
      if (b.top < top || b.bottom > bottom) scrollBy({ top: b.top - (top + bottom) / 2, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }
  },
  go(d){ if (!this.hits.length) return; this.cur = (this.cur + d + this.hits.length) % this.hits.length; this.paint(true); },

  replaceOne(){
    const h = this.hits[this.cur]; if (!h) return;
    const tr = view.state.tr, marks = view.state.doc.resolve(h.from + 1).marks();
    if (this.rep.value) tr.replaceWith(h.from, h.to, schema.text(this.rep.value, marks)); else tr.delete(h.from, h.to);
    view.dispatch(tr.setMeta('kind', 'replace'));
    const keep = this.cur; this.run(); this.cur = this.hits.length ? Math.min(keep, this.hits.length - 1) : -1; this.paint(true);
  },
  replaceAll(){
    const n = this.hits.length; if (!n) return;
    const tr = view.state.tr;
    for (let i = n - 1; i >= 0; i--){ const h = this.hits[i], marks = tr.doc.resolve(h.from + 1).marks(); if (this.rep.value) tr.replaceWith(h.from, h.to, schema.text(this.rep.value, marks)); else tr.delete(h.from, h.to); }
    view.dispatch(tr.setMeta('kind', 'replace'));
    this.run(); this.paint(); toast(n === 1 ? 'He cambiado 1.' : `He cambiado ${n}.`);
  },
};

$('#findBtn').addEventListener('click', () => Buscar.open ? Buscar.hide() : Buscar.show());
$('#findClose').addEventListener('click', () => Buscar.hide());
$('#findNext').addEventListener('click', () => Buscar.go(1));
$('#findPrev').addEventListener('click', () => Buscar.go(-1));
$('#findRepTgl').addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); $('#repRow').hidden = !on; if (on) Buscar.rep.focus(); });
$('#repOne').addEventListener('click', () => Buscar.replaceOne());
$('#repAll').addEventListener('click', () => Buscar.replaceAll());
Buscar.q.addEventListener('input', () => { Buscar.run(); Buscar.paint(true); });
['#findCase', '#findWord'].forEach(s => $(s).addEventListener('change', () => { Buscar.run(); Buscar.paint(true); }));
Buscar.bar.addEventListener('keydown', e => {
  if (e.key === 'Escape'){ e.preventDefault(); Buscar.hide(); }
  else if (e.key === 'Enter' && e.target === Buscar.q){ e.preventDefault(); Buscar.go(e.shiftKey ? -1 : 1); }
  else if (e.key === 'Enter' && e.target === Buscar.rep){ e.preventDefault(); Buscar.replaceOne(); }
});
let findT; Ed.onChange.push(k => { if (Buscar.open && k !== 'replace'){ clearTimeout(findT); findT = setTimeout(() => { Buscar.run(true); Buscar.paint(); }, 250); } });
