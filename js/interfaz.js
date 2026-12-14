/* /pluma · Interfaz: menús propios, fichas (dialog) y preguntas. Sin menús del sistema, como en /23. */

/* ---------- Menús ----------
   items: { label, key, checked, fn, danger, disabled, icon, style } · 'sep' · { h: 'Título' } · { el: HTMLElement }
   Los menús que se abren con el dedo o el ratón no quitan el foco al documento (el teclado del iPhone no se cierra). */
let openMenuEl = null, openMenuBtn = null;
function closeMenu(){
  if (!openMenuEl) return;
  openMenuEl.remove(); openMenuEl = null;
  if (openMenuBtn){ openMenuBtn.setAttribute('aria-expanded', 'false'); openMenuBtn = null; }
  document.removeEventListener('pointerdown', menuOutside, true);
}
function menuOutside(e){ if (openMenuEl && !openMenuEl.contains(e.target) && !(openMenuBtn && openMenuBtn.contains(e.target))) closeMenu(); }
function openMenu(anchor, items, opt = {}){
  const again = openMenuBtn === anchor; closeMenu(); if (again && !opt.force) return;
  const m = document.createElement('div');
  m.className = 'menu'; m.setAttribute('role', 'menu'); if (opt.label) m.setAttribute('aria-label', opt.label);
  for (const it of items){
    if (it === 'sep'){ m.append(document.createElement('hr')); continue; }
    if (it.h){ const h = document.createElement('h4'); h.textContent = it.h; m.append(h); continue; }
    if (it.el){ m.append(it.el); continue; }
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'mi' + (it.danger ? ' danger' : '');
    b.setAttribute('role', it.checked != null ? 'menuitemradio' : 'menuitem');
    if (it.checked != null) b.setAttribute('aria-checked', String(!!it.checked));
    if (it.disabled) b.disabled = true;
    b.innerHTML = (it.icon || '') + `<span class="pv"${it.style ? ` style="${esc(it.style)}"` : ''}>${esc(it.label)}</span>` + (it.key ? `<span class="k">${esc(it.key)}</span>` : '');
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.addEventListener('click', () => { closeMenu(); it.fn && it.fn(); });
    m.append(b);
  }
  document.body.append(m);
  openMenuEl = m; openMenuBtn = anchor;
  anchor.setAttribute('aria-expanded', 'true');
  placeMenu(m, anchor);
  m.addEventListener('keydown', e => {
    const its = $$('.mi:not(:disabled), .swatch, .grid-pick button', m), i = its.indexOf(document.activeElement);
    if (e.key === 'ArrowDown'){ e.preventDefault(); its[(i + 1) % its.length]?.focus(); }
    else if (e.key === 'ArrowUp'){ e.preventDefault(); its[(i - 1 + its.length) % its.length]?.focus(); }
    else if (e.key === 'Escape'){ e.preventDefault(); const a = anchor; closeMenu(); a.focus(); }
    else if (e.key === 'Tab'){ closeMenu(); }
  });
  if (opt.keyboard){ (m.querySelector('[aria-checked="true"]') || m.querySelector('.mi:not(:disabled), .swatch, .grid-pick button'))?.focus(); }
  setTimeout(() => document.addEventListener('pointerdown', menuOutside, true));
  return m;
}
function placeMenu(m, anchor){
  const r = anchor.getBoundingClientRect(), vw = innerWidth, vh = (visualViewport?.height || innerHeight);
  const w = m.offsetWidth, h = m.offsetHeight;
  let x = r.left, y = r.bottom + 6;
  if (x + w > vw - 8) x = Math.max(8, vw - 8 - w);
  if (y + h > vh - 8 && r.top - h - 6 > 8){ y = r.top - h - 6; m.style.transformOrigin = 'bottom left'; }
  m.style.left = x + 'px'; m.style.top = Math.max(8, y) + 'px';
}
addEventListener('resize', closeMenu);
addEventListener('scroll', () => { if (openMenuEl && openMenuBtn) placeMenu(openMenuEl, openMenuBtn); }, { passive: true });

/* ---------- Fichas ---------- */
const dlg = $('#dlg'), dlgBody = $('#dlgBody');
let dlgResolve = null;
function openSheet({ title, lead, html = '', label, onClose }){
  if (dlg.open){ const r = dlgResolve; dlgResolve = null; dlg.onclose = null; dlg.close('replace'); r && r('cancel'); }
  dlgBody.innerHTML = `<div class="grab"></div>${title ? `<h2 id="dlgTitle">${esc(title)}</h2>` : ''}${lead ? `<p class="lead">${lead}</p>` : ''}${html}`;
  if (label || !title) dlg.setAttribute('aria-label', label || title || ''); else dlg.removeAttribute('aria-label');
  dlg.onclose = () => { if (dlg.open) return; /* aviso tardío de una ficha anterior */ onClose && onClose(dlg.returnValue); if (dlgResolve){ const r = dlgResolve; dlgResolve = null; r(dlg.returnValue || 'cancel'); } };
  dlg.showModal();
  // En el móvil no saltamos al primer campo (el teclado taparía media ficha); en el ordenador, sí
  const first = dlgBody.querySelector('[autofocus]');
  if (first && matchMedia('(pointer:fine)').matches) first.focus(); else if (!first) dlgBody.querySelector('button, input')?.blur();
  return dlgBody;
}
function closeSheet(v = ''){ if (dlg.open) dlg.close(v); }
dlg.addEventListener('click', e => { if (e.target === dlg) closeSheet('cancel'); });

/* Pregunta con botones. Devuelve el value del botón, o 'cancel' si se cierra */
function ask({ title, text, buttons }){
  return new Promise(ok => {
    openSheet({ title, lead: text, html: `<div class="btns stack">${buttons.map(b => `<button class="btn ${b.kind || ''}" value="${esc(b.value)}"${b.auto ? ' autofocus' : ''}>${esc(b.label)}</button>`).join('')}</div>` });
    dlgResolve = ok;
  });
}

/* Ficha con campos: devuelve un objeto con los valores, o null si se cancela */
function form({ title, lead, fields, ok = 'Aceptar' }){
  return new Promise(res => {
    const html = fields.map(f => `<div class="field"><label for="ff_${f.k}">${esc(f.label)}</label>${
      f.type === 'select' ? `<select id="ff_${f.k}" name="${f.k}">${f.options.map(([v, l]) => `<option value="${esc(v)}"${v == f.v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : `<input id="ff_${f.k}" name="${f.k}" type="${f.type || 'text'}" value="${esc(f.v ?? '')}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}${f.auto ? ' autofocus' : ''} autocomplete="off">`}${f.help ? `<p class="help">${esc(f.help)}</p>` : ''}</div>`).join('');
    const b = openSheet({ title, lead, html: html + `<div class="btns"><button class="btn sec" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">${esc(ok)}</button></div>` });
    dlgResolve = v => {
      if (v !== 'ok') return res(null);
      const o = {}; fields.forEach(f => o[f.k] = b.querySelector(`[name="${f.k}"]`).value); res(o);
    };
  });
}
