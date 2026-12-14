/* /pluma · Archivo: nuevo, abrir, guardar y guardar como, como un programa de siempre.
   Guardar = bajar el archivo (o escribirlo en su sitio, si el navegador deja elegir dónde).
   Mientras escribes, /pluma guarda una copia de seguridad en el dispositivo por si se cierra la app:
   eso no es «guardar», es para no perder nada. El documento solo está guardado cuando tienes el archivo. */

const KINDS = {
  prtf: { ext: 'prtf', label: '/pluma', desc: 'Pluma Rich Text File, el formato de /pluma: se guarda todo tal cual.', mime: APP.mime },
  docx: { ext: 'docx', label: 'Word', desc: 'Para abrirlo en Word, Pages o Google Docs.', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  odt: { ext: 'odt', label: 'LibreOffice', desc: 'El formato abierto de LibreOffice y OpenOffice.', mime: 'application/vnd.oasis.opendocument.text' },
};

const Doc = {
  name: 'Documento sin título',
  kind: null,          // con qué formato se guardó o abrió (para que «Guardar» repita)
  handle: null,        // dónde está el archivo, si el navegador lo permite (ordenador)
  savedHtml: '<p><br></p>', savedAt: null, dirty: false,
  base: { font: 'Arial', size: 11 },

  info(){ return { name: this.name, page: Pag.page, base: this.base, dims: Pag.dims(), html: Ed.html() }; },
  applyBase(){ ed.style.fontFamily = fontStack(this.base.font); ed.style.fontSize = this.base.size + 'pt'; },
  setName(n){ this.name = (n || '').trim() || 'Documento sin título'; $('#docName').value = this.name; document.title = this.name + ' · /pluma'; },
  fileName(kind){ return this.name.replace(/[\\/:*?"<>|#&'%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.' + KINDS[kind].ext; },

  /* ---------- Estado ---------- */
  check(){
    const now = Ed.html() !== this.savedHtml || this.metaDirty;
    if (now !== this.dirty){ this.dirty = now; }
    this.state();
  },
  state(){
    const s = $('#docState');
    s.classList.toggle('dirty', this.dirty);
    s.textContent = this.dirty ? (this.savedAt ? 'Cambios sin guardar' : 'Sin guardar')
      : this.savedAt ? `Guardado ${this.kind ? 'como ' + KINDS[this.kind].label + ' ' : ''}${hace(this.savedAt)}` : this.kind ? 'Abierto, sin cambios' : 'Documento nuevo';
  },
  markSaved(kind){
    this.savedHtml = Ed.html(); this.metaDirty = false; this.dirty = false; this.savedAt = Date.now(); if (kind) this.kind = kind;
    this.state(); Copia.save();
  },
  reset(info = {}){
    this.handle = info.handle || null; this.kind = info.kind || null;
    this.base = Object.assign({ font: 'Arial', size: 11 }, info.base || {});
    this.applyBase();
    Pag.page = Object.assign({ size: 'A4', orient: 'v', m: [25, 25, 25, 25], nums: true }, info.page || {});
    this.setName(info.name || 'Documento sin título');
    Ed.setHTML(info.html || '<p><br></p>', !!info.trusted);
    Pag.apply();
    this.savedHtml = info.fresh ? '' : Ed.html(); this.savedAt = info.savedAt || null; this.metaDirty = false;
    this.dirty = !!info.dirty; this.check();
    scrollTo(0, 0);
  },

  /* ---------- ¿Guardar antes? ---------- */
  async guard(action){
    if (!this.dirty) return true;
    const v = await ask({ title: `¿Guardar los cambios de «${this.name}»?`, text: 'Si no los guardas, se pierden.', buttons: [
      { label: 'Guardar', value: 'save', auto: true }, { label: 'Descartar', value: 'drop', kind: 'sec' }, { label: 'Seguir editando', value: 'cancel', kind: 'sec' }] });
    if (v === 'save') return await this.save();
    return v === 'drop';
  },

  /* ---------- Nuevo y abrir ---------- */
  async nuevo(){ if (!(await this.guard())) return; this.reset({}); Copia.save(); Ed.focus(); toast('Documento nuevo.'); },
  async abrir(){
    if (!(await this.guard())) return;
    if (window.showOpenFilePicker && matchMedia('(pointer:fine)').matches){
      try {
        const [h] = await showOpenFilePicker({ types: [{ description: 'Documentos', accept: { 'application/octet-stream': ['.prtf', '.docx', '.odt', '.txt', '.md', '.html', '.htm'] } }], excludeAcceptAllOption: false });
        const f = await h.getFile(); return this.load(f, h);
      } catch(e){ if (e.name === 'AbortError') return; }
    }
    $('#openInput').click();
  },
  async load(file, handle){
    const ext = (file.name.split('.').pop() || '').toLowerCase(), base = file.name.replace(/\.[^.]+$/, '');
    try {
      let r, kind = null;
      if (ext === 'prtf' || file.type === APP.mime){ const j = JSON.parse(await file.text()); if (!j || typeof j.html !== 'string') throw new Error('x'); r = { html: j.html, page: j.pagina, base: j.letra, name: j.titulo || base }; kind = 'prtf'; }
      else if (ext === 'docx'){ await libs(); r = await Fmt.fromDocx(await file.arrayBuffer()); kind = 'docx'; }
      else if (ext === 'odt'){ await libs(); r = await Fmt.fromOdt(await file.arrayBuffer()); kind = 'odt'; }
      else if (ext === 'doc') throw new Error('Los .doc antiguos de Word no se pueden abrir. Guárdalo antes como .docx.');
      else if (ext === 'md' || ext === 'markdown') r = Fmt.fromMd(await file.text());
      else if (ext === 'html' || ext === 'htm') r = Fmt.fromHtml(await file.text());
      else r = Fmt.fromText(await file.text());
      this.reset({ html: r.html, page: r.page, base: r.base, name: base || r.name, kind, handle: kind ? handle : null });
      this.savedAt = null; this.state();
      Copia.save();
      toast(kind ? `Abierto: ${file.name}` : `Abierto: ${file.name}. Al guardar, elige el formato.`);
    } catch(e){
      console.error(e);
      toast(e.message && e.message.length > 3 && !/^x$/.test(e.message) && /[a-záéíóú]/i.test(e.message) && !/JSON|Unexpected|token|zip/i.test(e.message) ? e.message : `No he podido abrir «${file.name}». ¿Seguro que es un documento?`, { err: true, ms: 6000 });
    }
  },

  /* ---------- Guardar ---------- */
  async save(){
    if (!this.kind) return this.saveAs();
    return this.write(this.kind, this.handle);
  },
  saveAs(){
    return new Promise(res => {
      const b = openSheet({ title: 'Guardar como', lead: `Elige el formato. Se guarda con el nombre «${esc(this.name)}».`, html: `<div class="fmts">${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="fmt${k === 'prtf' ? '' : ' alt'}" data-k="${k}"><span class="ext">.${v.ext}</span><span><b>${v.label}</b><span class="d">${v.desc}</span></span></button>`).join('')}</div>
        <p class="help">${window.showSaveFilePicker && matchMedia('(pointer:fine)').matches ? 'Luego eliges la carpeta.' : 'Se descarga el archivo; en el iPhone eliges dónde dejarlo (por ejemplo, «Guardar en Archivos»).'}</p>
        <div class="btns"><button class="btn sec" value="cancel">Cancelar</button></div>` });
      let chosen = null;
      b.querySelector('.fmts').addEventListener('click', e => { const x = e.target.closest('[data-k]'); if (!x) return; chosen = x.dataset.k; closeSheet('ok'); });
      dlgResolve = async v => { if (v !== 'ok' || !chosen) return res(false); res(await this.write(chosen, null, true)); };
    });
  },
  async write(kind, handle, pick){
    const k = KINDS[kind];
    try {
      const blob = await this.build(kind);
      const name = this.fileName(kind);
      // 1. En el ordenador (Chrome, Edge): escribir en el archivo de verdad
      if (!handle && pick && window.showSaveFilePicker && matchMedia('(pointer:fine)').matches){
        try { handle = await showSaveFilePicker({ suggestedName: name, types: [{ description: k.label, accept: { [k.mime]: ['.' + k.ext] } }] }); }
        catch(e){ if (e.name === 'AbortError') return false; handle = null; }
      }
      if (handle && handle.createWritable){
        const w = await handle.createWritable(); await w.write(blob); await w.close();
        this.handle = handle; this.markSaved(kind);
        if (handle.name && handle.name.replace(/\.[^.]+$/, '') !== this.name) this.setName(handle.name.replace(/\.[^.]+$/, ''));
        toast(`Guardado: ${handle.name || name}`); return true;
      }
      // 2. En el móvil: la hoja de compartir (ahí está «Guardar en Archivos»)
      const file = new File([blob], name, { type: k.mime });
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })){
        try { await navigator.share({ files: [file] }); this.markSaved(kind); toast(`Listo: ${name}`); return true; }
        catch(e){ if (e.name === 'AbortError') return false; }
      }
      // 3. Siempre: descargar
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
      this.handle = null; this.markSaved(kind);
      toast(`Descargado: ${name}`); return true;
    } catch(e){
      console.error(e); toast(`No he podido guardarlo: ${e.message || e}`, { err: true, ms: 7000 }); return false;
    }
  },
  async build(kind){
    const info = this.info();
    if (kind === 'prtf') return new Blob([JSON.stringify({ app: '/pluma', tipo: 'Pluma Rich Text File', formato: 1, titulo: info.name, pagina: info.page, letra: info.base, html: info.html, guardado: new Date().toISOString() })], { type: APP.mime });
    await libs();
    return kind === 'docx' ? Fmt.toDocx(info) : Fmt.toOdt(info);
  },

  /* ---------- PDF: la impresión del sistema, con las páginas de verdad ---------- */
  pdf(){
    const t = document.title; document.title = this.name;
    Insertar.selectImg(null);
    setTimeout(() => { print(); document.title = t; }, 30);
  },
};

/* JSZip va aparte (pesa 100 KB) y se carga al principio sin esperar */
function libs(){ return window.JSZip ? Promise.resolve() : new Promise((ok, ko) => { const s = $('script[src*="jszip"]'); s.addEventListener('load', ok); s.addEventListener('error', () => ko(new Error('Falta una pieza de la app. Ábrela con conexión una vez.'))); }); }

/* ---------- Copia de seguridad en el dispositivo (no es guardar) ---------- */
const Copia = {
  t: 0,
  schedule(){ clearTimeout(this.t); this.t = setTimeout(() => this.save(), 1200); },
  save(){ return IDB.set('actual', { name: Doc.name, page: Pag.page, base: Doc.base, html: Ed.html(), kind: Doc.kind, dirty: Doc.dirty, savedAt: Doc.savedAt, savedHtml: Doc.savedHtml, at: Date.now() }); },
  async restore(){
    const c = await IDB.get('actual'); if (!c || typeof c.html !== 'string') return false;
    Doc.reset({ html: c.html, page: c.page, base: c.base, name: c.name, kind: c.kind, savedAt: c.savedAt, trusted: true });
    Doc.savedHtml = c.savedHtml ?? (c.dirty ? '' : Ed.html()); Doc.check();
    if (Doc.dirty) toast('Aquí está lo que estabas escribiendo. Todavía no está guardado.', { action: 'Guardar', fn: () => Doc.save(), ms: 8000 });
    return true;
  },
};

let checkT = 0;
Ed.onChange.push(k => { if (k === 'load') return; clearTimeout(checkT); checkT = setTimeout(() => Doc.check(), 250); Copia.schedule(); });
$('#docName').addEventListener('change', e => { const old = Doc.name; Doc.setName(e.target.value); if (Doc.name !== old){ Doc.metaDirty = true; Doc.check(); Copia.schedule(); } });
$('#docName').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape'){ e.preventDefault(); if (e.key === 'Escape') e.target.value = Doc.name; e.target.blur(); Ed.focus(); } });
$('#openInput').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) Doc.load(f); });
addEventListener('beforeunload', e => { if (Doc.dirty && !Doc.reloading){ Copia.save(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Copia.save(); });
setInterval(() => Doc.state(), 30e3);
/* Abrir arrastrando un archivo encima (ordenador) */
addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files') && !e.target.closest?.('#doc')) e.preventDefault(); });
addEventListener('drop', async e => {
  if (e.target.closest?.('#doc')) return;
  const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault();
  if (f.type.startsWith('image/')) return Insertar.imageFile(f);
  if (await Doc.guard()) Doc.load(f);
});
/* Abrir con /pluma desde el sistema (PWA instalada en el ordenador) */
if ('launchQueue' in window) launchQueue.setConsumer(async p => { const h = p.files?.[0]; if (h && await Doc.guard()) Doc.load(await h.getFile(), h); });
