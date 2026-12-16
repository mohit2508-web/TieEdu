"""Regenerate backend/src/lib/certificateFonts.ts from the frontend's @fontsource WOFF2
files, converted to TTF. Needs fontTools and brotli. Run from the repo root:
    python backend/scripts/gen-certificate-fonts.py"""
import base64, io
from fontTools.ttLib import TTFont

BASE = 'frontend/node_modules/@fontsource/'
FONTS = [
    ('POPPINS_600', 'poppins/files/poppins-latin-600-normal.woff2'),
    ('POPPINS_700', 'poppins/files/poppins-latin-700-normal.woff2'),
    ('LITERATA_600', 'literata/files/literata-latin-600-normal.woff2'),
    ('MUKTA_400', 'mukta/files/mukta-latin-400-normal.woff2'),
    ('MUKTA_600', 'mukta/files/mukta-latin-600-normal.woff2'),
    # The handwritten "TiEEdu" mark on the issuer's signature line.
    ('DANCING_700', 'dancing-script/files/dancing-script-latin-700-normal.woff2'),
]
head = open('backend/src/lib/certificateFonts.ts', encoding='utf-8').read().split('export const')[0]
out = [head.rstrip('\n'), '']
for name, path in FONTS:
    font = TTFont(BASE + path)
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    out.append(f"export const {name}_TTF_B64 =\n  '{base64.b64encode(buf.getvalue()).decode()}';\n")
open('backend/src/lib/certificateFonts.ts', 'w', encoding='utf-8').write('\n'.join(out))
