# Instrucciones para trabajar en /pluma

- Habla siempre en castellano con la creadora (sarnaloka). Trabajo paso a paso: haces una parte, la enseñas y ella revisa.
- /pluma es de la familia /23: mismo diseño Coral (tokens en `css/app.css`), mismos temas (Automático, Claro, Oscuro y el Clásico escondido) y la misma manera de hacer las cosas.
- **No publiques (push) hasta que ella escriba LAUNCH.** Prepara, prueba y enséñalo antes.
- Antes de publicar: `pruebas/probar.sh` todo en ✓.
- Mantén la compatibilidad con los archivos .prtf antiguos (campo `formato`).
- Cada versión: `python3 construir/version.py X.Y.Z` y entrada nueva en `CHANGELOG` (`js/sobre.js`).
- Tiene que ir bien con el dedo (iPhone) y con teclado (Mac).
- Si creas un archivo, añádelo a `index.html` y a la lista de `sw.js`.
- El documento nunca sale del dispositivo: nada de servidores ni de librerías cargadas de fuera. Se pueden usar piezas libres (FOSS), siempre copiadas en `vendor/` y en la lista de `sw.js`, con su licencia en «Sobre /pluma → Hecho con».
- El motor es ProseMirror: el esquema y las órdenes están en `js/editor.js`; el paquete se hace con `construir/motor` (`npm run build`).
