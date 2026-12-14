/* /pluma · Páginas: la hoja (tamaño, orientación, márgenes), cortar el texto en páginas, zoom y la vista móvil.
   El texto es un solo bloque continuo; para que parezcan hojas separadas, el bloque que no cabe al final de una
   hoja se empuja a la siguiente con un margen (que no se guarda). Al imprimir o exportar se corta de verdad. */
const PAPER = { A4: [210, 297], Carta: [215.9, 279.4], Oficio: [215.9, 355.6], A5: [148, 210] };
const GAP = 28; // separación entre hojas, en píxeles de documento
const zoomer = $('#zoomer'), sheetsEl = $('#sheets');
/* Los empujones de las hojas son decoraciones: se ven, pero no son parte del documento ni se guardan */
const pagKey = new PluginKey('paginas');
Ed.plugins.push(new Plugin({
  key: pagKey,
  state: { init: () => DecorationSet.empty, apply(tr, set){ const m = tr.getMeta(pagKey); return m !== undefined ? m : set.map(tr.mapping, tr.doc); } },
  props: { decorations(s){ return pagKey.getState(s); } },
}));

const Pag = {
  page: { size: 'A4', orient: 'v', m: [25, 25, 25, 25], nums: true, head: '', foot: '' },   // márgenes arriba, derecha, abajo, izquierda (mm)
  pages: 1, z: 1,
  view: Pref.get('vista', innerWidth < 640 ? 'movil' : 'pagina'),
  zoomPref: Pref.get('zoom', 'fit'),

  dims(){ const [w, h] = PAPER[this.page.size] || PAPER.A4; return this.page.orient === 'h' ? [h, w] : [w, h]; },
  apply(){
    const [w, h] = this.dims().map(mm2px), [t, r, b, l] = this.page.m.map(mm2px);
    const s = zoomer.style;
    s.setProperty('--pw', w + 'px'); s.setProperty('--ph', h + 'px');
    s.setProperty('--mt', t + 'px'); s.setProperty('--mr', r + 'px'); s.setProperty('--mb', b + 'px'); s.setProperty('--ml', l + 'px');
    sheetsEl.classList.toggle('nonums', !this.page.nums);
    // Para imprimir: el tamaño y los márgenes de verdad
    let css = $('#pageCss'); if (!css){ css = document.createElement('style'); css.id = 'pageCss'; document.head.append(css); }
    const [wm, hm] = this.dims();
    css.textContent = `@page{size:${wm}mm ${hm}mm;margin:${this.page.m.map(x => x + 'mm').join(' ')}}`;
    document.body.classList.toggle('reflow', this.view === 'movil');
    this.zoom(); this.schedule();
  },

  /* ---------- Cortar en páginas ---------- */
  queued: false,
  schedule(){ if (!this.queued){ this.queued = true; requestAnimationFrame(() => { this.queued = false; this.run(); }); } },
  run(){
    if (!view) return;
    const doc = view.state.doc, items = [];
    doc.forEach((node, off) => { const dom = view.nodeDOM(off); if (dom && dom.nodeType === 1) items.push({ node, off, dom }); });
    let decos = [];
    if (this.view === 'movil'){ zoomer.style.minHeight = ''; sheetsEl.innerHTML = ''; this._sk = ''; this.pages = 1; }
    else {
      const ph = mm2px(this.dims()[1]), mt = mm2px(this.page.m[0]), mb = mm2px(this.page.m[2]);
      const S = ph + GAP, H = ph - mt - mb;
      // Medir todo de una vez, quitando los empujones que ya hay, y luego calcular los nuevos
      let cum = 0;
      const geo = items.map(it => { const d = it.dom, cs = getComputedStyle(d), ex = +d.dataset.pb || 0; cum += ex;
        return Object.assign(it, { y: d.offsetTop - cum, h: d.offsetHeight, mb: parseFloat(cs.marginBottom) || 0, mt: d.dataset.mt != null ? +d.dataset.mt : (parseFloat(cs.marginTop) || 0) }); });
      let shift = 0, force = -1, lastBottom = mt;
      geo.forEach((g, i) => {
        const y = g.y + shift;
        if (g.node.type === N.page_break){ force = Math.floor(y / S); return; }
        const pg = Math.floor(y / S), top = pg * S + mt, bot = pg * S + ph - mb;
        let target = null;
        if (force >= 0){ const t = (force + 1) * S + mt; if (y < t) target = t; force = -1; }
        else if (y < top - 0.5) target = top;
        else if (y >= bot - 0.5) target = (pg + 1) * S + mt;
        else if (y + g.h > bot + 0.5 && g.h <= H && y > top + 0.5) target = (pg + 1) * S + mt;
        if (target != null && target > y + 0.5){
          const extra = Math.round((target - y) * 100) / 100, prevMb = i ? geo[i - 1].mb : 0;
          decos.push(Decoration.node(g.off, g.off + g.node.nodeSize, { style: `margin-top:${Math.max(prevMb, g.mt) + extra}px`, 'data-pb': String(extra), 'data-mt': String(g.mt) }));
          shift += extra;
        }
        lastBottom = Math.max(lastBottom, g.y + shift + g.h);
      });
      let pages = Math.max(1, Math.floor((lastBottom - 1) / S) + 1);
      if (force >= 0) pages = Math.max(pages, force + 2); // salto al final: hoja nueva vacía
      zoomer.style.minHeight = (pages * S - GAP) + 'px';
      this.sheets(pages, S);
      this.pages = pages;
    }
    // Solo se cambian los empujones si son distintos (si no, se repetiría sin fin)
    const key = decos.map(d => d.from + ':' + d.type.attrs['data-pb']).join(',');
    if (key !== this._dk){ this._dk = key; view.dispatch(view.state.tr.setMeta(pagKey, DecorationSet.create(doc, decos)).setMeta('addToHistory', false)); }
    this.status();
  },

  /* Las hojas de fondo, con su encabezado, pie y número */
  sheets(pages, S){
    const p = this.page, key = [pages, S, p.head, p.foot, p.nums].join('|');
    if (key === this._sk) return; this._sk = key;
    sheetsEl.innerHTML = Array.from({ length: pages }, (_, i) => `<div class="pg" style="top:${i * S}px">${p.head ? `<span class="ph">${esc(p.head)}</span>` : ''}${p.foot ? `<span class="pf">${esc(p.foot)}</span>` : ''}${p.nums ? `<span class="pn">${i + 1}</span>` : ''}</div>`).join('');
  },

  /* ---------- Zoom ---------- */
  fitZ(){ const w = $('#desk').clientWidth - 24, pw = mm2px(this.dims()[0]); return clamp(Math.floor(Math.min(1, w / pw) * 100) / 100, 0.3, 3); },
  zoom(v){
    if (v !== undefined){ this.zoomPref = v; Pref.set('zoom', v); }
    if (this.view === 'movil'){ this.z = 1; zoomer.style.setProperty('--z', 1); $('#zoomLbl').textContent = 'Móvil'; return; }
    this.z = this.zoomPref === 'fit' ? this.fitZ() : this.zoomPref;
    zoomer.style.setProperty('--z', this.z);
    $('#zoomLbl').textContent = Math.round(this.z * 100) + ' %';
    this.status();
  },
  step(d){
    if (this.view === 'movil') return this.setView('pagina');
    const L = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
    const next = d > 0 ? (L.find(x => x > this.z + 0.01) || 2) : ([...L].reverse().find(x => x < this.z - 0.01) || 0.3);
    this.zoom(next);
  },
  setView(v){ this.view = v; Pref.set('vista', v); this.apply(); toast(v === 'movil' ? 'Vista móvil: el texto se ajusta a la pantalla. Las páginas se ven al imprimir o en la vista de página.' : 'Vista de página: como saldrá impreso.'); },

  /* ---------- Abajo: en qué página estás ---------- */
  status(){
    if (this.view === 'movil'){ $('#pageNum').textContent = 'Vista móvil'; return; }
    const r = zoomer.getBoundingClientRect(), S = (mm2px(this.dims()[1]) + GAP) * this.z;
    const mid = innerHeight * 0.45 - r.top;
    const cur = clamp(Math.floor(mid / S) + 1, 1, this.pages);
    $('#pageNum').textContent = `Página ${cur} de ${this.pages}`;
  },

  /* ---------- Configurar página ---------- */
  async setup(){
    const p = this.page;
    const b = openSheet({ title: 'Configurar página', html: `
      <div class="field"><label>Tamaño del papel</label><div class="pills" role="radiogroup" id="psz">${Object.keys(PAPER).map(k => `<button type="button" class="pill" role="radio" data-v="${k}" aria-checked="${p.size === k}">${k}</button>`).join('')}</div></div>
      <div class="field"><label>Orientación</label><div class="pills" role="radiogroup" id="por"><button type="button" class="pill" role="radio" data-v="v" aria-checked="${p.orient === 'v'}">Vertical</button><button type="button" class="pill" role="radio" data-v="h" aria-checked="${p.orient === 'h'}">Horizontal</button></div></div>
      <div class="field"><label>Márgenes (en milímetros)</label>
        <div class="row4">${['Arriba', 'Derecha', 'Abajo', 'Izquierda'].map((l, i) => `<div class="field"><input type="number" inputmode="decimal" min="0" max="80" step="1" value="${p.m[i]}" aria-label="${l}" data-m="${i}"><p class="help" style="text-align:center;margin:0">${l}</p></div>`).join('')}</div>
        <div class="pills" id="pmp" style="margin-top:4px"><button type="button" class="pill" data-p="25,25,25,25">Normales</button><button type="button" class="pill" data-p="25,30,25,30">Anchos</button><button type="button" class="pill" data-p="13,13,13,13">Estrechos</button></div>
      </div>
      <div class="field"><label for="phead">Encabezado</label><input type="text" id="phead" value="${esc(p.head || '')}" placeholder="Arriba de cada hoja (opcional)" autocomplete="off"></div>
      <div class="field"><label for="pfoot">Pie de página</label><input type="text" id="pfoot" value="${esc(p.foot || '')}" placeholder="Abajo de cada hoja (opcional)" autocomplete="off"></div>
      <label class="ck"><input type="checkbox" id="pnums"${p.nums ? ' checked' : ''}> Número de página abajo a la derecha</label>
      <div class="btns"><button class="btn sec" value="cancel">Cancelar</button><button class="btn" value="ok">Aplicar</button></div>` });
    const pick = (id) => b.querySelector(id).addEventListener('click', e => { const x = e.target.closest('[data-v]'); if (!x) return; b.querySelectorAll(id + ' [data-v]').forEach(y => y.setAttribute('aria-checked', String(y === x))); });
    pick('#psz'); pick('#por');
    b.querySelector('#pmp').addEventListener('click', e => { const x = e.target.closest('[data-p]'); if (!x) return; x.dataset.p.split(',').forEach((v, i) => b.querySelector(`[data-m="${i}"]`).value = v); });
    dlgResolve = v => {
      if (v !== 'ok') return;
      this.page = {
        size: b.querySelector('#psz [aria-checked="true"]').dataset.v, orient: b.querySelector('#por [aria-checked="true"]').dataset.v,
        m: [0, 1, 2, 3].map(i => clamp(parseFloat(String(b.querySelector(`[data-m="${i}"]`).value).replace(',', '.')) || 0, 0, 80)),
        nums: b.querySelector('#pnums').checked,
        head: b.querySelector('#phead').value.trim(), foot: b.querySelector('#pfoot').value.trim(),
      };
      if (this.view === 'movil') this.view = 'pagina', Pref.set('vista', 'pagina');
      this.apply(); Ed.onChange.forEach(f => f('page'));
    };
  },
};

Ed.onChange.push(k => { if (k === 'load') Pag._dk = null; if (k !== 'page') Pag.schedule(); });
addEventListener('resize', () => { Pag.zoom(); Pag.schedule(); });
addEventListener('scroll', () => Pag.status(), { passive: true });
/* Si cambia la letra (se carga una fuente), se vuelve a cortar */
document.fonts?.addEventListener?.('loadingdone', () => Pag.schedule());
/* Las imágenes cambian de alto cuando terminan de cargar */
ed.addEventListener('load', e => { if (e.target.nodeName === 'IMG') Pag.schedule(); }, true);
