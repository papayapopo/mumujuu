"""สร้างไฟล์สำหรับกล่อง "ลองพิมพ์" โดยไม่ต้องปล่อยไฟล์ฟอนต์จริงขึ้นเว็บ
- fonts/<id>-<weight>-metrics.ttf : ฟอนต์ที่ลบรูปตัวอักษรออกหมด เหลือแค่ระยะและกฎวางสระ/วรรณยุกต์ (เอาไปใช้พิมพ์ไม่ได้)
- fonts/<id>-<weight>-atlas.png  : รูปตัวอักษรแต่ละตัว (ภาพ ไม่ใช่เส้นเวกเตอร์)
- fonts/<id>-<weight>-atlas.json : ตำแหน่งของแต่ละตัวในรูป
ใช้:  python3 make_tester.py <id> <weight> /path/Font.ttf   เช่น  thualantao regular ThuaLantao-Regular.ttf"""
import sys, os, json, io
import freetype
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph

fid, weight, src = sys.argv[1], sys.argv[2], sys.argv[3]
EM = 128                                   # ความละเอียดของรูปตัวอักษร (px ต่อ 1 em)
outdir = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'fonts')
base = os.path.join(outdir, f'{fid}-{weight}')

# 1) ฟอนต์ไม่มีรูปตัวอักษร
f = TTFont(src)
order = f.getGlyphOrder()
glyf = f['glyf']
for n in order:
    glyf[n] = Glyph()
for t in ('name',):
    for rec in f[t].names:
        if rec.nameID in (1, 3, 4, 6, 16):
            rec.string = {1: 'Tester', 3: 'tester', 4: 'Tester', 6: 'Tester', 16: 'Tester'}[rec.nameID]
for t in ('DSIG', 'post'):
    if t == 'post':
        f['post'].formatType = 3.0
    elif t in f:
        del f[t]
f.save(base + '-metrics.ttf')

# 2) รูปตัวอักษร
face = freetype.Face(src)
face.set_pixel_sizes(0, EM)
tiles = []
for gid in range(len(order)):
    face.load_glyph(gid, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    g = face.glyph
    bm = g.bitmap
    if bm.width == 0 or bm.rows == 0:
        continue
    im = Image.frombytes('L', (bm.width, bm.rows), bytes(bm.buffer)) if bm.pitch == bm.width else \
         Image.frombytes('L', (bm.width, bm.rows), bytes(b for r in range(bm.rows) for b in bm.buffer[r*bm.pitch:r*bm.pitch+bm.width]))
    tiles.append((gid, im, g.bitmap_left, g.bitmap_top))

W = 2048; x = y = rowh = 0; PAD = 2; pos = {}
for gid, im, l, t in sorted(tiles, key=lambda z: -z[1].height):
    if x + im.width + PAD > W:
        x = 0; y += rowh + PAD; rowh = 0
    pos[gid] = (x, y, im.width, im.height, l, t)
    x += im.width + PAD; rowh = max(rowh, im.height)
H = y + rowh
atlas = Image.new('LA', (W, H), (0, 0))
for gid, im, l, t in tiles:
    px, py = pos[gid][:2]
    atlas.paste(Image.merge('LA', (Image.new('L', im.size, 0), im)), (px, py))
atlas.save(base + '-atlas.png', optimize=True)
json.dump({'em': EM, 'upem': f['head'].unitsPerEm, 'asc': f['hhea'].ascent, 'desc': f['hhea'].descent,
           'g': {str(k): v for k, v in pos.items()}}, open(base + '-atlas.json', 'w'), separators=(',', ':'))
for ext in ('-metrics.ttf', '-atlas.png', '-atlas.json'):
    print(base + ext, os.path.getsize(base + ext))
