#!/bin/sh
# Pruebas de /pluma. Uso: pruebas/probar.sh   (sirve la app en el puerto 8777 y lo prueba todo)
cd "$(dirname "$0")/.."
# 1. versión: sobre.js y sw.js tienen que decir lo mismo
V1=$(grep -o "APP_VERSION = '[^']*'" js/sobre.js | cut -d"'" -f2); V2=$(grep -o "pluma-[0-9.]*" sw.js | cut -d- -f2)
[ "$V1" = "$V2" ] && echo "✓ versión $V1" || { echo "✗ versión: sobre.js $V1, sw.js $V2"; exit 1; }
# 2. todo lo que carga index.html está en la lista sin conexión de sw.js
for f in $(grep -oE '(href|src)="[^"]+\.(css|js|svg|png|json)"' index.html | cut -d'"' -f2) $(ls vendor/fuentes/*.woff2 vendor/fuentes/*.css); do
  grep -q "'./$f'" sw.js || { echo "✗ falta en sw.js: $f"; exit 1; }
done; echo "✓ lista sin conexión completa"
python3 -m http.server 8777 >/dev/null 2>&1 & S=$!; sleep 1
python3 pruebas/editor.py && python3 pruebas/formatos.py && python3 pruebas/imprimir.py; R=$?
kill $S; exit $R
