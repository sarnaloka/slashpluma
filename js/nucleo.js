/* /pluma · Núcleo: atajos, preferencias guardadas, tema y avisos. Lo usan todos los demás archivos. */
const APP = { nombre: '/pluma', ext: 'prtf', mime: 'application/vnd.pluma.prtf+json' };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = IS_MAC ? '⌘' : 'Ctrl+';
const isMod = e => IS_MAC ? e.metaKey : e.ctrlKey;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mm2px = mm => mm * 96 / 25.4;
const px2mm = px => px * 25.4 / 96;

/* Preferencias de la app (no el documento: el documento solo se guarda cuando tú lo descargas) */
const Pref = {
  get(k, d){ try { const v = localStorage.getItem('pluma.' + k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('pluma.' + k, JSON.stringify(v)); } catch(e){} },
};

/* ---------- Tema: Automático, Claro, Oscuro (y uno escondido) ---------- */
const ACCENTS = [['Coral', null], ['Azul', '#3d5bd6'], ['Violeta', '#7b4fd6'], ['Verde', '#1f8a5b'], ['Turquesa', '#0f8597'], ['Rosa', '#c73a7c'], ['Grafito', '#4a5562']];
const Tema = {
  get(){ return Object.assign({ modo: 'auto', acento: null, clasico: false }, Pref.get('tema', {})); },
  set(p){ Pref.set('tema', Object.assign(this.get(), p)); this.apply(); },
  apply(){
    const t = this.get(), dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const th = t.modo === 'clasico' ? 'classic' : t.modo === 'oscuro' || (t.modo === 'auto' && dark) ? 'dark' : 'light';
    const r = document.documentElement;
    r.dataset.theme = th;
    if (t.acento && th !== 'classic'){
      r.style.setProperty('--color-accent', `color-mix(in oklch, ${t.acento} 60%, white)`);
      r.style.setProperty('--color-accent-2', th === 'dark' ? `color-mix(in oklch, ${t.acento} 75%, white)` : t.acento);
      r.style.setProperty('--color-focus', t.acento);
    } else ['--color-accent', '--color-accent-2', '--color-focus'].forEach(v => r.style.removeProperty(v));
    const bg = getComputedStyle(r).getPropertyValue('--color-paper').trim();
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = th === 'classic' ? '#0058e6' : th === 'dark' ? '#1f1b19' : '#f4f1ee';
  },
};
Tema.apply();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => Tema.apply());

/* ---------- Avisos abajo ---------- */
let toastTimer;
function toast(text, opt = {}){
  clearTimeout(toastTimer);
  const box = $('#toast');
  box.innerHTML = `<div class="msg ${opt.err ? 'err' : ''}" role="status"><span>${esc(text)}</span>${opt.action ? `<button type="button">${esc(opt.action)}</button>` : ''}</div>`;
  if (opt.action) box.querySelector('button').onclick = () => { box.innerHTML = ''; opt.fn && opt.fn(); };
  toastTimer = setTimeout(() => box.innerHTML = '', opt.ms || (opt.action ? 9000 : 3200));
}

/* Tiempo relativo, como en /23 */
function hace(t){
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'ahora mismo';
  const m = Math.round(s / 60); if (m < 60) return m === 1 ? 'hace un minuto' : `hace ${m} minutos`;
  const h = Math.round(m / 60); if (h < 24) return h === 1 ? 'hace una hora' : `hace ${h} horas`;
  const d = new Date(t); return 'el ' + d.toLocaleDateString('es', { day: 'numeric', month: 'long' }) + ' a las ' + d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}

/* Almacén pequeño en IndexedDB para la copia de recuperación (las imágenes no caben en localStorage) */
const IDB = {
  db: null,
  open(){ return this.db || (this.db = new Promise((ok, ko) => { const r = indexedDB.open('pluma', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); })); },
  async get(k){ try { const db = await this.open(); return await new Promise((ok, ko) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); }); } catch(e){ return undefined; } },
  async set(k, v){ try { const db = await this.open(); await new Promise((ok, ko) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => ko(t.error); }); return true; } catch(e){ return false; } },
  async del(k){ try { const db = await this.open(); await new Promise(ok => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = ok; t.onerror = ok; }); } catch(e){} },
};
