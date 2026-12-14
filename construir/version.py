#!/usr/bin/env python3
"""Pone la versión nueva a la vez en js/sobre.js y sw.js.  Uso: python3 construir/version.py 1.0.1"""
import re, sys, datetime, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
v = sys.argv[1]
assert re.fullmatch(r'\d+\.\d+\.\d+', v), 'La versión va como 1.2.3'
s = root / 'js/sobre.js'; t = s.read_text()
t = re.sub(r"const APP_VERSION = '[^']+', APP_DATE = '[^']+'", f"const APP_VERSION = '{v}', APP_DATE = '{datetime.date.today()}'", t)
s.write_text(t)
w = root / 'sw.js'; t = w.read_text()
w.write_text(re.sub(r"const VERSION = 'pluma-[^']+'", f"const VERSION = 'pluma-{v}'", t))
print('Versión', v, '· acuérdate de su entrada en CHANGELOG (js/sobre.js)')
