/* /pluma · Formatos. Todo pasa por HTML limpio (el mismo que hay en el editor):
   .prtf (Pluma Rich Text File, el propio, sin pérdidas) · .docx (Word) · .odt (LibreOffice) · .txt / .md / .html (solo abrir).
   Word y LibreOffice se leen y escriben aquí mismo, sin servidores: el documento no sale del dispositivo. */

const Fmt = {};
const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const mm2tw = mm => Math.round(mm * 1440 / 25.4);
const tw2mm = tw => +tw * 25.4 / 1440;
const px2emu = px => Math.round(px * 9525);
const cmOf = px => (px * 2.54 / 96).toFixed(3) + 'cm';

/* ---------- Unidades y colores ---------- */
function toPt(v){
  if (v == null) return null; const m = String(v).trim().match(/^(-?[\d.]+)\s*(pt|px|cm|mm|in|pc)?$/i); if (!m) return null;
  const n = parseFloat(m[1]); return { pt: n, px: n * 0.75, cm: n * 28.3465, mm: n * 2.83465, in: n * 72, pc: n * 12 }[(m[2] || 'px').toLowerCase()];
}
const _cc = document.createElement('canvas').getContext('2d');
function hex(c){
  if (!c) return null; c = String(c).trim(); if (/^(transparent|inherit|initial|currentcolor|auto|none)$/i.test(c)) return null;
  if (/^rgba\(.+,\s*0\s*\)$/.test(c)) return null;
  _cc.fillStyle = '#010203'; _cc.fillStyle = c; const v = _cc.fillStyle;
  if (v === '#010203' && !/^#?010203$/i.test(c)) return null;
  if (v.startsWith('#')) return v.slice(1).toUpperCase();
  const m = v.match(/[\d.]+/g); if (!m) return null;
  if (m[3] !== undefined && +m[3] === 0) return null;
  return m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase();
}
const HL = { yellow: 'FFFF00', green: '00FF00', cyan: '00FFFF', magenta: 'FF00FF', blue: '0000FF', red: 'FF0000', darkBlue: '000080', darkCyan: '008080', darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'C0C0C0', black: '000000', white: 'FFFFFF' };

/* ---------- El documento en piezas (para Word y LibreOffice) ----------
   blocks: { k:'p', tag, cls, align, indent, lh, mb0, list:{type,lvl,id}, items:[…] } · { k:'table', rows } · { k:'break' } · { k:'hr' }
   items: { t:'text', s, f } · { t:'br' } · { t:'tab' } · { t:'img', src, w, h } */
function fmtOf(el, f){
  f = Object.assign({}, f);
  const n = el.nodeName;
  if (n === 'B' || n === 'STRONG') f.b = 1;
  if (n === 'I' || n === 'EM') f.i = 1;
  if (n === 'U') f.u = 1;
  if (n === 'S' || n === 'DEL' || n === 'STRIKE') f.s = 1;
  if (n === 'SUP') f.va = 'sup';
  if (n === 'SUB') f.va = 'sub';
  if (n === 'CODE') f.font = 'Courier New';
  if (n === 'MARK') f.bg = 'FFFF00';
  if (n === 'A' && el.getAttribute('href')) f.href = el.getAttribute('href');
  const st = el.style; if (!st) return f;
  if (st.fontWeight) f.b = /bold|[6-9]00/.test(st.fontWeight) ? 1 : 0;
  if (st.fontStyle) f.i = /italic|oblique/.test(st.fontStyle) ? 1 : 0;
  const td = st.textDecorationLine || st.textDecoration; if (td){ if (/underline/.test(td)) f.u = 1; if (/line-through/.test(td)) f.s = 1; }
  if (st.color){ const c = hex(st.color); if (c) f.color = c; }
  if (st.backgroundColor){ const c = hex(st.backgroundColor); if (c) f.bg = c; }
  if (st.fontSize){ const p = toPt(st.fontSize); if (p) f.size = Math.round(p * 2) / 2; }
  if (st.fontFamily) f.font = st.fontFamily.split(',')[0].replace(/["']/g, '').trim();
  if (st.verticalAlign){ if (/super/.test(st.verticalAlign)) f.va = 'sup'; else if (/sub/.test(st.verticalAlign)) f.va = 'sub'; }
  return f;
}
function inlineItems(el, f, out){
  for (const n of el.childNodes){
    if (n.nodeType === 3){
      const parts = n.data.split(/(\t|\n)/);
      parts.forEach(p => { if (p === '\t') out.push({ t: 'tab', f }); else if (p === '\n') out.push({ t: 'br' }); else if (p) out.push({ t: 'text', s: p, f }); });
    } else if (n.nodeType === 1){
      if (n.nodeName === 'BR'){ if (n.nextSibling || n.previousSibling) out.push({ t: 'br' }); }
      else if (n.nodeName === 'IMG') out.push({ t: 'img', el: n, f });
      else if (!/^(UL|OL|TABLE|P|H1|H2|H3|H4|BLOCKQUOTE|PRE|HR)$/.test(n.nodeName)) inlineItems(n, fmtOf(n, f), out);
    }
  }
  return out;
}
function paraOf(el, extra = {}){
  const st = el.style, b = Object.assign({ k: 'p', tag: 'p', items: [] }, extra);
  const n = el.nodeName;
  if (/^H[1-4]$/.test(n)) b.tag = n.toLowerCase();
  else if (n === 'PRE') b.tag = 'pre';
  else if (el.classList?.contains('title')) b.tag = 'title';
  else if (el.classList?.contains('subtitle')) b.tag = 'subtitle';
  if (st?.textAlign) b.align = st.textAlign.replace('start', 'left').replace('end', 'right');
  if (st?.marginLeft){ const p = toPt(st.marginLeft); if (p) b.indent = p; }
  if (st?.lineHeight && /^[\d.]+$/.test(st.lineHeight)) b.lh = +st.lineHeight;
  if (st?.marginBottom && parseFloat(st.marginBottom) === 0) b.mb0 = true;
  b.items = inlineItems(el, fmtOf(el, extra.f || {}), []);
  return b;
}
function docBlocks(root){
  const out = []; let listId = 0;
  const walk = (parent, ctx) => {
    let loose = [];
    const flush = () => { if (loose.length){ const fake = document.createElement('p'); loose.forEach(x => fake.append(x.cloneNode(true))); out.push(paraOf(fake, ctx)); loose = []; } };
    for (const n of [...parent.childNodes]){
      if (n.nodeType === 3 && !n.data.trim() && !loose.length) continue;
      if (n.nodeType !== 1 || !/^(P|H1|H2|H3|H4|PRE|BLOCKQUOTE|UL|OL|TABLE|HR|LI|DIV)$/.test(n.nodeName)){ loose.push(n); continue; }
      flush();
      const tag = n.nodeName;
      if (tag === 'HR') out.push(n.classList.contains('salto') ? { k: 'break' } : { k: 'hr' });
      else if (tag === 'BLOCKQUOTE') walk(n, Object.assign({}, ctx, { quote: true }));
      else if (tag === 'DIV') walk(n, ctx);
      else if (tag === 'UL' || tag === 'OL'){
        const lvl = ctx.list ? ctx.list.lvl + 1 : 0, id = lvl === 0 ? ++listId : ctx.list.id;
        [...n.children].forEach(li => {
          if (li.nodeName !== 'LI') return;
          const list = { type: tag === 'OL' ? 'ol' : 'ul', lvl, id: id + ':' + tag };
          // el texto del elemento (sin las listas de dentro) es un párrafo con viñeta
          const own = document.createElement('p'); let first = true;
          [...li.childNodes].forEach(c => {
            if (c.nodeType === 1 && (c.nodeName === 'UL' || c.nodeName === 'OL')){
              if (first || own.childNodes.length){ out.push(paraOf(own, Object.assign({}, ctx, { list: first ? list : Object.assign({}, list, { cont: true }) }))); first = false; own.innerHTML = ''; }
              walk({ childNodes: [c] }, Object.assign({}, ctx, { list }));
            } else if (c.nodeType === 1 && /^(P|H1|H2|H3|H4)$/.test(c.nodeName)){
              if (own.childNodes.length){ out.push(paraOf(own, Object.assign({}, ctx, { list: first ? list : Object.assign({}, list, { cont: true }) }))); first = false; own.innerHTML = ''; }
              out.push(paraOf(c, Object.assign({}, ctx, { list: first ? list : Object.assign({}, list, { cont: true }) }))); first = false;
            } else own.append(c.cloneNode(true));
          });
          if (first || own.textContent.trim() || own.querySelector('img')) out.push(paraOf(own, Object.assign({}, ctx, { list: first ? list : Object.assign({}, list, { cont: true }) })));
        });
      }
      else if (tag === 'TABLE') out.push(tableOf(n));
      else out.push(paraOf(n, ctx));
    }
    flush();
  };
  walk(root, {});
  return out;
}
/* Tabla → cuadrícula con celdas combinadas */
function tableOf(t){
  const rows = [], grid = [];
  [...t.rows].forEach((tr, r) => {
    grid[r] = grid[r] || []; let c = 0; const row = { cells: [], head: [...tr.cells].every(x => x.nodeName === 'TH') };
    [...tr.cells].forEach(td => {
      while (grid[r][c]) c++;
      const cs = Math.max(1, +td.getAttribute('colspan') || 1), rs = Math.max(1, +td.getAttribute('rowspan') || 1);
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++){ grid[r + i] = grid[r + i] || []; grid[r + i][c + j] = i === 0 && j === 0 ? 'o' : (i === 0 ? 'h' : 'v'); }
      const cell = { c, cs, rs, th: td.nodeName === 'TH', blocks: [] };
      const box = document.createElement('div'); box.append(...[...td.childNodes].map(x => x.cloneNode(true)));
      cell.blocks = docBlocks(box).filter(b => b.k !== 'break'); if (!cell.blocks.length) cell.blocks = [{ k: 'p', tag: 'p', items: [] }];
      if (cell.th) cell.blocks.forEach(b => b.items && b.items.forEach(it => it.f = Object.assign({}, it.f, { b: it.f?.b ?? 1 })));
      row.cells.push(cell); c += cs;
    });
    rows.push(row);
  });
  const ncols = Math.max(1, ...grid.map(r => r ? r.length : 0));
  return { k: 'table', rows, ncols, grid };
}
/* Imagen del documento → bytes PNG/JPEG y su tamaño en píxeles */
async function imgBytes(el, contentPx){
  const src = el.getAttribute('src');
  let blob;
  try { blob = await (await fetch(src)).blob(); } catch(e){ return null; }
  let type = blob.type;
  const bm = await createImageBitmap(blob).catch(() => null);
  if (!bm) return null;
  if (!/png|jpe?g|gif/.test(type)){ const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); blob = await new Promise(ok => c.toBlob(ok, 'image/png')); type = 'image/png'; }
  const ws = el.style.width; let w = bm.width;
  if (/%$/.test(ws)) w = contentPx * parseFloat(ws) / 100; else if (toPt(ws)) w = toPt(ws) / 0.75;
  w = Math.min(w, contentPx);
  const h = w * bm.height / bm.width;
  return { data: new Uint8Array(await blob.arrayBuffer()), ext: type.includes('png') ? 'png' : type.includes('gif') ? 'gif' : 'jpeg', w, h };
}
const fontStack = name => { const f = FONTS.find(x => x[0].toLowerCase() === String(name).toLowerCase()); return f ? f[1] : `"${String(name).replace(/["\\]/g, '')}", ${FONTS[0][1]}`; };

/* =====================================================================
   WORD (.docx)
   ===================================================================== */
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const NS_DOCX = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

Fmt.toDocx = async function(doc){
  const zip = new JSZip();
  const [pwmm, phmm] = doc.dims, m = doc.page.m;
  const contentPx = mm2px(pwmm - m[1] - m[3]), contentTw = mm2tw(pwmm - m[1] - m[3]);
  const root = document.createElement('div'); root.innerHTML = doc.html;
  const blocks = docBlocks(root);
  const rels = [], media = []; let rid = 10, imgN = 0;
  const relId = (type, target, ext) => { const id = 'rId' + (++rid); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${xe(target)}"${ext ? ' TargetMode="External"' : ''}/>`); return id; };
  const nums = new Map(); // id de lista → numId
  const numId = (list) => { if (!nums.has(list.id)) nums.set(list.id, { n: nums.size + 1, type: list.type }); return nums.get(list.id).n; };

  const rPr = f => {
    if (!f) return '';
    let x = '';
    if (f.font) x += `<w:rFonts w:ascii="${xe(f.font)}" w:hAnsi="${xe(f.font)}" w:cs="${xe(f.font)}"/>`;
    if (f.b) x += '<w:b/><w:bCs/>'; else if (f.b === 0) x += '<w:b w:val="0"/>';
    if (f.i) x += '<w:i/><w:iCs/>';
    if (f.s) x += '<w:strike/>';
    if (f.color) x += `<w:color w:val="${f.color}"/>`;
    if (f.size) x += `<w:sz w:val="${Math.round(f.size * 2)}"/><w:szCs w:val="${Math.round(f.size * 2)}"/>`;
    const hl = f.bg && Object.entries(HL).find(([, v]) => v === f.bg);
    if (hl) x += `<w:highlight w:val="${hl[0]}"/>`;
    if (f.u || f.href) x += '<w:u w:val="single"/>';
    if (f.bg && !hl) x += `<w:shd w:val="clear" w:color="auto" w:fill="${f.bg}"/>`;
    if (f.va) x += `<w:vertAlign w:val="${f.va === 'sup' ? 'superscript' : 'subscript'}"/>`;
    if (f.href && !f.color) x += '';
    return x ? `<w:rPr>${f.href ? '<w:rStyle w:val="Hyperlink"/>' : ''}${x}</w:rPr>` : (f.href ? '<w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>' : '');
  };
  const runs = async items => {
    let x = '', link = null, buf = '';
    const close = () => { if (link){ x += `<w:hyperlink r:id="${link.id}" w:history="1">${buf}</w:hyperlink>`; link = null; buf = ''; } };
    for (const it of items){
      const href = it.f?.href;
      if ((link && link.href !== href) || (!href && link)) close();
      if (href && !link){ link = { href, id: /^#/.test(href) ? null : relId('hyperlink', href, true) }; if (!link.id) link = null; }
      let r = '';
      if (it.t === 'text') r = `<w:r>${rPr(it.f)}<w:t xml:space="preserve">${xe(it.s)}</w:t></w:r>`;
      else if (it.t === 'tab') r = `<w:r>${rPr(it.f)}<w:tab/></w:r>`;
      else if (it.t === 'br') r = '<w:r><w:br/></w:r>';
      else if (it.t === 'img'){
        const im = await imgBytes(it.el, contentPx); if (!im) continue;
        imgN++; const name = `image${imgN}.${im.ext === 'jpeg' ? 'jpg' : im.ext}`; media.push([name, im.data]);
        const id = relId('image', 'media/' + name), cx = px2emu(im.w), cy = px2emu(im.h);
        r = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgN}" name="Imagen ${imgN}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${imgN}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
      }
      if (link) buf += r; else x += r;
    }
    close();
    return x;
  };
  const STY = { p: null, h1: 'Heading1', h2: 'Heading2', h3: 'Heading3', h4: 'Heading4', title: 'Title', subtitle: 'Subtitle', pre: 'Code' };
  let breakNext = false;
  const para = async (b) => {
    let pp = '';
    const sty = b.quote && b.tag === 'p' ? 'Quote' : STY[b.tag];
    if (sty) pp += `<w:pStyle w:val="${sty}"/>`;
    else if (b.list) pp += '<w:pStyle w:val="ListParagraph"/>';
    if (breakNext){ pp += '<w:pageBreakBefore/>'; breakNext = false; }
    if (b.list && !b.list.cont) pp += `<w:numPr><w:ilvl w:val="${Math.min(8, b.list.lvl)}"/><w:numId w:val="${numId(b.list)}"/></w:numPr>`;
    const sp = [];
    if (b.lh) sp.push(`w:line="${Math.round(b.lh * 240)}" w:lineRule="auto"`);
    if (b.mb0) sp.push('w:after="0"');
    if (sp.length) pp += `<w:spacing ${sp.join(' ')}/>`;
    if (b.list && b.list.cont) pp += `<w:ind w:left="${720 * (b.list.lvl + 1)}"/>`;
    else if (b.indent && !b.list) pp += `<w:ind w:left="${Math.round(b.indent * 20)}"/>`;
    if (b.align && b.align !== 'left') pp += `<w:jc w:val="${b.align === 'justify' ? 'both' : b.align}"/>`;
    return `<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ''}${await runs(b.items)}</w:p>`;
  };
  const table = async (t, width) => {
    const colW = Math.floor(width / t.ncols);
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${width}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="${t.rows[0]?.head ? 1 : 0}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${Array.from({ length: t.ncols }, () => `<w:gridCol w:w="${colW}"/>`).join('')}</w:tblGrid>`;
    for (let r = 0; r < t.rows.length; r++){
      const row = t.rows[r];
      x += `<w:tr>${row.head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}`;
      // recorrer la cuadrícula para poner las celdas «continuación» de las combinadas hacia abajo
      let c = 0; const cells = [...row.cells];
      while (c < t.ncols){
        const cell = cells.find(k => k.c === c);
        if (cell){
          let inner = ''; for (const b of cell.blocks) inner += b.k === 'table' ? await table(b, colW * cell.cs - 200) + '<w:p/>' : b.k === 'p' ? await para(b) : '';
          x += `<w:tc><w:tcPr><w:tcW w:w="${colW * cell.cs}" w:type="dxa"/>${cell.cs > 1 ? `<w:gridSpan w:val="${cell.cs}"/>` : ''}${cell.rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${cell.th ? '<w:shd w:val="clear" w:color="auto" w:fill="F3F0EC"/>' : ''}</w:tcPr>${inner || '<w:p/>'}</w:tc>`;
          c += cell.cs;
        } else if (t.grid[r]?.[c] === 'v'){
          // buscar cuántas columnas ocupa la celda de arriba que baja hasta aquí
          let up = r - 1, span = 1; while (up >= 0 && t.grid[up][c] === 'v') up--;
          const origin = up >= 0 && t.rows[up].cells.find(k => k.c === c); span = origin ? origin.cs : 1;
          x += `<w:tc><w:tcPr><w:tcW w:w="${colW * span}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}<w:vMerge/></w:tcPr><w:p/></w:tc>`;
          c += span;
        } else { x += `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`; c++; }
      }
      x += '</w:tr>';
    }
    return x + '</w:tbl>';
  };
  let body = '';
  for (const b of blocks){
    if (b.k === 'break'){ breakNext = true; continue; }
    if (b.k === 'hr'){ body += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="BBBBBB"/></w:pBdr></w:pPr></w:p>'; continue; }
    if (b.k === 'table'){ if (breakNext){ body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'; breakNext = false; } body += await table(b, contentTw) + '<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>'; continue; }
    body += await para(b);
  }
  if (breakNext) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const P = doc.page, hasFoot = P.nums || P.foot, hasHead = !!P.head;
  const footId = hasFoot ? relId('footer', 'footer1.xml') : null, headId = hasHead ? relId('header', 'header1.xml') : null;
  const sect = `<w:sectPr>${headId ? `<w:headerReference w:type="default" r:id="${headId}"/>` : ''}${footId ? `<w:footerReference w:type="default" r:id="${footId}"/>` : ''}<w:pgSz w:w="${mm2tw(pwmm)}" w:h="${mm2tw(phmm)}"${P.orient === 'h' ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mm2tw(m[0])}" w:right="${mm2tw(m[1])}" w:bottom="${mm2tw(m[2])}" w:left="${mm2tw(m[3])}" w:header="${mm2tw(Math.max(5, m[0] / 2))}" w:footer="${mm2tw(Math.max(5, m[2] / 2))}" w:gutter="0"/></w:sectPr>`;
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS_DOCX}><w:body>${body}${sect}</w:body></w:document>`);

  // numeración: una lista de viñetas y una de números, y un «num» por cada lista del documento (así cada una empieza en 1)
  const bul = ['•', '◦', '▪'], fmtN = ['decimal', 'lowerLetter', 'lowerRoman'];
  const lvls = kind => Array.from({ length: 9 }, (_, l) => `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${kind === 'ul' ? 'bullet' : fmtN[l % 3]}"/><w:lvlText w:val="${kind === 'ul' ? bul[l % 3] : `%${l + 1}.`}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (l + 1)}" w:hanging="360"/></w:pPr>${kind === 'ul' ? `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>` : ''}</w:lvl>`).join('');
  let numXml = `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('ul')}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls('ol')}</w:abstractNum>`;
  nums.forEach(v => numXml += `<w:num w:numId="${v.n}"><w:abstractNumId w:val="${v.type === 'ul' ? 0 : 1}"/>${v.type === 'ol' ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' : ''}</w:num>`);
  zip.file('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering ${NS_DOCX}>${numXml}</w:numbering>`);

  const base = doc.base, bf = xe(base.font), bs = Math.round(base.size * 2);
  const hs = (id, name, sz, extra = '', ppr = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/>${ppr}</w:pPr><w:rPr>${extra}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`;
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS_DOCX}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${bf}" w:hAnsi="${bf}" w:eastAsia="${bf}" w:cs="${bf}"/><w:sz w:val="${bs}"/><w:szCs w:val="${bs}"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
${hs('Title', 'Title', 52, '', '<w:spacing w:after="80"/>')}
${hs('Subtitle', 'Subtitle', 30, '<w:color w:val="666666"/>', '<w:spacing w:after="240"/>')}
${hs('Heading1', 'heading 1', 40, '<w:b/><w:bCs/>', '<w:spacing w:before="160" w:after="120"/><w:outlineLvl w:val="0"/>')}
${hs('Heading2', 'heading 2', 30, '<w:b/><w:bCs/>', '<w:spacing w:before="120" w:after="120"/><w:outlineLvl w:val="1"/>')}
${hs('Heading3', 'heading 3', 25, '<w:b/><w:bCs/>', '<w:spacing w:before="80" w:after="120"/><w:outlineLvl w:val="2"/>')}
${hs('Heading4', 'heading 4', bs, '<w:b/><w:bCs/><w:i/><w:iCs/>', '<w:spacing w:before="80" w:after="120"/><w:outlineLvl w:val="3"/>')}
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="C9C1B8"/></w:pBdr><w:ind w:left="300"/></w:pPr><w:rPr><w:color w:val="444444"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F5F3F0"/><w:spacing w:after="120" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/><w:contextualSpacing/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr><w:rPr><w:color w:val="777777"/><w:sz w:val="18"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="777777"/><w:sz w:val="18"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="1155CC"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="9C958D"/><w:left w:val="single" w:sz="4" w:space="0" w:color="9C958D"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="9C958D"/><w:right w:val="single" w:sz="4" w:space="0" w:color="9C958D"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="9C958D"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="9C958D"/></w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`);
  // pie: [tab] texto centrado [tab] número a la derecha
  if (footId) zip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ${NS_DOCX}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="center" w:pos="${Math.round(contentTw / 2)}"/><w:tab w:val="right" w:pos="${contentTw}"/></w:tabs><w:jc w:val="left"/></w:pPr><w:r><w:tab/></w:r>${P.foot ? `<w:r><w:t xml:space="preserve">${xe(P.foot)}</w:t></w:r>` : ''}<w:r><w:tab/></w:r>${P.nums ? '<w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>' : ''}</w:p></w:ftr>`);
  if (headId) zip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr ${NS_DOCX}><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr><w:r><w:t xml:space="preserve">${xe(P.head)}</w:t></w:r></w:p></w:hdr>`);
  zip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings ${NS_DOCX}><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  media.forEach(([n, d]) => zip.file('word/media/' + n, d));
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>${rels.join('')}</Relationships>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  zip.file('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(doc.name)}</dc:title><dc:creator>/pluma</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`);
  zip.file('docProps/app.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>/pluma</Application></Properties>`);
  const exts = new Set(media.map(([n]) => n.split('.').pop()));
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${[...exts].map(e => `<Default Extension="${e}" ContentType="image/${e === 'jpg' ? 'jpeg' : e}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>${footId ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : ''}${headId ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' });
};

/* ---------- Leer Word ---------- */
const kidsL = (el, ...names) => el ? [...el.children].filter(c => names.includes(c.localName)) : [];
const kidL = (el, name) => el ? [...el.children].find(c => c.localName === name) : null;
const wv = (el, a = 'val') => el ? (el.getAttributeNS(W, a) ?? el.getAttribute('w:' + a)) : null;
const onOff = el => el ? !/^(0|false|off|none)$/.test(wv(el) ?? 'true') : undefined;

Fmt.fromDocx = async function(buf){
  const zip = await JSZip.loadAsync(buf);
  const P = new DOMParser(), xml = async p => { const f = zip.file(p); return f ? P.parseFromString(await f.async('string'), 'application/xml') : null; };
  const main = await xml('word/document.xml'); if (!main) throw new Error('No parece un documento de Word.');
  const relsX = await xml('word/_rels/document.xml.rels');
  const rels = {}; relsX && [...relsX.getElementsByTagName('Relationship')].forEach(r => rels[r.getAttribute('Id')] = { t: r.getAttribute('Target'), ext: r.getAttribute('TargetMode') === 'External' });
  // tema: las letras «del tema»
  const theme = await xml('word/theme/theme1.xml'); const tf = {};
  if (theme){ const mj = theme.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 'majorFont')[0], mn = theme.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 'minorFont')[0]; tf.major = kidL(mj, 'latin')?.getAttribute('typeface'); tf.minor = kidL(mn, 'latin')?.getAttribute('typeface'); }
  const fontOf = rf => { if (!rf) return null; const a = wv(rf, 'ascii') || wv(rf, 'hAnsi'); if (a) return a; const t = wv(rf, 'asciiTheme') || wv(rf, 'hAnsiTheme'); return t ? (/major/.test(t) ? tf.major : tf.minor) : null; };
  // estilos
  const stylesX = await xml('word/styles.xml'); const styles = {};
  let base = { font: 'Calibri', size: 11 };
  if (stylesX){
    const dd = stylesX.getElementsByTagNameNS(W, 'rPrDefault')[0]; const dr = kidL(dd, 'rPr');
    if (dr){ const f = fontOf(kidL(dr, 'rFonts')); if (f) base.font = f; const sz = wv(kidL(dr, 'sz')); if (sz) base.size = +sz / 2; else base.size = 10; }
    [...stylesX.getElementsByTagNameNS(W, 'style')].forEach(s => styles[wv(s, 'styleId')] = { type: wv(s, 'type'), name: (wv(kidL(s, 'name')) || '').toLowerCase(), based: wv(kidL(s, 'basedOn')), pPr: kidL(s, 'pPr'), rPr: kidL(s, 'rPr'), def: wv(s, 'default') === '1' });
    const normal = Object.values(styles).find(s => s.type === 'paragraph' && s.def);
    if (normal?.rPr){ const f = fontOf(kidL(normal.rPr, 'rFonts')); if (f) base.font = f; const sz = wv(kidL(normal.rPr, 'sz')); if (sz) base.size = +sz / 2; }
  }
  const chain = id => { const out = []; let s = styles[id], g = 0; while (s && g++ < 20){ out.push(s); s = styles[s.based]; } return out; };
  const kindOf = id => {
    for (const s of chain(id)){
      const n = s.name, ol = wv(kidL(s.pPr, 'outlineLvl'));
      let m = n.match(/^(heading|título|titulo|encabezado)\s*(\d)/); if (m) return 'h' + Math.min(4, +m[2]);
      if (/^(title|título|titulo)$/.test(n)) return 'title';
      if (/^(subtitle|subtítulo|subtitulo)$/.test(n)) return 'subtitle';
      if (/^(quote|intense quote|cita|cita destacada)$/.test(n)) return 'blockquote';
      if (/^(code|html preformatted|código)$/.test(n)) return 'pre';
      if (ol != null && +ol < 4) return 'h' + (+ol + 1);
    }
    return 'p';
  };
  // numeración
  const numX = await xml('word/numbering.xml'); const absFmt = {}, numAbs = {};
  if (numX){
    [...numX.getElementsByTagNameNS(W, 'abstractNum')].forEach(a => { const id = wv(a, 'abstractNumId'); absFmt[id] = {}; kidsL(a, 'lvl').forEach(l => absFmt[id][wv(l, 'ilvl')] = wv(kidL(l, 'numFmt'))); });
    [...numX.getElementsByTagNameNS(W, 'num')].forEach(n => numAbs[wv(n, 'numId')] = wv(kidL(n, 'abstractNumId')));
  }
  const listType = (numId, lvl) => { const f = absFmt[numAbs[numId]]?.[lvl] || absFmt[numAbs[numId]]?.['0']; return f === 'bullet' || f === 'none' ? 'ul' : 'ol'; };
  // imágenes
  const imgCache = {};
  const imgSrc = async rid => {
    if (imgCache[rid]) return imgCache[rid];
    const r = rels[rid]; if (!r || r.ext) return null;
    const path = ('word/' + r.t).replace(/word\/\.\.\//, '').replace(/\/\.\//g, '/'), f = zip.file(path) || zip.file(r.t.replace(/^\//, ''));
    if (!f) return null;
    const ext = path.split('.').pop().toLowerCase(), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
    if (!mime) return null;
    return imgCache[rid] = `data:${mime};base64,${await f.async('base64')}`;
  };
  // página
  const sect = [...main.getElementsByTagNameNS(W, 'sectPr')].pop();
  const page = { size: 'A4', orient: 'v', m: [25, 25, 25, 25], nums: false };
  if (sect){
    const sz = kidL(sect, 'pgSz'), mg = kidL(sect, 'pgMar');
    if (sz){ let w = tw2mm(wv(sz, 'w')), h = tw2mm(wv(sz, 'h')); if (w > h){ page.orient = 'h'; [w, h] = [h, w]; } let best = 'A4', d = 1e9; Object.entries(PAPER).forEach(([k, [a, b]]) => { const x = Math.abs(a - w) + Math.abs(b - h); if (x < d){ d = x; best = k; } }); page.size = best; }
    if (mg) page.m = ['top', 'right', 'bottom', 'left'].map(k => Math.round(tw2mm(wv(mg, k) ?? wv(mg, k === 'left' ? 'start' : k === 'right' ? 'end' : k) ?? 1418) * 10) / 10);
    // encabezado y pie: el texto, y si el pie lleva el número de página
    const hf = async ref => {
      const id = ref && (ref.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || ref.getAttribute('r:id'));
      const r = id && rels[id]; if (!r) return null;
      const x = await xml('word/' + r.t.replace(/^\//, '')); if (!x) return null;
      let txt = '', num = false, inF = 0, fld = null;
      const walk = el => { for (const c of el.children){
        const ln = c.localName;
        if (ln === 'fldSimple'){ if (/PAGE/.test(wv(c, 'instr') || '')) num = true; continue; }
        if (ln === 'fldChar'){ const t = wv(c, 'fldCharType'); if (t === 'begin') fld = { instr: '', on: false }; else if (t === 'separate' && fld) fld.on = true; else if (t === 'end') fld = null; continue; }
        if (ln === 'instrText'){ if (fld){ fld.instr += c.textContent; if (/\bPAGE\b/.test(fld.instr)) num = true; } continue; }
        if (ln === 't'){ if (!fld) txt += c.textContent; continue; }
        if (ln === 'tab'){ if (!fld) txt += ' '; continue; }
        if (ln === 'p' && txt && !/\s$/.test(txt)) txt += ' ';
        walk(c);
      } };
      walk(x.documentElement);
      return { txt: txt.replace(/\s+/g, ' ').trim(), num };
    };
    const pick = name => kidsL(sect, name).find(r => (wv(r, 'type') || 'default') === 'default') || kidsL(sect, name)[0];
    const H = await hf(pick('headerReference')), F = await hf(pick('footerReference'));
    page.head = H?.txt || ''; page.foot = F?.txt || ''; page.nums = !!(F?.num || H?.num);
  }
  const contentMm = (page.orient === 'h' ? PAPER[page.size][1] : PAPER[page.size][0]) - page.m[1] - page.m[3];

  // propiedades de letra → estilo CSS (solo lo que cambia respecto a la letra del documento)
  const rprCss = (rPr, acc) => {
    if (!rPr) return acc;
    const b = kidL(rPr, 'b'); if (b) acc.b = onOff(b);
    const i = kidL(rPr, 'i'); if (i) acc.i = onOff(i);
    const u = kidL(rPr, 'u'); if (u) acc.u = !/^(none|0)$/.test(wv(u) || 'single');
    const s = kidL(rPr, 'strike') || kidL(rPr, 'dstrike'); if (s) acc.s = onOff(s);
    const c = wv(kidL(rPr, 'color')); if (c && c !== 'auto') acc.color = c;
    const sz = wv(kidL(rPr, 'sz')); if (sz) acc.size = +sz / 2;
    const f = fontOf(kidL(rPr, 'rFonts')); if (f) acc.font = f;
    const hl = wv(kidL(rPr, 'highlight')); if (hl && HL[hl]) acc.bg = HL[hl];
    const shd = kidL(rPr, 'shd'); if (shd){ const fl = wv(shd, 'fill'); if (fl && fl !== 'auto' && fl !== 'FFFFFF') acc.bg = fl; }
    const va = wv(kidL(rPr, 'vertAlign')); if (va) acc.va = va === 'superscript' ? 'sup' : va === 'subscript' ? 'sub' : null;
    const vanish = kidL(rPr, 'vanish'); if (vanish && onOff(vanish)) acc.hidden = true;
    return acc;
  };
  const wrap = (html, f) => {
    if (!html) return '';
    const st = [];
    if (f.color && f.color !== '000000') st.push('color:#' + f.color);
    if (f.bg) st.push('background-color:#' + f.bg);
    if (f.size && Math.abs(f.size - base.size) > 0.01) st.push(`font-size:${f.size}pt`);
    if (f.font && f.font.toLowerCase() !== base.font.toLowerCase()) st.push(`font-family:${f.font.includes(' ') ? `'${f.font}'` : f.font}`);
    if (st.length) html = `<span style="${esc(st.join(';'))}">${html}</span>`;
    if (f.va === 'sup') html = `<sup>${html}</sup>`; if (f.va === 'sub') html = `<sub>${html}</sub>`;
    if (f.s) html = `<s>${html}</s>`; if (f.u && !f.href) html = `<u>${html}</u>`; if (f.i) html = `<i>${html}</i>`; if (f.b) html = `<b>${html}</b>`;
    return html;
  };

  // un párrafo de Word → { kind, attrs, html, list, breakBefore, breaksInside }
  const paraRec = async (p, inHeadKind) => {
    const pPr = kidL(p, 'pPr'), sid = wv(kidL(pPr, 'pStyle')), kind = inHeadKind || kindOf(sid);
    // letra que viene del estilo del párrafo (solo para estilos que no son títulos)
    const sf = {}; if (kind === 'p') chain(sid).reverse().forEach(s => rprCss(s.rPr, sf));
    let html = '', fld = null, pieces = [];
    const runRec = async (r, extra) => {
      const rp = kidL(r, 'rPr'); const f = Object.assign({}, sf, extra);
      const rs = wv(kidL(rp, 'rStyle')); if (rs) chain(rs).reverse().forEach(s => rprCss(s.rPr, f));
      rprCss(rp, f);
      if (f.hidden) return;
      let h = '';
      for (const c of r.children){
        const ln = c.localName;
        if (ln === 'fldChar'){ const t = wv(c, 'fldCharType'); if (t === 'begin') fld = { instr: '', show: false }; else if (t === 'separate' && fld) fld.show = true; else if (t === 'end'){ if (fld?.href && fld.buf){ h += `<a href="${esc(fld.href)}">${fld.buf}</a>`; } fld = null; } continue; }
        if (ln === 'instrText'){ if (fld){ fld.instr += c.textContent; const m = fld.instr.match(/HYPERLINK\s+"([^"]+)"/); if (m) fld.href = m[1]; } continue; }
        if (fld && !fld.show) continue;
        let piece = '';
        if (ln === 't') piece = esc(c.textContent);
        else if (ln === 'tab') piece = '\t';
        else if (ln === 'noBreakHyphen') piece = '‑';
        else if (ln === 'softHyphen') piece = '';
        else if (ln === 'cr') piece = '<br>';
        else if (ln === 'br'){ if (wv(c, 'type') === 'page'){ pieces.push(html + wrap(h, f)); html = ''; h = ''; continue; } piece = '<br>'; }
        else if (ln === 'drawing' || ln === 'pict' || ln === 'object'){
          const blip = c.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/main', 'blip')[0];
          const id = blip ? (blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed') || blip.getAttribute('r:embed')) : (c.getElementsByTagName('v:imagedata')[0]?.getAttribute('r:id'));
          const src = id && await imgSrc(id);
          if (src){
            const ext = c.getElementsByTagNameNS('http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing', 'extent')[0];
            const wmm = ext ? +ext.getAttribute('cx') / 36000 : null;
            const pct = wmm ? Math.min(100, Math.round(wmm / contentMm * 100)) : 100;
            piece = `<img src="${src}" alt="" style="width:${pct}%">`;
          }
        }
        if (fld?.href){ fld.buf = (fld.buf || '') + wrap(piece, f); continue; }
        h += piece;
      }
      html += wrap(h, f);
    };
    const walk = async (el, extra) => {
      for (const c of el.children){
        const ln = c.localName;
        if (ln === 'r') await runRec(c, extra);
        else if (ln === 'hyperlink'){
          const rid = c.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || c.getAttribute('r:id');
          const href = rid && rels[rid] ? rels[rid].t : (wv(c, 'anchor') ? '#' + wv(c, 'anchor') : null);
          const before = html; html = ''; await walk(c, Object.assign({}, extra, { href })); const inner = html; html = before + (href && /^(https?:|mailto:|tel:|#)/i.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner);
        }
        else if (/^(ins|moveTo|smartTag|customXml|sdtContent|fldSimple|dir|bdo)$/.test(ln)) await walk(c, extra);
        else if (ln === 'sdt') await walk(kidL(c, 'sdtContent') || c, extra);
      }
    };
    await walk(p, {});
    pieces.push(html);
    const st = [];
    const jc = wv(kidL(pPr, 'jc')) || (() => { for (const s of chain(sid)){ const j = wv(kidL(s.pPr, 'jc')); if (j) return j; } })();
    if (jc && !/^(left|start)$/.test(jc)) st.push('text-align:' + (/both|distribute/.test(jc) ? 'justify' : /end/.test(jc) ? 'right' : jc));
    let numPr = kidL(pPr, 'numPr');
    if (!numPr) for (const s of chain(sid)){ const n = kidL(s.pPr, 'numPr'); if (n){ numPr = n; break; } }
    const numId = wv(kidL(numPr, 'numId')), ilvl = +(wv(kidL(numPr, 'ilvl')) || 0);
    const list = numId && numId !== '0' ? { numId, lvl: Math.min(8, ilvl), type: listType(numId, String(ilvl)) } : null;
    if (!list){ const ind = kidL(pPr, 'ind'); const l = ind && (wv(ind, 'left') ?? wv(ind, 'start')); if (l && +l > 100) st.push(`margin-left:${Math.round(+l / 20)}pt`); }
    const sp = kidL(pPr, 'spacing');
    if (sp){ const ln = wv(sp, 'line'), rule = wv(sp, 'lineRule'); if (ln && (!rule || rule === 'auto')){ const v = Math.round(+ln / 240 * 100) / 100; if (Math.abs(v - 1.15) > 0.04 && v > 0.5 && v < 4) st.push('line-height:' + v); } if (wv(sp, 'after') === '0' && !list) st.push('margin-bottom:0'); }
    return { kind, st: st.join(';'), pieces, list, breakBefore: onOff(kidL(pPr, 'pageBreakBefore')) };
  };

  // el cuerpo, con listas agrupadas
  const bodyHtml = async (el) => {
    const out = []; const stack = [];
    const closeLists = () => { stack.length = 0; };
    const emit = s => { closeLists(); out.push(s); };
    const blockFor = (r, inner) => {
      const cls = r.kind === 'title' || r.kind === 'subtitle' ? ` class="${r.kind}"` : '';
      const tag = r.kind === 'title' || r.kind === 'subtitle' ? 'p' : r.kind === 'blockquote' ? 'blockquote' : r.kind;
      const attr = cls + (r.st ? ` style="${esc(r.st)}"` : '');
      if (tag === 'blockquote') return `<blockquote${r.st ? ` style="${esc(r.st)}"` : ''}><p>${inner || '<br>'}</p></blockquote>`;
      return `<${tag}${attr}>${inner || '<br>'}</${tag}>`;
    };
    for (const c of el.children){
      const ln = c.localName;
      if (ln === 'p'){
        const r = await paraRec(c);
        if (r.breakBefore) emit('<hr class="salto">');
        if (r.list){
          const L = r.list.lvl;
          while (stack.length > L + 1) stack.pop();
          if (stack.length === L + 1 && (stack[L].type !== r.list.type || (L === 0 && stack[0].numId !== r.list.numId))) stack.pop();
          while (stack.length < L + 1){
            const node = { type: r.list.type, numId: r.list.numId, items: [] };
            if (!stack.length) out.push(node); else { const parent = stack[stack.length - 1]; const li = parent.items[parent.items.length - 1] || (parent.items.push({ html: '', subs: [] }), parent.items[parent.items.length - 1]); li.subs.push(node); }
            stack.push(node);
          }
          const inner = r.pieces.join('');
          const style = r.st ? ` style="${esc(r.st)}"` : '';
          stack[L].items.push({ html: style ? `<span${style}>${inner}</span>` : inner, subs: [] });
          if (r.pieces.length > 1) emit('<hr class="salto">');
          continue;
        }
        // un salto de página dentro del párrafo lo parte; los trozos vacíos junto al salto sobran
        r.pieces.forEach((pc, i) => { if (i) emit('<hr class="salto">'); if (pc || r.pieces.length === 1) emit(blockFor(r, pc)); });
      }
      else if (ln === 'tbl') emit(await tableHtml(c));
      else if (ln === 'sdt') { const inner = await bodyHtml(kidL(c, 'sdtContent') || c); emit(inner); }
      else if (/^(customXml|ins|moveTo)$/.test(ln)) emit(await bodyHtml(c));
    }
    const ser = n => typeof n === 'string' ? n : `<${n.type}>${n.items.map(it => `<li>${it.html || '<br>'}${it.subs.map(ser).join('')}</li>`).join('')}</${n.type}>`;
    return out.map(ser).join('');
  };
  const tableHtml = async (tbl) => {
    const rows = kidsL(tbl, 'tr'); const origin = {}; const outRows = [];
    for (let r = 0; r < rows.length; r++){
      const tr = rows[r], head = !!kidL(kidL(tr, 'trPr'), 'tblHeader');
      let c = 0; const cells = [];
      const gb = kidL(kidL(tr, 'trPr'), 'gridBefore'); if (gb) c += +wv(gb) || 0;
      for (const tc of kidsL(tr, 'tc', 'sdt')){
        const cell = tc.localName === 'sdt' ? kidL(kidL(tc, 'sdtContent'), 'tc') : tc; if (!cell) continue;
        const pr = kidL(cell, 'tcPr'), span = +(wv(kidL(pr, 'gridSpan')) || 1), vm = kidL(pr, 'vMerge');
        if (vm && wv(vm) !== 'restart'){ const o = origin[c]; if (o) o.rs++; c += span; continue; }
        const shd = wv(kidL(pr, 'shd'), 'fill');
        const rec = { html: await bodyHtml(cell), cs: span, rs: 1, head, bg: shd && shd !== 'auto' && shd !== 'FFFFFF' && !head ? shd : null };
        if (vm) origin[c] = rec; else delete origin[c];
        cells.push(rec); c += span;
      }
      outRows.push(cells);
    }
    return `<table><tbody>${outRows.map(cells => `<tr>${cells.map(k => { const t = k.head ? 'th' : 'td'; return `<${t}${k.cs > 1 ? ` colspan="${k.cs}"` : ''}${k.rs > 1 ? ` rowspan="${k.rs}"` : ''}${k.bg ? ` style="background-color:#${k.bg}"` : ''}>${k.html || '<p><br></p>'}</${t}>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  };
  const body = main.getElementsByTagNameNS(W, 'body')[0];
  let html = await bodyHtml(body);
  const fam = FONTS.find(f => f[0].toLowerCase() === base.font.toLowerCase());
  return { html, page, base: { font: fam ? fam[0] : base.font, size: base.size } };
};

/* =====================================================================
   LIBREOFFICE (.odt)
   ===================================================================== */
const ODF = {
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0', style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0', text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  xlink: 'http://www.w3.org/1999/xlink', svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0', meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0', dc: 'http://purl.org/dc/elements/1.1/',
};
const NS_ODT = Object.entries(ODF).map(([k, v]) => `xmlns:${k}="${v}"`).join(' ');

Fmt.toOdt = async function(doc){
  const zip = new JSZip();
  zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
  const [pwmm, phmm] = doc.dims, m = doc.page.m, contentPx = mm2px(pwmm - m[1] - m[3]);
  const root = document.createElement('div'); root.innerHTML = doc.html;
  const blocks = docBlocks(root);
  const fonts = new Set([doc.base.font, 'Courier New']);
  const auto = new Map(); let pN = 0, tN = 0;
  const autoStyle = (fam, props) => { const key = fam + JSON.stringify(props); if (!auto.has(key)) auto.set(key, { name: (fam === 'paragraph' ? 'P' : 'T') + (fam === 'paragraph' ? ++pN : ++tN), fam, props }); return auto.get(key).name; };
  const textProps = f => {
    const p = {};
    if (f.b) Object.assign(p, { 'fo:font-weight': 'bold', 'style:font-weight-asian': 'bold', 'style:font-weight-complex': 'bold' });
    if (f.i) Object.assign(p, { 'fo:font-style': 'italic', 'style:font-style-asian': 'italic', 'style:font-style-complex': 'italic' });
    if (f.u || f.href) Object.assign(p, { 'style:text-underline-style': 'solid', 'style:text-underline-width': 'auto', 'style:text-underline-color': 'font-color' });
    if (f.s) Object.assign(p, { 'style:text-line-through-style': 'solid', 'style:text-line-through-type': 'single' });
    if (f.color) p['fo:color'] = '#' + f.color; else if (f.href) p['fo:color'] = '#1155cc';
    if (f.bg) p['fo:background-color'] = '#' + f.bg;
    if (f.size) Object.assign(p, { 'fo:font-size': f.size + 'pt', 'style:font-size-asian': f.size + 'pt', 'style:font-size-complex': f.size + 'pt' });
    if (f.font){ fonts.add(f.font); p['style:font-name'] = f.font; }
    if (f.va) p['style:text-position'] = f.va === 'sup' ? 'super 58%' : 'sub 58%';
    return p;
  };
  const pics = []; let picN = 0;
  const runs = async items => {
    let x = '', link = null, buf = '';
    const close = () => { if (link){ x += `<text:a xlink:type="simple" xlink:href="${xe(link)}">${buf}</text:a>`; link = null; buf = ''; } };
    for (const it of items){
      const href = it.f?.href;
      if (link && link !== href) close();
      if (href && !link) link = href;
      let r = '';
      if (it.t === 'text'){
        let s = xe(it.s).replace(/ {2,}/g, sp => ' ' + `<text:s text:c="${sp.length - 1}"/>`).replace(/^ /, '<text:s/>');
        const tp = textProps(it.f || {}); r = Object.keys(tp).length ? `<text:span text:style-name="${autoStyle('text', tp)}">${s}</text:span>` : s;
      }
      else if (it.t === 'tab') r = '<text:tab/>';
      else if (it.t === 'br') r = '<text:line-break/>';
      else if (it.t === 'img'){
        const im = await imgBytes(it.el, contentPx); if (!im) continue;
        const name = `Pictures/img${++picN}.${im.ext === 'jpeg' ? 'jpg' : im.ext}`; pics.push([name, im.data, 'image/' + im.ext]);
        r = `<draw:frame draw:name="Imagen${picN}" text:anchor-type="as-char" svg:width="${cmOf(im.w)}" svg:height="${cmOf(im.h)}" draw:z-index="0"><draw:image xlink:href="${name}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame>`;
      }
      if (link) buf += r; else x += r;
    }
    close(); return x;
  };
  const PARENT = { p: 'Standard', h1: 'Heading_20_1', h2: 'Heading_20_2', h3: 'Heading_20_3', h4: 'Heading_20_4', title: 'Title', subtitle: 'Subtitle', pre: 'Preformatted_20_Text' };
  let breakNext = false;
  const para = async (b, inList, inCell) => {
    const parent = b.quote && b.tag === 'p' ? 'Quotations' : inList && b.tag === 'p' ? 'List_20_Paragraph' : inCell && b.tag === 'p' ? 'Table_20_Contents' : PARENT[b.tag];
    const pp = {};
    if (b.align && b.align !== 'left') pp['fo:text-align'] = b.align === 'justify' ? 'justify' : b.align === 'right' ? 'end' : 'center';
    if (b.indent && !inList) pp['fo:margin-left'] = (b.indent / 28.3465).toFixed(3) + 'cm';
    if (b.lh) pp['fo:line-height'] = Math.round(b.lh * 100) + '%';
    if (b.mb0) pp['fo:margin-bottom'] = '0cm';
    if (breakNext){ pp['fo:break-before'] = 'page'; breakNext = false; }
    const sn = Object.keys(pp).length ? autoStyle('paragraph', { parent, pp }) : parent;
    const inner = await runs(b.items);
    if (/^h[1-4]$/.test(b.tag)) return `<text:h text:style-name="${sn}" text:outline-level="${b.tag[1]}">${inner}</text:h>`;
    return `<text:p text:style-name="${sn}">${inner}</text:p>`;
  };
  const tableX = async (t, idx) => {
    const name = 'Tabla' + idx;
    let x = `<table:table table:name="${name}" table:style-name="Tbl"><table:table-column table:style-name="TblCol" table:number-columns-repeated="${t.ncols}"/>`;
    let headOpen = false;
    for (let r = 0; r < t.rows.length; r++){
      const row = t.rows[r];
      if (row.head && r === 0){ x += '<table:table-header-rows>'; headOpen = true; }
      if (!row.head && headOpen){ x += '</table:table-header-rows>'; headOpen = false; }
      x += '<table:table-row>';
      for (let c = 0; c < t.ncols; ){
        const cell = row.cells.find(k => k.c === c);
        if (cell){
          let inner = ''; for (const b of cell.blocks) inner += b.k === 'table' ? await tableX(b, idx + '_' + r + c) : b.k === 'p' ? await para(b, false, true) : '';
          x += `<table:table-cell table:style-name="${cell.th ? 'TblHead' : 'TblCell'}" office:value-type="string"${cell.cs > 1 ? ` table:number-columns-spanned="${cell.cs}"` : ''}${cell.rs > 1 ? ` table:number-rows-spanned="${cell.rs}"` : ''}>${inner || '<text:p/>'}</table:table-cell>`;
          for (let j = 1; j < cell.cs; j++) x += '<table:covered-table-cell/>';
          c += cell.cs;
        } else { x += t.grid[r]?.[c] ? '<table:covered-table-cell/>' : '<table:table-cell table:style-name="TblCell" office:value-type="string"><text:p/></table:table-cell>'; c++; }
      }
      x += '</table:table-row>';
    }
    if (headOpen) x += '</table:table-header-rows>';
    return x + '</table:table>';
  };
  let body = '', tables = 0;
  // las listas: se abren y cierran según el nivel de cada párrafo
  let open = [];
  const closeTo = lvl => { let s = ''; while (open.length > lvl){ s += '</text:list-item></text:list>'; open.pop(); } return s; };
  for (let i = 0; i < blocks.length; i++){
    const b = blocks[i];
    if (b.k === 'break'){ body += closeTo(0); breakNext = true; continue; }
    if (b.k === 'p' && b.list){
      const L = b.list.lvl;
      if (b.list.cont){ body += closeTo(L + 1); body += await para(b, true); continue; }
      if (open.length > L + 1) body += closeTo(L + 1);
      if (open.length === L + 1){
        if (open[L] !== b.list.id){ body += closeTo(L); }
        else { body += '</text:list-item><text:list-item>'; body += await para(b, true); continue; }
      }
      while (open.length < L + 1){
        const st = b.list.type === 'ol' ? 'LNum' : 'LBul';
        body += open.length === 0 ? `<text:list text:style-name="${st}"><text:list-item>` : `<text:list><text:list-item>`;
        open.push(open.length === L ? b.list.id : '_');
      }
      body += await para(b, true);
      continue;
    }
    body += closeTo(0);
    if (b.k === 'hr'){ body += `<text:p text:style-name="Hr"/>`; continue; }
    if (b.k === 'table'){ if (breakNext){ body += `<text:p text:style-name="${autoStyle('paragraph', { parent: 'Standard', pp: { 'fo:break-before': 'page' } })}"/>`; breakNext = false; } body += await tableX(b, ++tables); continue; }
    body += await para(b);
  }
  body += closeTo(0);
  if (breakNext) body += `<text:p text:style-name="${autoStyle('paragraph', { parent: 'Standard', pp: { 'fo:break-before': 'page' } })}"/>`;
  const attrs = o => Object.entries(o).map(([k, v]) => `${k}="${xe(v)}"`).join(' ');
  const autoX = [...auto.values()].map(s => s.fam === 'paragraph'
    ? `<style:style style:name="${s.name}" style:family="paragraph" style:parent-style-name="${s.props.parent}"><style:paragraph-properties ${attrs(s.props.pp)}/></style:style>`
    : `<style:style style:name="${s.name}" style:family="text"><style:text-properties ${attrs(s.props)}/></style:style>`).join('');
  const bul = ['•', '◦', '▪'], nf = ['1', 'a', 'i'];
  const listStyles = `<text:list-style style:name="LBul">${Array.from({ length: 10 }, (_, l) => `<text:list-level-style-bullet text:level="${l + 1}" text:bullet-char="${bul[l % 3]}"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${(0.635 * (l + 1)).toFixed(3)}cm" fo:text-indent="-0.635cm" fo:margin-left="${(0.635 * (l + 1)).toFixed(3)}cm"/></style:list-level-properties></text:list-level-style-bullet>`).join('')}</text:list-style>
<text:list-style style:name="LNum">${Array.from({ length: 10 }, (_, l) => `<text:list-level-style-number text:level="${l + 1}" style:num-suffix="." style:num-format="${nf[l % 3]}"><style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${(0.635 * (l + 1)).toFixed(3)}cm" fo:text-indent="-0.635cm" fo:margin-left="${(0.635 * (l + 1)).toFixed(3)}cm"/></style:list-level-properties></text:list-level-style-number>`).join('')}</text:list-style>`;
  const tblStyles = `<style:style style:name="Tbl" style:family="table"><style:table-properties style:width="${(contentPx * 2.54 / 96).toFixed(3)}cm" table:align="margins" fo:margin-bottom="0.212cm"/></style:style><style:style style:name="TblCol" style:family="table-column"/><style:style style:name="TblCell" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #9c958d"/></style:style><style:style style:name="TblHead" style:family="table-cell"><style:table-cell-properties fo:padding="0.1cm" fo:border="0.5pt solid #9c958d" fo:background-color="#f3f0ec"/></style:style>`;
  const fontDecl = () => `<office:font-face-decls>${[...fonts].map(f => `<style:font-face style:name="${xe(f)}" svg:font-family="${xe(/\s/.test(f) ? `'${f}'` : f)}"/>`).join('')}</office:font-face-decls>`;
  const content = `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-content ${NS_ODT} office:version="1.3">${fontDecl()}<office:automatic-styles>${autoX}${tblStyles}${listStyles}</office:automatic-styles><office:body><office:text>${body || '<text:p/>'}</office:text></office:body></office:document-content>`;
  const bf = xe(doc.base.font), bs = doc.base.size + 'pt';
  const ps = (name, disp, parent, pp, tp, extra = '') => `<style:style style:name="${name}" style:display-name="${disp}" style:family="paragraph"${parent ? ` style:parent-style-name="${parent}"` : ''} ${extra}>${pp ? `<style:paragraph-properties ${pp}/>` : ''}${tp ? `<style:text-properties ${tp}/>` : ''}</style:style>`;
  const b = 'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"';
  const sz = v => `fo:font-size="${v}pt" style:font-size-asian="${v}pt" style:font-size-complex="${v}pt"`;
  const hasFootO = doc.page.nums || doc.page.foot;
  const styles = `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-styles ${NS_ODT} office:version="1.3">${fontDecl()}<office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:hyphenation-ladder-count="no-limit" style:writing-mode="page"/><style:text-properties style:font-name="${bf}" ${sz(doc.base.size)} fo:language="es" fo:country="ES"/></style:default-style>
${ps('Standard', 'Standard', '', 'fo:margin-top="0cm" fo:margin-bottom="0.212cm" fo:line-height="115%"', '', 'style:class="text"')}
${ps('Heading', 'Heading', 'Standard', 'fo:margin-top="0.282cm" fo:margin-bottom="0.212cm" fo:keep-with-next="always"', b, 'style:next-style-name="Standard" style:class="text"')}
${ps('Heading_20_1', 'Heading 1', 'Heading', '', sz(20), 'style:default-outline-level="1" style:class="text"')}
${ps('Heading_20_2', 'Heading 2', 'Heading', '', sz(15), 'style:default-outline-level="2" style:class="text"')}
${ps('Heading_20_3', 'Heading 3', 'Heading', '', sz(12.5), 'style:default-outline-level="3" style:class="text"')}
${ps('Heading_20_4', 'Heading 4', 'Heading', '', sz(doc.base.size) + ' fo:font-style="italic"', 'style:default-outline-level="4" style:class="text"')}
${ps('Title', 'Title', 'Standard', 'fo:margin-bottom="0.141cm"', sz(26), 'style:next-style-name="Subtitle" style:class="chapter"')}
${ps('Subtitle', 'Subtitle', 'Standard', 'fo:margin-bottom="0.423cm"', sz(15) + ' fo:color="#666666"', 'style:class="chapter"')}
${ps('Quotations', 'Quotations', 'Standard', 'fo:margin-left="0.53cm" fo:padding-left="0.35cm" fo:border-left="2.25pt solid #c9c1b8"', 'fo:color="#444444"', 'style:class="html"')}
${ps('Preformatted_20_Text', 'Preformatted Text', 'Standard', 'fo:background-color="#f5f3f0" fo:line-height="100%"', 'style:font-name="Courier New" ' + sz(10), 'style:class="html"')}
${ps('Table_20_Contents', 'Table Contents', 'Standard', 'fo:margin-bottom="0cm" fo:line-height="100%"', '', 'style:class="extra"')}
${ps('List_20_Paragraph', 'List Paragraph', 'Standard', 'fo:margin-bottom="0.071cm"', '', 'style:class="list"')}
${ps('Hr', 'Horizontal Line', 'Standard', 'fo:margin-bottom="0.423cm" fo:border-bottom="0.5pt solid #bbbbbb" fo:padding="0cm"', sz(4), 'style:class="html"')}
<style:style style:name="Footer" style:display-name="Footer" style:family="paragraph" style:parent-style-name="Standard" style:class="extra"><style:paragraph-properties fo:margin-bottom="0cm"><style:tab-stops><style:tab-stop style:position="${(contentPx * 2.54 / 96 / 2).toFixed(3)}cm" style:type="center"/><style:tab-stop style:position="${(contentPx * 2.54 / 96).toFixed(3)}cm" style:type="right"/></style:tab-stops></style:paragraph-properties><style:text-properties ${sz(9)} fo:color="#777777"/></style:style>
${ps('Header', 'Header', 'Standard', 'fo:text-align="center" fo:margin-bottom="0cm"', sz(9) + ' fo:color="#777777"', 'style:class="extra"')}
</office:styles><office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="${pwmm}mm" fo:page-height="${phmm}mm" style:print-orientation="${doc.page.orient === 'h' ? 'landscape' : 'portrait'}" fo:margin-top="${doc.page.head ? Math.max(4, m[0] / 2) : m[0]}mm" fo:margin-right="${m[1]}mm" fo:margin-bottom="${hasFootO ? Math.max(4, m[2] / 2) : m[2]}mm" fo:margin-left="${m[3]}mm"/>${doc.page.head ? `<style:header-style><style:header-footer-properties fo:min-height="0cm" fo:margin-bottom="${Math.max(1, m[0] / 2 - 4)}mm"/></style:header-style>` : ''}${hasFootO ? `<style:footer-style><style:header-footer-properties fo:min-height="0cm" fo:margin-top="${Math.max(1, m[2] / 2 - 4)}mm"/></style:footer-style>` : ''}</style:page-layout></office:automatic-styles>
<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1">${doc.page.head ? `<style:header><text:p text:style-name="Header">${xe(doc.page.head)}</text:p></style:header>` : ''}${hasFootO ? `<style:footer><text:p text:style-name="Footer"><text:tab/>${xe(doc.page.foot || '')}<text:tab/>${doc.page.nums ? '<text:page-number text:select-page="current">1</text:page-number>' : ''}</text:p></style:footer>` : ''}</style:master-page></office:master-styles></office:document-styles>`;
  zip.file('content.xml', content);
  zip.file('styles.xml', styles);
  zip.file('meta.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-meta ${NS_ODT} office:version="1.3"><office:meta><meta:generator>/pluma</meta:generator><dc:title>${xe(doc.name)}</dc:title><meta:creation-date>${new Date().toISOString().slice(0, 19)}</meta:creation-date></office:meta></office:document-meta>`);
  pics.forEach(([n, d]) => zip.file(n, d));
  zip.file('META-INF/manifest.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>${pics.map(([n, , t]) => `<manifest:file-entry manifest:full-path="${n}" manifest:media-type="${t}"/>`).join('')}</manifest:manifest>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.oasis.opendocument.text', compression: 'DEFLATE' });
};

/* ---------- Leer LibreOffice ---------- */
Fmt.fromOdt = async function(buf){
  const zip = await JSZip.loadAsync(buf);
  const P = new DOMParser(), xml = async p => { const f = zip.file(p); return f ? P.parseFromString(await f.async('string'), 'application/xml') : null; };
  const content = await xml('content.xml'); if (!content) throw new Error('No parece un documento de LibreOffice.');
  const stylesX = await xml('styles.xml');
  const A = (el, ns, n) => el ? el.getAttributeNS(ODF[ns], n) : null;
  const styles = {}, lists = {}, fontFam = {};
  const readFonts = d => d && [...d.getElementsByTagNameNS(ODF.style, 'font-face')].forEach(f => fontFam[A(f, 'style', 'name')] = (A(f, 'svg', 'font-family') || A(f, 'style', 'name')).replace(/['"]/g, ''));
  readFonts(stylesX); readFonts(content);
  const readStyles = (d, auto) => {
    if (!d) return;
    [...d.getElementsByTagNameNS(ODF.style, 'style')].forEach(s => {
      const pp = s.getElementsByTagNameNS(ODF.style, 'paragraph-properties')[0], tp = s.getElementsByTagNameNS(ODF.style, 'text-properties')[0];
      const key = A(s, 'style', 'name');
      styles[key] = { name: key, disp: A(s, 'style', 'display-name') || key, parent: A(s, 'style', 'parent-style-name'), fam: A(s, 'style', 'family'), pp, tp, ol: A(s, 'style', 'default-outline-level'), list: A(s, 'style', 'list-style-name') };
    });
    [...d.getElementsByTagNameNS(ODF.text, 'list-style')].forEach(l => { lists[A(l, 'style', 'name')] = {}; [...l.children].forEach(x => lists[A(l, 'style', 'name')][A(x, 'text', 'level')] = x.localName.includes('bullet') ? 'ul' : x.localName.includes('number') && A(x, 'style', 'num-format') ? 'ol' : x.localName.includes('number') ? 'ul' : 'ul'); });
  };
  readStyles(stylesX); readStyles(content);
  const chain = n => { const out = []; let s = styles[n], g = 0; while (s && g++ < 20){ out.push(s); s = styles[s.parent]; } return out; };
  const kindOf = n => {
    for (const s of chain(n)){
      const d = (s.disp + ' ' + s.name).toLowerCase();
      let m = d.match(/heading[ _]+(?:20_)?(\d)/); if (m) return 'h' + Math.min(4, +m[1]);
      if (/\btitle\b/.test(d) && !/sub/.test(d)) return 'title';
      if (/subtitle/.test(d)) return 'subtitle';
      if (/quotations?|\bquote\b/.test(d)) return 'blockquote';
      if (/preformatted/.test(d)) return 'pre';
    }
    return 'p';
  };
  // base: letra y tamaño del estilo por defecto / Standard
  let base = { font: 'Liberation Serif', size: 12 };
  const ds = stylesX && [...stylesX.getElementsByTagNameNS(ODF.style, 'default-style')].find(d => A(d, 'style', 'family') === 'paragraph');
  const applyBase = tp => { if (!tp) return; const fn = A(tp, 'style', 'font-name'); if (fn) base.font = fontFam[fn] || fn; const fs = toPt(A(tp, 'fo', 'font-size')); if (fs) base.size = fs; };
  applyBase(ds?.getElementsByTagNameNS(ODF.style, 'text-properties')[0]); applyBase(styles.Standard?.tp);
  const tpOf = (tp, f) => {
    if (!tp) return f;
    const fw = A(tp, 'fo', 'font-weight'); if (fw) f.b = /bold|[6-9]00/.test(fw);
    const fs = A(tp, 'fo', 'font-style'); if (fs) f.i = /italic|oblique/.test(fs);
    const us = A(tp, 'style', 'text-underline-style'); if (us) f.u = us !== 'none';
    const ls = A(tp, 'style', 'text-line-through-style'); if (ls) f.s = ls !== 'none';
    const c = A(tp, 'fo', 'color'); if (c) f.color = c.replace('#', '').toUpperCase();
    const bg = A(tp, 'fo', 'background-color'); if (bg && bg !== 'transparent') f.bg = bg.replace('#', '').toUpperCase();
    const sz = A(tp, 'fo', 'font-size'); if (sz){ if (/%$/.test(sz)) f.size = (f.size || base.size) * parseFloat(sz) / 100; else { const p = toPt(sz); if (p) f.size = p; } }
    const fn = A(tp, 'style', 'font-name') || A(tp, 'fo', 'font-family'); if (fn) f.font = (fontFam[fn] || fn).replace(/['"]/g, '');
    const pos = A(tp, 'style', 'text-position'); if (pos){ if (/^super|^\d/.test(pos) && !/^0/.test(pos)) f.va = 'sup'; else if (/^sub|^-/.test(pos)) f.va = 'sub'; }
    return f;
  };
  const textStyle = (name, f) => { chain(name).reverse().forEach(s => tpOf(s.tp, f)); return f; };
  const wrap = (html, f) => {
    if (!html) return '';
    const st = [];
    if (f.color && f.color !== '000000') st.push('color:#' + f.color);
    if (f.bg) st.push('background-color:#' + f.bg);
    if (f.size && Math.abs(f.size - base.size) > 0.01) st.push(`font-size:${Math.round(f.size * 2) / 2}pt`);
    if (f.font && f.font.toLowerCase() !== base.font.toLowerCase()) st.push(`font-family:${f.font.includes(' ') ? `'${f.font}'` : f.font}`);
    if (st.length) html = `<span style="${esc(st.join(';'))}">${html}</span>`;
    if (f.va === 'sup') html = `<sup>${html}</sup>`; if (f.va === 'sub') html = `<sub>${html}</sub>`;
    if (f.s) html = `<s>${html}</s>`; if (f.u) html = `<u>${html}</u>`; if (f.i) html = `<i>${html}</i>`; if (f.b) html = `<b>${html}</b>`;
    return html;
  };
  const pageEl = stylesX && [...stylesX.getElementsByTagNameNS(ODF.style, 'master-page')][0];
  const layout = pageEl && [...stylesX.getElementsByTagNameNS(ODF.style, 'page-layout')].find(l => A(l, 'style', 'name') === A(pageEl, 'style', 'page-layout-name'));
  const hfText = el => { if (!el) return ''; const c = el.cloneNode(true); [...c.getElementsByTagNameNS(ODF.text, 'page-number'), ...c.getElementsByTagNameNS(ODF.text, 'page-count')].forEach(x => x.remove()); return [...c.getElementsByTagNameNS(ODF.text, 'p')].map(p => p.textContent).join(' ').replace(/\s+/g, ' ').trim(); };
  const hdrEl = pageEl && [...pageEl.children].find(c => c.localName === 'header'), ftrEl = pageEl && [...pageEl.children].find(c => c.localName === 'footer');
  const page = { size: 'A4', orient: 'v', m: [20, 20, 20, 20], nums: !!(pageEl && pageEl.getElementsByTagNameNS(ODF.text, 'page-number').length), head: hfText(hdrEl), foot: hfText(ftrEl) };
  const lp = layout?.getElementsByTagNameNS(ODF.style, 'page-layout-properties')[0];
  if (lp){
    let w = toPt(A(lp, 'fo', 'page-width')) / 2.83465, h = toPt(A(lp, 'fo', 'page-height')) / 2.83465;
    if (w && h){ if (w > h){ page.orient = 'h'; [w, h] = [h, w]; } let best = 'A4', d = 1e9; Object.entries(PAPER).forEach(([k, [a, b]]) => { const x = Math.abs(a - w) + Math.abs(b - h); if (x < d){ d = x; best = k; } }); page.size = best; }
    page.m = ['top', 'right', 'bottom', 'left'].map(k => { const v = toPt(A(lp, 'fo', 'margin-' + k)); return v != null ? Math.round(v / 2.83465 * 10) / 10 : 20; });
    // con pie de página, el margen de abajo de verdad incluye el pie
    const hp = hdrEl && layout.getElementsByTagNameNS(ODF.style, 'header-style')[0]?.getElementsByTagNameNS(ODF.style, 'header-footer-properties')[0];
    if (hp) page.m[0] = Math.round((page.m[0] + (toPt(A(hp, 'fo', 'margin-bottom')) || 0) / 2.83465 + Math.max(4, (toPt(A(hp, 'fo', 'min-height')) || 0) / 2.83465)) * 10) / 10;
    const fp = ftrEl && layout.getElementsByTagNameNS(ODF.style, 'footer-style')[0]?.getElementsByTagNameNS(ODF.style, 'header-footer-properties')[0];
    if (fp) page.m[2] = Math.round((page.m[2] + (toPt(A(fp, 'fo', 'margin-top')) || 0) / 2.83465 + Math.max(4, (toPt(A(fp, 'fo', 'min-height')) || 0) / 2.83465)) * 10) / 10;
  }
  const contentMm = (page.orient === 'h' ? PAPER[page.size][1] : PAPER[page.size][0]) - page.m[1] - page.m[3];
  const imgs = {};
  const pic = async href => {
    if (!href || imgs[href]) return imgs[href];
    const f = zip.file(href.replace(/^\.\//, '')); if (!f) return null;
    const ext = href.split('.').pop().toLowerCase(), mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
    if (!mime) return null;
    return imgs[href] = `data:${mime};base64,${await f.async('base64')}`;
  };
  const inline = async (el, f) => {
    let h = '';
    for (const n of el.childNodes){
      if (n.nodeType === 3){ h += wrap(esc(n.data), f); continue; }
      if (n.nodeType !== 1) continue;
      const ln = n.localName;
      if (ln === 's') h += wrap(' '.repeat(+(A(n, 'text', 'c') || 1)), f);
      else if (ln === 'tab') h += wrap('\t', f);
      else if (ln === 'line-break') h += '<br>';
      else if (ln === 'span') h += await inline(n, textStyle(A(n, 'text', 'style-name'), Object.assign({}, f)));
      else if (ln === 'a'){ const href = n.getAttributeNS(ODF.xlink, 'href'); const inner = await inline(n, Object.assign({}, f, n.getAttribute('text:style-name') ? textStyle(A(n, 'text', 'style-name'), {}) : {})); h += href && /^(https?:|mailto:|tel:|#)/i.test(href) ? `<a href="${esc(href)}">${inner}</a>` : inner; }
      else if (ln === 'frame'){
        const im = n.getElementsByTagNameNS(ODF.draw, 'image')[0];
        const src = im && await pic(im.getAttributeNS(ODF.xlink, 'href'));
        if (src){ const w = toPt(A(n, 'svg', 'width')); const pct = w ? Math.min(100, Math.round(w / 2.83465 / contentMm * 100)) : 100; h += `<img src="${src}" alt="" style="width:${pct}%">`; }
      }
      else if (/^(note|annotation|bookmark|bookmark-start|bookmark-end|soft-page-break|reference-mark|sequence-decls|tracked-changes|change-start|change-end|change)$/.test(ln)) continue;
      else h += await inline(n, f);
    }
    return h;
  };
  const paraHtml = async (p) => {
    const sn = A(p, 'text', 'style-name'), ch = chain(sn);
    let kind = p.localName === 'h' ? 'h' + Math.min(4, +(A(p, 'text', 'outline-level') || 1)) : kindOf(sn);
    const st = []; let brk = false;
    for (const s of ch.slice().reverse()){
      const pp = s.pp; if (!pp) continue;
      const ta = A(pp, 'fo', 'text-align'); if (ta) st.align = /center/.test(ta) ? 'center' : /end|right/.test(ta) ? 'right' : /justify/.test(ta) ? 'justify' : null;
      const ml = toPt(A(pp, 'fo', 'margin-left')); if (ml != null && s.name !== 'Quotations') st.ml = ml;
      const lh = A(pp, 'fo', 'line-height'); if (lh && /%$/.test(lh)) st.lh = parseFloat(lh) / 100;
      if (A(pp, 'fo', 'break-before') === 'page' && s === ch[0]) brk = true;
    }
    const css = []; if (st.align) css.push('text-align:' + st.align); if (st.ml > 2 && kind === 'p') css.push(`margin-left:${Math.round(st.ml)}pt`); if (st.lh && Math.abs(st.lh - 1.15) > 0.04 && Math.abs(st.lh - 1) > 0.01) css.push('line-height:' + st.lh);
    const f = kind === 'p' || kind === 'blockquote' ? textStyle(sn, {}) : {};
    const inner = await inline(p, f);
    return { kind, css: css.join(';'), inner, brk };
  };
  const block = r => {
    const attr = (r.kind === 'title' || r.kind === 'subtitle' ? ` class="${r.kind}"` : '') + (r.css ? ` style="${esc(r.css)}"` : '');
    if (r.kind === 'blockquote') return `<blockquote><p${r.css ? ` style="${esc(r.css)}"` : ''}>${r.inner || '<br>'}</p></blockquote>`;
    const tag = r.kind === 'title' || r.kind === 'subtitle' ? 'p' : r.kind;
    return `<${tag}${attr}>${r.inner || '<br>'}</${tag}>`;
  };
  const listHtml = async (l, lvl, styleName) => {
    const sn = A(l, 'text', 'style-name') || styleName;
    const type = (lists[sn] || {})[String(lvl)] || (lists[sn] || {})['1'] || 'ul';
    let h = `<${type}>`;
    for (const it of l.children){
      if (it.localName !== 'list-item' && it.localName !== 'list-header') continue;
      let li = '', first = true;
      for (const c of it.children){
        if (c.localName === 'p' || c.localName === 'h'){ const r = await paraHtml(c); li += first ? (r.css ? `<span style="${esc(r.css)}">${r.inner}</span>` : r.inner) : `<p>${r.inner || '<br>'}</p>`; first = false; }
        else if (c.localName === 'list') li += await listHtml(c, lvl + 1, sn);
      }
      h += `<li>${li || '<br>'}</li>`;
    }
    return h + `</${type}>`;
  };
  const tableHtml = async t => {
    let h = '<table><tbody>';
    const rows = [...t.getElementsByTagNameNS(ODF.table, 'table-row')].filter(r => r.closest ? r.parentNode.closest?.('table\\:table') !== null || true : true).filter(r => { let p = r.parentNode; while (p && p.localName !== 'table') p = p.parentNode; return p === t; });
    for (const r of rows){
      const head = r.parentNode.localName === 'table-header-rows';
      h += '<tr>';
      for (const c of r.children){
        if (c.localName !== 'table-cell') continue;
        const cs = +(A(c, 'table', 'number-columns-spanned') || 1), rs = +(A(c, 'table', 'number-rows-spanned') || 1), rep = Math.min(50, +(A(c, 'table', 'number-columns-repeated') || 1));
        const inner = await bodyHtml(c);
        for (let k = 0; k < rep; k++) h += `<${head ? 'th' : 'td'}${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${inner || '<p><br></p>'}</${head ? 'th' : 'td'}>`;
      }
      h += '</tr>';
    }
    return h + '</tbody></table>';
  };
  const bodyHtml = async el => {
    let h = '';
    for (const c of el.children){
      const ln = c.localName;
      if (ln === 'p' || ln === 'h'){ const r = await paraHtml(c); if (r.brk && h) h += '<hr class="salto">'; h += block(r); }
      else if (ln === 'list') h += await listHtml(c, 1);
      else if (ln === 'table') h += await tableHtml(c);
      else if (/^(section|index-body|table-of-content|alphabetical-index|illustration-index|deletion|insertion)$/.test(ln)) h += await bodyHtml(c);
      else if (/^(table-of-content|user-index)$/.test(ln)) h += await bodyHtml(c);
    }
    return h;
  };
  const text = content.getElementsByTagNameNS(ODF.office, 'text')[0];
  const html = await bodyHtml(text);
  const fam = FONTS.find(f => f[0].toLowerCase() === base.font.toLowerCase());
  return { html, page, base: { font: fam ? fam[0] : base.font, size: base.size } };
};

/* ---------- Texto, Markdown y HTML (solo abrir) ---------- */
Fmt.fromText = s => ({ html: s.replace(/\r\n?/g, '\n').split('\n').map(l => `<p>${l ? esc(l) : '<br>'}</p>`).join('') });
Fmt.fromMd = s => {
  const inl = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/__([^_]+)__/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, a, b) => /^(https?:|mailto:)/.test(b) ? `<a href="${b}">${a}</a>` : a);
  let h = '', list = null, code = null;
  const close = () => { if (list){ h += `</${list}>`; list = null; } };
  for (const line of s.replace(/\r\n?/g, '\n').split('\n')){
    if (code !== null){ if (/^```/.test(line)){ h += `<pre>${esc(code)}</pre>`; code = null; } else code += (code ? '\n' : '') + line; continue; }
    if (/^```/.test(line)){ close(); code = ''; continue; }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)/))){ close(); const n = Math.min(4, m[1].length); h += `<h${n}>${inl(m[2])}</h${n}>`; }
    else if ((m = line.match(/^\s*[-*+]\s+(.*)/))){ if (list !== 'ul'){ close(); h += '<ul>'; list = 'ul'; } h += `<li>${inl(m[1])}</li>`; }
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))){ if (list !== 'ol'){ close(); h += '<ol>'; list = 'ol'; } h += `<li>${inl(m[1])}</li>`; }
    else if ((m = line.match(/^>\s?(.*)/))){ close(); h += `<blockquote><p>${inl(m[1]) || '<br>'}</p></blockquote>`; }
    else if (/^\s*(---|\*\*\*)\s*$/.test(line)){ close(); h += '<hr>'; }
    else if (!line.trim()){ close(); }
    else { close(); h += `<p>${inl(line)}</p>`; }
  }
  close(); if (code !== null) h += `<pre>${esc(code)}</pre>`;
  return { html: h || '<p><br></p>' };
};
Fmt.fromHtml = s => { const d = new DOMParser().parseFromString(s, 'text/html'); return { html: d.body.innerHTML, name: d.title || null }; };
