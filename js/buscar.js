/* /pluma · Buscar y reemplazar. Sin mayúsculas marcadas, tampoco distingue acentos: «cancion» encuentra «canción».
   Lo encontrado se resalta sin tocar el documento (Custom Highlight API); si el navegador no la tiene, se selecciona. */
const Buscar = {
  hits: [], cur: -1, open: false,
  bar: $('#findbar'), q: $('#findQ'), rep: $('#repQ'),

  show(replace){
    this.bar.hidden = false; this.open = true;
    $('#findBtn').setAttribute('aria-pressed', 'true');
    if (replace){ $('#repRow').hidden = false; $('#findRepTgl').setAttribute('aria-pressed', 'true'); }
    const r = Ed.sel(); const s = r && !r.collapsed ? r.toString() : '';
    if (s && s.length < 80 && !s.includes('\n')) this.q.value = s;
    this.q.focus(); this.q.select();
    this.run(true);
  },
  hide(){
    this.bar.hidden = true; this.open = false; $('#findBtn').setAttribute('aria-pressed', 'false');
    this.clear();
    const h = this.hits[this.cur]; Ed.focus();
    if (h){ const s = getSelection(); s.removeAllRanges(); s.addRange(h); }
    this.hits = []; this.cur = -1;
  },
  clear(){ if (window.CSS && CSS.highlights){ CSS.highlights.delete('pluma-find'); CSS.highlights.delete('pluma-find-now'); } },

  norm(s, cs){ if (cs) return s; let o = ''; for (const ch of s){ const n = ch.toLowerCase().normalize('NFD').replace(/\p{M}/gu, ''); o += n.length === ch.length ? n : ch.toLowerCase(); } return o; },
  run(keep){
    const q = this.q.value, cs = $('#findCase').checked, word = $('#findWord').checked;
    this.hits = [];
    if (q){
      const nodes = [], w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
      let txt = '', n;
      while ((n = w.nextNode())){ nodes.push([n, txt.length]); txt += n.data; }
      const T = this.norm(txt, cs), Q = this.norm(q, cs), isW = c => c && /[\p{L}\p{N}_]/u.test(c);
      const at = i => { let lo = 0, hi = nodes.length - 1; while (lo < hi){ const m = (lo + hi + 1) >> 1; if (nodes[m][1] <= i) lo = m; else hi = m - 1; } return nodes[lo]; };
      let i = 0;
      while ((i = T.indexOf(Q, i)) >= 0){
        if (!word || (!isW(T[i - 1]) && !isW(T[i + Q.length]))){
          const [a, ao] = at(i), [b, bo] = at(i + Q.length - 1);
          const r = document.createRange(); r.setStart(a, i - ao); r.setEnd(b, i + Q.length - bo); this.hits.push(r);
        }
        i += Math.max(1, Q.length);
        if (this.hits.length > 5000) break;
      }
    }
    if (!keep || this.cur >= this.hits.length) this.cur = this.hits.length ? this.nearest() : -1;
    this.paint();
  },
  nearest(){
    const r = Ed.range; if (!r) return 0;
    const i = this.hits.findIndex(h => h.compareBoundaryPoints(Range.START_TO_START, r) >= 0);
    return i < 0 ? 0 : i;
  },
  paint(scroll){
    const c = $('#findCount');
    c.textContent = !this.q.value ? '' : this.hits.length ? `${this.cur + 1} de ${this.hits.length}` : 'Ninguno';
    if (window.CSS && CSS.highlights && window.Highlight){
      CSS.highlights.set('pluma-find', new Highlight(...this.hits));
      if (this.hits[this.cur]) CSS.highlights.set('pluma-find-now', new Highlight(this.hits[this.cur])); else CSS.highlights.delete('pluma-find-now');
    }
    const h = this.hits[this.cur];
    if (h && scroll){
      if (!(window.CSS && CSS.highlights)){ const s = getSelection(); s.removeAllRanges(); s.addRange(h); }
      const b = h.getBoundingClientRect(), top = $('#chrome').getBoundingClientRect().bottom + 20, bottom = innerHeight - 90;
      if (b.top < top || b.bottom > bottom) scrollBy({ top: b.top - (top + bottom) / 2, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    }
  },
  go(d){ if (!this.hits.length) return; this.cur = (this.cur + d + this.hits.length) % this.hits.length; this.paint(true); },

  replaceOne(){
    const h = this.hits[this.cur]; if (!h) return;
    ed.focus({ preventScroll: true });
    const s = getSelection(); s.removeAllRanges(); s.addRange(h);
    document.execCommand('insertText', false, this.rep.value);
    const keep = this.cur; this.run(true); this.cur = Math.min(keep, this.hits.length - 1); this.paint(true);
    this.q.focus();
  },
  replaceAll(){
    const n = this.hits.length; if (!n) return;
    for (let i = n - 1; i >= 0; i--){ const r = this.hits[i]; r.deleteContents(); if (this.rep.value) r.insertNode(document.createTextNode(this.rep.value)); }
    ed.normalize();
    Ed.changed('replaceAll');
    this.run(); toast(n === 1 ? 'He cambiado 1.' : `He cambiado ${n}.`);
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
let findT; Ed.onChange.push(k => { if (Buscar.open && k !== 'replaceAll'){ clearTimeout(findT); findT = setTimeout(() => Buscar.run(true), 250); } });
