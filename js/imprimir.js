/* /pluma · Imprimir y PDF con Paged.js (libre, MIT): las hojas se montan antes de imprimir, con su tamaño,
   márgenes, encabezado, pie y número de página, igual en Safari que en Chrome. Paged.js va dentro de la app
   (vendor/) y solo se carga la primera vez que imprimes. */
const Imprimir = {
  busy: false,
  load(){
    if (window.PagedModule) return Promise.resolve();
    return this._p || (this._p = new Promise((ok, ko) => {
      const s = document.createElement('script'); s.src = 'vendor/paged.min.js';
      s.onload = ok; s.onerror = () => { this._p = null; ko(new Error('Falta una pieza de la app para imprimir. Ábrela con conexión una vez.')); };
      document.head.append(s);
    }));
  },
  /* Texto para el content: de CSS, con sus comillas y saltos escapados */
  str(s){ return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\A ') + '"'; },
  css(){
    const p = Pag.page, [w, h] = Pag.dims(), font = fontStack(Doc.base.font);
    const box = (pos, txt, extra = '') => `@${pos}{content:${txt};font:9pt ${font};color:#777;${extra}}`;
    return `@page{size:${w}mm ${h}mm;margin:${p.m.map(x => x + 'mm').join(' ')};
      ${p.head ? box('top-center', this.str(p.head), 'vertical-align:bottom;padding-bottom:4mm') : ''}
      ${p.foot ? box('bottom-center', this.str(p.foot), 'vertical-align:top;padding-top:4mm') : ''}
      ${p.nums ? box('bottom-right', 'counter(page)', 'vertical-align:top;padding-top:4mm') : ''}}
    .prt{font-family:${font};font-size:${Doc.base.size}pt}
    .prt hr.salto{break-after:page;border:0;height:0;margin:0}
    .prt h1,.prt h2,.prt h3,.prt h4,.prt p.title,.prt p.subtitle{break-after:avoid}
    .prt img,.prt tr{break-inside:avoid}
    .prt p,.prt li{orphans:2;widows:2}`;
  },
  async run(){
    if (this.busy) return; this.busy = true;
    const t = document.title;
    try {
      toast('Preparando las hojas…', { ms: 20000 });
      await this.load();
      this.clean();
      const root = document.createElement('div'); root.id = 'printRoot'; document.body.append(root);
      const content = `<div class="doc prt">${Ed.html()}</div>`;
      await new PagedModule.Previewer().preview(content, [{ [location.href.replace(/[#?].*$/, '') + 'pluma-imprimir.css']: this.css() }], root);
      document.body.classList.add('printing');
      $('#toast').innerHTML = '';
      document.title = Doc.name;
      addEventListener('afterprint', () => { document.title = t; this.clean(); }, { once: true });
      await new Promise(r => setTimeout(r, 60));
      print();
    } catch(e){
      console.error(e); this.clean(); document.title = t;
      toast(e.message || 'No he podido preparar la impresión.', { err: true, ms: 6000 });
    } finally { this.busy = false; }
  },
  /* Quitar lo que Paged.js ha montado: las hojas y sus estilos */
  clean(){
    document.body.classList.remove('printing');
    $('#printRoot')?.remove();
    $$('style[data-pagedjs-inserted-styles]').forEach(s => s.remove());
  },
};
