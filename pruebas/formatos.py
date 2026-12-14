"""Prueba de formatos: monta un documento con todo, lo guarda como .prtf/.docx/.odt, lo vuelve a abrir,
y lo pasa por LibreOffice para ver que se abre bien. Uso: python3 pruebas/formatos.py [url]"""
import asyncio, base64, sys, subprocess, pathlib, json
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777/'
OUT = pathlib.Path(__file__).parent / 'salida'; OUT.mkdir(exist_ok=True)
muestra = (pathlib.Path(__file__).parent / 'muestra.html').read_text()
async def main():
    ok = True
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1280, 'height': 900})).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(500)
        await pg.evaluate("window.PAGINA = { size: 'A4', orient: 'v', m: [25, 25, 25, 25], nums: true, head: 'Escuela de baile', foot: 'Memoria 2026' }")
        # imagen de prueba hecha en un canvas
        html = await pg.evaluate("""(h) => { const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#ffcc33'; g.fillRect(0,0,400,200); g.fillStyle = '#1b2733'; g.font = 'bold 60px sans-serif'; g.fillText('/pluma', 110, 120);
            return h.replace('<p>IMG</p>', '<p style="text-align:center"><img src="' + c.toDataURL('image/png') + '" style="width:50%"></p>'); }""", muestra)
        await pg.evaluate("h => { Doc.reset({ html: h, name: 'Muestra de formatos', page: PAGINA }); }", html)
        await pg.wait_for_timeout(400)
        before = await pg.evaluate("() => Ed.text()")
        stats0 = await pg.evaluate("() => ({ h1: $$('h1', ed).length, li: $$('li', ed).length, td: $$('td,th', ed).length, img: $$('img', ed).length, a: $$('a', ed).length, salto: $$('hr.salto', ed).length })")
        await pg.screenshot(path=str(OUT / 'muestra-editor.png'))
        for kind in ['prtf', 'docx', 'odt']:
            b64 = await pg.evaluate("""async k => { const bl = await Doc.build(k); const buf = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode(...buf.subarray(i, i + 32768)); return btoa(s); }""", kind)
            f = OUT / f'muestra.{kind}'; f.write_bytes(base64.b64decode(b64))
            # volver a abrirlo en /pluma
            r = await pg.evaluate("""async ([k, b64]) => { const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const file = new File([bin], 'muestra.' + k); await Doc.load(file); await new Promise(r => setTimeout(r, 300));
                return { text: Ed.text(), stats: { h1: $$('h1', ed).length, li: $$('li', ed).length, td: $$('td,th', ed).length, img: $$('img', ed).length, a: $$('a', ed).length, salto: $$('hr.salto', ed).length }, page: Pag.page, base: Doc.base, html: Ed.html().slice(0, 300) }; }""", [kind, b64])
            pagina = {'size': 'A4', 'orient': 'v', 'm': [25, 25, 25, 25], 'nums': True, 'head': 'Escuela de baile', 'foot': 'Memoria 2026'}
            same = r['stats'] == stats0 and r['page'] == pagina
            norm = lambda t: ' '.join(t.split())
            tsame = norm(r['text']) == norm(before)
            print(f'{kind}: {f.stat().st_size} bytes · estructura {"✓" if same else "✗ " + json.dumps(r["stats"]) + " vs " + json.dumps(stats0)} · texto {"✓" if tsame else "✗"} · página {r["page"]} · letra {r["base"]}')
            if not tsame:
                import difflib
                print('\n'.join(list(difflib.unified_diff(norm(before).split(' '), norm(r['text']).split(' '), lineterm='', n=2))[:30]))
            ok &= same and tsame
            await pg.evaluate("h => Doc.reset({ html: h, name: 'Muestra de formatos', page: PAGINA })", html)
        # LibreOffice: ¿abre los dos y cuántas páginas salen?
        for kind in ['docx', 'odt']:
            subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', str(OUT / 'lo'), str(OUT / f'muestra.{kind}')], capture_output=True, timeout=120)
            pdf = OUT / 'lo' / 'muestra.pdf'
            if pdf.exists():
                pdf.rename(OUT / 'lo' / f'muestra-{kind}.pdf')
                subprocess.run(['pdftoppm', '-r', '50', '-png', str(OUT / 'lo' / f'muestra-{kind}.pdf'), str(OUT / 'lo' / f'muestra-{kind}')])
                n = len(list((OUT / 'lo').glob(f'muestra-{kind}-*.png')))
                print(f'LibreOffice abre .{kind}: ✓ ({n} páginas)')
            else: print(f'LibreOffice abre .{kind}: ✗'); ok = False
        print('errores:', errs or 'ninguno')
        await b.close()
    print('TODO ✓' if ok and not errs else 'HAY FALLOS')
asyncio.run(main())
