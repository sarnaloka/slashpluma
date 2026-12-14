# /pluma

Procesador de textos de la familia **/23**: una PWA que funciona sin conexión, en el iPhone y en el ordenador, con el diseño Coral de /23.

- Hojas de verdad (A4, Carta, Oficio, A5; márgenes, saltos de página, número de página) y una vista móvil que ajusta el texto a la pantalla.
- Formato, listas, tablas, imágenes, enlaces, buscar y reemplazar, recuento.
- Abre y guarda **.docx** (Word) y **.odt** (LibreOffice), y su propio formato **.prtf** (Pluma Rich Text File, sin pérdidas). Abre también .txt, .md y .html. PDF con «Imprimir o PDF».
- Guardar es como en un programa de siempre: se baja el archivo (o se escribe en su sitio en Chrome de ordenador). Mientras tanto hay una copia de seguridad en el dispositivo para no perder nada si se cierra la app.
- Todo se queda en el dispositivo: no hay servidor.

## Cómo está hecha

- `index.html`: la estructura. `css/app.css` (todo el estilo) y `css/temas.css` (oscuro y clásico).
- `js/`, cargados en este orden: `nucleo` (atajos, preferencias, tema, avisos) → `interfaz` (menús y fichas) → `editor` (el esquema de ProseMirror, órdenes de formato, teclas, pegar limpio) → `paginas` (hojas, cortes, zoom, vista móvil) → `insertar` (tablas, imágenes, enlaces) → `buscar` → `formatos` (.prtf, .docx, .odt, .txt, .md, .html) → `archivo` (nuevo, abrir, guardar, copia de seguridad) → `imprimir` (Paged.js) → `sobre` (versión, novedades, apariencia) → `arranque` (lo último).
- `vendor/`: piezas libres, todas dentro de la app: **ProseMirror** (`prosemirror.js`, el motor de edición), **Paged.js** (`paged.min.js`, las hojas al imprimir), **JSZip** y las letras Figtree y Geist Mono.
- `construir/motor/`: de dónde sale `vendor/prosemirror.js`. Para actualizarlo: `cd construir/motor && npm install && npm run build`.
- `sw.js`: modo sin conexión. **Si añades un archivo, ponlo también en su lista.**

## Versión nueva

1. `python3 construir/version.py 1.0.1` (cambia `js/sobre.js` y `sw.js` a la vez) y escribe su entrada al principio de `CHANGELOG` en `js/sobre.js` (nuevo / mejor / arreglado, para quien usa la app).
2. `pruebas/probar.sh` → todo en ✓ (hace falta Python 3, Playwright con Chromium y, para comprobar los .docx y .odt, LibreOffice).
3. Publicar solo cuando la creadora escribe **LAUNCH**.
