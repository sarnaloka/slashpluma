/* /pluma · Sobre /pluma, novedades, apariencia y atajos */
const APP_VERSION = '1.0.0', APP_DATE = '2026-12-14';
/* Cada versión: nuevo (lo que no había), mejor (lo que ya había y ahora va mejor), arreglado (fallos corregidos) */
const CHANGELOG = [
  { v: '1.0.0', d: 'diciembre de 2026',
    nuevo: ['/pluma: un procesador de textos que funciona sin conexión, en el iPhone y en el ordenador, con el mismo diseño que /23.',
      'Hojas de verdad: A4, Carta, Oficio o A5, en vertical o en horizontal, con sus márgenes, saltos de página y número de página. En el móvil, también una vista que ajusta el texto a la pantalla.',
      'Formato: estilos de párrafo (títulos, subtítulo, cita, código), letra, tamaño, negrita, cursiva, subrayado, tachado, color, resaltado, alineación, interlineado, viñetas, numeración y sangría.',
      'Tablas: con filas y columnas que añades o quitas, encabezado y Tab para ir de celda en celda.',
      'Imágenes: desde el carrete o arrastrándolas; se reducen solas para que el documento no pese, y eliges su tamaño y su lado.',
      'Enlaces, símbolos, fecha de hoy y línea horizontal.',
      'Buscar y reemplazar, sin distinguir acentos si no quieres, y recuento de palabras y caracteres.',
      'Abre y guarda documentos de Word (.docx) y de LibreOffice (.odt), además del formato propio de /pluma, .prtf (Pluma Rich Text File). También abre .txt, .md y .html.',
      'PDF: con «Imprimir o PDF», tal cual se ve en las hojas.',
      'Si cierras la app sin guardar, al volver está todo donde lo dejaste. Y si tienes cambios sin guardar, /pluma te lo pregunta antes de perderlos.',
      'Modo oscuro y colores de acento, como en /23. Hay un tema escondido.'] },
];
const SEEN_KEY = 'visto';

function chgHTML(list){
  const grp = (k, lbl, a) => a && a.length ? `<div class="chg-k k-${k}"><span class="chg-tag">${lbl}</span><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `<ul class="chg">${list.map(c => `<li><div class="chg-h"><b>Versión ${c.v}</b><span>${c.d}</span></div>${grp('nuevo', 'Nuevo', c.nuevo)}${grp('mejor', 'Mejor', c.mejor)}${grp('arreglado', 'Arreglado', c.arreglado)}</li>`).join('')}</ul>`;
}

const Sobre = {
  taps: 0,
  show(){
    const b = openSheet({ label: 'Sobre /pluma', html: `
      <div class="about-hero"><img src="logo.svg" alt="" id="aboutLogo"><div><b>/pluma</b><span>Versión ${APP_VERSION} · ${new Date(APP_DATE).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
      <p class="help" style="margin:0 0 12px">El procesador de textos de la familia /23. Todo se queda en tu dispositivo: /pluma no tiene servidor y funciona sin conexión.</p>
      <div class="sec-t">Novedades</div>${chgHTML(CHANGELOG)}
      <div class="sec-t">Piezas de otros</div>
      <ul class="lic"><li><b>Figtree</b> y <b>Geist Mono</b>, las letras de la app (SIL Open Font License).</li><li><b>JSZip</b>, para leer y escribir .docx y .odt (licencia MIT).</li></ul>
      <div class="btns"><button class="btn" value="ok">Cerrar</button></div>` });
    b.querySelector('#aboutLogo').addEventListener('click', () => {
      if (++this.taps < 5) return;
      this.taps = 0; const t = Tema.get();
      if (t.clasico && t.modo === 'clasico'){ Tema.set({ modo: 'auto' }); toast('Vuelves al tema de siempre.'); return; }
      Tema.set({ clasico: true, modo: 'clasico' }); toast('Has encontrado el tema Clásico. Lo tienes en Apariencia; toca el logo otra vez para volver.');
    });
  },
  news(){
    const seen = Pref.get(SEEN_KEY, null);
    Pref.set(SEEN_KEY, APP_VERSION);
    if (!seen || seen === APP_VERSION) return;
    const c = CHANGELOG[0];
    openSheet({ label: 'Novedades', html: `<div class="about-hero"><img src="logo.svg" alt=""><div><span>Novedades</span><b>/pluma ${c.v}</b></div></div>${chgHTML([c])}<div class="btns"><button class="btn" value="ok">Seguir</button></div>` });
  },
  apariencia(){
    const draw = () => {
      const t = Tema.get(), modes = [['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro'], ...(t.clasico ? [['clasico', 'Clásico']] : [])];
      return `<div class="field"><label>Tema</label><div class="pills" role="radiogroup" id="thM">${modes.map(([k, l]) => `<button type="button" class="pill" role="radio" data-m="${k}" aria-checked="${t.modo === k}">${l}</button>`).join('')}</div>
        <p class="help">${t.modo === 'auto' ? 'Automático sigue al iPhone o al ordenador: claro de día, oscuro si lo tienes puesto en oscuro.' : t.modo === 'clasico' ? 'El Clásico usa sus propios colores.' : ''} La hoja siempre es blanca: lo que ves es lo que se imprime.</p></div>
        <div class="field"><label>Color de acento</label><div class="accents" role="radiogroup" id="thA">${ACCENTS.map(([l, c]) => `<button type="button" class="acc" role="radio" data-a="${c || ''}" aria-checked="${(t.acento || null) === c}" aria-label="${l}" title="${l}" style="--sw:${c || 'oklch(52% 0.165 29)'}"></button>`).join('')}</div></div>
        <div class="field"><label>En el móvil, al abrir</label><div class="pills" role="radiogroup" id="thV"><button type="button" class="pill" role="radio" data-v="movil" aria-checked="${Pag.view === 'movil'}">Vista móvil</button><button type="button" class="pill" role="radio" data-v="pagina" aria-checked="${Pag.view === 'pagina'}">Hojas</button></div></div>
        <div class="btns"><button class="btn" value="ok">Hecho</button></div>`;
    };
    const b = openSheet({ title: 'Apariencia', html: `<div id="thBox">${draw()}</div>` });
    b.addEventListener('click', e => {
      const m = e.target.closest('[data-m]'), a = e.target.closest('[data-a]'), v = e.target.closest('[data-v]');
      if (m) Tema.set({ modo: m.dataset.m });
      else if (a) Tema.set({ acento: a.dataset.a || null });
      else if (v){ Pag.view = v.dataset.v; Pref.set('vista', Pag.view); Pag.apply(); }
      else return;
      b.querySelector('#thBox').innerHTML = draw();
    });
  },
  atajos(){
    const K = [['Negrita, cursiva, subrayado', MOD + 'B · ' + MOD + 'I · ' + MOD + 'U'], ['Deshacer · Rehacer', MOD + 'Z · ⇧' + MOD + 'Z'], ['Guardar · Guardar como', MOD + 'S · ⇧' + MOD + 'S'], ['Abrir', MOD + 'O'], ['Buscar · Reemplazar', MOD + 'F · ' + MOD + (IS_MAC ? '⌥F' : 'H')], ['Imprimir o PDF', MOD + 'P'], ['Enlace', MOD + 'K'], ['Texto normal · Títulos 1 a 3', MOD + '⌥0 · ' + MOD + '⌥1…3'], ['Viñetas · Numeración', '⇧' + MOD + '8 · ⇧' + MOD + '7'], ['Alinear izquierda, centro, derecha, justificar', '⇧' + MOD + 'L · E · R · J'], ['Letra más grande · más pequeña', MOD + '] · ' + MOD + '['], ['Salto de página', MOD + '↵'], ['Quitar formato', MOD + '\\'], ['Sangría (o celda siguiente en tablas)', 'Tab · ⇧Tab']];
    openSheet({ title: 'Atajos de teclado', html: `<dl class="kv">${K.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="btns"><button class="btn" value="ok">Cerrar</button></div>` });
  },
  recuento(){
    const t = Ed.text(), words = (t.match(/[\p{L}\p{N}]+(?:['’\-·][\p{L}\p{N}]+)*/gu) || []).length;
    const r = Ed.sel(); const selT = r && !r.collapsed ? r.toString() : '';
    const sw = selT ? (selT.match(/[\p{L}\p{N}]+(?:['’\-·][\p{L}\p{N}]+)*/gu) || []).length : 0;
    const chars = t.replace(/\n/g, '').length, nospace = t.replace(/\s/g, '').length;
    const paras = $$('p, h1, h2, h3, h4, li, pre', ed).filter(p => p.textContent.trim()).length;
    const n = x => x.toLocaleString('es');
    openSheet({ title: 'Recuento', html: `<dl class="kv">${selT ? `<dt>Palabras elegidas</dt><dd>${n(sw)}</dd>` : ''}<dt>Palabras</dt><dd>${n(words)}</dd><dt>Caracteres</dt><dd>${n(chars)}</dd><dt>Caracteres sin espacios</dt><dd>${n(nospace)}</dd><dt>Párrafos</dt><dd>${n(paras)}</dd>${Pag.view !== 'movil' ? `<dt>Páginas</dt><dd>${n(Pag.pages)}</dd>` : ''}<dt>Tiempo de lectura</dt><dd>${words < 200 ? 'menos de 1 min' : Math.round(words / 200) + ' min'}</dd></dl><div class="btns"><button class="btn" value="ok">Cerrar</button></div>` });
  },
};

/* Palabras abajo, al momento */
let wcT; function wordCount(){ clearTimeout(wcT); wcT = setTimeout(() => { const w = (Ed.text().match(/[\p{L}\p{N}]+(?:['’\-·][\p{L}\p{N}]+)*/gu) || []).length; $('#wordNum').textContent = w === 1 ? '1 palabra' : `${w.toLocaleString('es')} palabras`; }, 200); }
Ed.onChange.push(wordCount);
