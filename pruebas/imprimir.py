"""Imprimir con Paged.js: monta las hojas y saca un PDF (como haría el navegador). Uso: python3 pruebas/imprimir.py [url]"""
import asyncio, sys, pathlib, subprocess
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8777/'
OUT = pathlib.Path(__file__).parent / 'salida'; OUT.mkdir(exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await (await b.new_context(viewport={'width': 1280, 'height': 900})).new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(400)
        html = (pathlib.Path(__file__).parent / 'muestra.html').read_text().replace('<p>IMG</p>', '') + ''.join(f'<p>Párrafo de relleno {i}. ' + 'Texto que llena la hoja para ver cómo se corta línea a línea entre páginas. ' * 8 + '</p>' for i in range(14))
        await pg.evaluate("h => Doc.reset({ html: h, name: 'Prueba de impresión', page: { size: 'A4', orient: 'v', m: [25,25,25,25], nums: true, head: 'Escuela de baile', foot: 'Memoria 2026' } })", html)
        await pg.evaluate("window.print = () => { window.__printed = true; }")
        await pg.evaluate("Doc.pdf()")
        await pg.wait_for_function("window.__printed === true", timeout=20000)
        n = await pg.evaluate("$$('#printRoot .pagedjs_page').length")
        await pg.pdf(path=str(OUT / 'impresion.pdf'), prefer_css_page_size=True)
        info = subprocess.run(['pdfinfo', str(OUT / 'impresion.pdf')], capture_output=True, text=True).stdout
        pages = [l for l in info.splitlines() if l.startswith('Pages') or l.startswith('Page size')]
        txt = subprocess.run(['pdftotext', '-layout', str(OUT / 'impresion.pdf'), '-'], capture_output=True, text=True).stdout
        subprocess.run(['pdftoppm', '-r', '40', '-png', '-l', '4', str(OUT / 'impresion.pdf'), str(OUT / 'impresion')])
        ok = n >= 3 and 'Escuela de baile' in txt and 'Memoria 2026' in txt and f'{n}' in txt.split('\f')[n - 1] if n else False
        print(f'Paged.js: {n} hojas · {pages} · encabezado/pie/número {"✓" if ok else "✗"}')
        await pg.evaluate("dispatchEvent(new Event('afterprint'))")
        left = await pg.evaluate("!!$('#printRoot') || $$('style[data-pagedjs-inserted-styles]').length")
        print('limpieza después de imprimir', '✓' if not left else '✗')
        print('errores:', errs or 'ninguno')
        print('TODO ✓' if ok and not left and not errs else 'HAY FALLOS')
        await b.close()
asyncio.run(main())
