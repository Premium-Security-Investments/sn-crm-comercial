# Íconos de la SIIO instalable (2026-12-03): azul de la casa, «SIIO» en Montserrat Bold blanco y la raya amarilla de la
# cabecera. Uso: python3 scripts/generar-iconos-pwa.py public /ruta/a/Montserrat-Bold.ttf   (requiere Pillow).
import sys
from PIL import Image, ImageDraw, ImageFont
FUENTE = sys.argv[2] if len(sys.argv) > 2 else 'Montserrat-Bold.ttf'
AZUL, AMARILLO, BLANCO = (0, 28, 60), (255, 224, 1), (255, 255, 255)
def icono(lado, zona_segura=1.0, redondeo=0):
    im = Image.new('RGBA', (lado, lado), AZUL + (255,))
    d = ImageDraw.Draw(im)
    ancho_texto = lado * 0.62 * zona_segura
    tam = int(lado * 0.3)
    f = ImageFont.truetype(FUENTE, tam)
    while d.textlength('SIIO', font=f) > ancho_texto: tam -= 1; f = ImageFont.truetype(FUENTE, tam)
    w = d.textlength('SIIO', font=f); asc, desc = f.getmetrics()
    y = lado * 0.5 - (asc) * 0.62
    d.text(((lado - w) / 2, y), 'SIIO', font=f, fill=BLANCO)
    raya_w, raya_h = w * 0.34, max(2, round(lado * 0.028))
    ry = y + asc * 1.02
    d.rectangle([(lado - raya_w) / 2, ry, (lado + raya_w) / 2, ry + raya_h], fill=AMARILLO)
    return im
salida = sys.argv[1]
icono(512).save(f'{salida}/pwa-512x512.png', optimize=True)
icono(192).save(f'{salida}/pwa-192x192.png', optimize=True)
# Enmascarable: Android recorta en círculo o gota; el contenido va dentro del 80 % central.
icono(512, zona_segura=0.72).save(f'{salida}/pwa-maskable-512x512.png', optimize=True)
# iPhone: 180 px, sin transparencia (iOS pone su propio redondeo).
icono(180).convert('RGB').save(f'{salida}/apple-touch-icon.png', optimize=True)
print('ok')
