/* /pluma · Sobre /pluma, novedades, apariencia y atajos */
const APP_VERSION = '1.1.1', APP_DATE = '2026-12-14';
/* Cada versión: nuevo (lo que no había), mejor (lo que ya había y ahora va mejor), arreglado (fallos corregidos) */
const CHANGELOG = [
  { v: '1.1.1', d: 'diciembre de 2026',
    arreglado: ['«Buscar actualización» decía «Ya tienes la última versión» aunque hubiera una nueva, si el iPhone ya la había descargado al abrir la app. Ahora compara con la versión publicada y la abre.'] },
  { v: '1.1.0', d: 'diciembre de 2026',
    nuevo: ['Motor nuevo por dentro: /pluma escribe ahora con ProseMirror, el mismo motor libre que usan muchos editores profesionales. Va igual en el iPhone que en el Mac.',
      'Tablas: combinar y separar celdas, elegir varias celdas arrastrando, y cambiar el ancho de las columnas arrastrando su borde.',
      'Atajos al escribir: «- » o «* » empieza una lista de viñetas, «1. » una numerada y «> » una cita.',
      'Encabezado y pie de página con tu propio texto, en Configurar página. Salen en las hojas, al imprimir y en los .docx y .odt.',
      'Imprimir y PDF con Paged.js: las hojas salen con su número de página también en el iPhone, y un párrafo largo se corta línea a línea entre una hoja y la siguiente.'],
    mejor: ['Deshacer y rehacer van mejor: deshacen exactamente lo último que hiciste, también en tablas e imágenes.',
      'Pegar desde otras apps es más limpio, y al buscar, lo encontrado se resalta sin mover el cursor.',
      'Retroceso al principio de un elemento de lista le quita la viñeta, como en Word.'] },
  { v: '1.0.1', d: 'diciembre de 2026',
    nuevo: ['«Sobre /pluma», como en /23: la versión, quién la ha hecho, las novedades y lo que se ha usado para hacerla.',
      '«Buscar actualización»: si hay una versión nueva, se abre al momento. Lo que estés escribiendo no se pierde.',
      'Al entrar con una versión nueva te enseña qué ha cambiado.'] },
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
  /* Sobre /pluma: Información (con «Buscar actualización», como en /23), Novedades y Hecho con */
  tab: 'info',
  async show(tab){
    if (tab) this.tab = tab;
    const kb = await this.usedKB();
    const T = [['info', 'Información'], ['nov', 'Novedades'], ['hecho', 'Hecho con']];
    const b = openSheet({ label: 'Sobre /pluma', html: `
      <div class="about-hero"><img src="logo.svg" alt="" id="aboutLogo"><div><b>Sobre /pluma</b><span>Versión ${APP_VERSION} · ${new Date(APP_DATE + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div></div>
      <div class="pills ab-tabs" role="tablist" aria-label="Apartados">${T.map(([k, l]) => `<button type="button" class="pill" role="tab" data-tab="${k}" aria-checked="${this.tab === k}" aria-selected="${this.tab === k}">${l}</button>`).join('')}</div>
      <div data-ab="info">
        <dl class="kv about-kv">
          <dt>Creadora</dt><dd>sarnaloka</dd>
          <dt>Código</dt><dd><a href="https://github.com/sarnaloka/slashpluma" target="_blank" rel="noopener">github.com/sarnaloka/slashpluma</a></dd>
          <dt>Funciona en</dt><dd>iPhone, Mac y cualquier navegador actual, también sin conexión</dd>
        </dl>
        <div class="btns"><button class="btn" type="button" id="updBtn">Buscar actualización</button></div>
        <div id="updMsg" role="status"></div>
        <div class="sec-t">Tus documentos</div>
        <p class="help" style="margin-top:0">Tus documentos no salen de aquí: /pluma no tiene cuentas ni servidores. Lo que hay en internet es el programa, no lo que escribes. Mientras escribes se guarda una copia de seguridad en este dispositivo, para no perder nada si se cierra la app; el documento solo está guardado de verdad cuando tienes el archivo.</p>
        <dl class="kv about-kv"><dt>Copia de seguridad</dt><dd>${kb == null ? '—' : kb < 1024 ? Math.max(1, Math.round(kb)) + ' KB' : (kb / 1024).toFixed(1).replace('.', ',') + ' MB'}</dd></dl>
      </div>
      <div data-ab="nov">${chgHTML(CHANGELOG)}<div class="btns"><button class="btn sec" type="button" id="newsAgain">Ver la pantalla de novedades</button></div></div>
      <div data-ab="hecho"><ul class="lic">
        <li><b>ProseMirror</b>, el motor de edición · licencia MIT</li>
        <li><b>Paged.js</b>, para montar las hojas al imprimir · licencia MIT</li>
        <li><b>JSZip</b>, para leer y escribir .docx y .odt · licencia MIT</li>
        <li><b>Figtree</b>, la letra de la app · licencia SIL Open Font</li>
        <li><b>Geist Mono</b>, las cifras · licencia SIL Open Font</li>
      </ul><p class="help">Y de la familia /23: el diseño Coral, los temas y la manera de hacer las cosas.</p></div>
      <div class="btns"><button class="btn sec" value="ok">Cerrar</button></div>` });
    const paint = () => { b.querySelectorAll('[data-ab]').forEach(p => p.hidden = p.dataset.ab !== this.tab); b.querySelectorAll('[data-tab]').forEach(t => { t.setAttribute('aria-checked', String(t.dataset.tab === this.tab)); t.setAttribute('aria-selected', String(t.dataset.tab === this.tab)); }); };
    paint();
    b.querySelector('.ab-tabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t){ this.tab = t.dataset.tab; paint(); } });
    b.querySelector('#updBtn').onclick = () => this.update();
    b.querySelector('#newsAgain').onclick = () => this.news(true);
    b.querySelector('#aboutLogo').addEventListener('click', () => {
      if (++this.taps < 5) return;
      this.taps = 0; const t = Tema.get();
      if (t.clasico && t.modo === 'clasico'){ Tema.set({ modo: 'auto' }); toast('Vuelves al tema de siempre.'); return; }
      Tema.set({ clasico: true, modo: 'clasico' }); toast('Has encontrado el tema Clásico. Lo tienes en Apariencia; toca el logo otra vez para volver.');
    });
  },
  async usedKB(){ try { const c = await IDB.get('actual'); return c ? JSON.stringify(c).length * 2 / 1024 : 0; } catch(e){ return null; } },
  /* Buscar actualización: como en /23. Antes de recargar, deja tu documento a salvo en la copia de seguridad */
  async update(){
    const msg = t => { const m = $('#updMsg'); if (m) m.innerHTML = `<p class="upd-msg">${esc(t)}</p>`; };
    msg('Buscando…');
    // La versión que hay publicada de verdad (sw.js lleva el número), sin cachés por medio
    let remote = null;
    try { const t = await (await fetch('sw.js?v=' + Date.now(), { cache: 'no-store' })).text(); remote = (t.match(/VERSION = 'pluma-([\d.]+)'/) || [])[1] || null; }
    catch(e){ msg('No hay conexión. Prueba más tarde.'); return; }
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg) try { await reg.update(); } catch(e){}
    const nueva = (remote && remote !== APP_VERSION) || !!(reg && (reg.installing || reg.waiting));
    if (!nueva){ msg(`Ya tienes la última versión (${APP_VERSION}).`); return; }
    msg(`Hay una versión nueva${remote ? ' (' + remote + ')' : ''}. Se abre en un momento${Doc.dirty ? '; lo que estás escribiendo sigue aquí, sin guardar' : ''}.`);
    await Copia.save(); Doc.reloading = true;
    // Si la pieza nueva ya está puesta (lo hace sola al abrir la app), basta con recargar; si no, se recarga cuando entra
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    setTimeout(() => location.reload(), reg && (reg.installing || reg.waiting) ? 2500 : 600);
  },
  /* Novedades: al entrar con una versión nueva, la de ahora y las que te hayas saltado */
  news(force){
    const seen = Pref.get(SEEN_KEY, null);
    Pref.set(SEEN_KEY, APP_VERSION);
    if (!force && (!seen || seen === APP_VERSION)) return;
    const vn = v => v.split('.').map(Number).reduce((a, x) => a * 1000 + x, 0);
    const [cur, ...rest] = CHANGELOG;
    const older = force ? [] : rest.filter(c => seen && vn(c.v) > vn(seen));
    openSheet({ label: 'Novedades', html: `<div class="about-hero"><img src="logo.svg" alt=""><div><span>Novedades</span><b>/pluma ${cur.v}</b></div></div>${chgHTML([cur])}
      ${older.length ? `<p class="help">También desde la última vez que entraste:</p>` + older.map(c => `<details class="news-old"><summary>Versión ${c.v}</summary>${chgHTML([c])}</details>`).join('') : ''}
      <div class="btns"><button class="btn sec" type="button" id="newsAll">Ver todas</button><button class="btn" value="ok">Seguir</button></div>` });
    $('#newsAll').onclick = () => this.show('nov');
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
    const selT = Ed.selectedText();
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
