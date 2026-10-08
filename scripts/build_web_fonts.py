"""Package Minecraft's unmodified bitmap glyph shapes as browser fonts.
Requires Pillow and fontTools. The source atlases remain in public/assets.
"""
from pathlib import Path
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

root = Path(__file__).resolve().parents[1] / 'public/assets'
for atlas, family, output in [('ascii.png', 'Minecraft Bitmap', 'minecraft.ttf'), ('ascii_sga.png', 'Minecraft Enchanting', 'enchanting.ttf')]:
    image = Image.open(root / atlas).convert('RGBA')
    cell = image.width // 16
    codes = range(32, 127) if atlas == 'ascii.png' else [32, *range(65,91), *range(97,123)]
    glyphs, metrics, cmap = {}, {}, {}
    pen = TTGlyphPen(None)
    glyphs['.notdef'], metrics['.notdef'] = pen.glyph(), (600,0)
    for code in codes:
        name = f'uni{code:04X}'
        pen = TTGlyphPen(None)
        width = 0
        if code != 32:
            for y in range(cell):
                for x in range(cell):
                    if image.getpixel(((code%16)*cell+x,(code//16)*cell+y))[3] > 127:
                        width = max(width, x+1)
                        px, py = x*100, (7-y)*100
                        pen.moveTo((px,py)); pen.lineTo((px+100,py)); pen.lineTo((px+100,py+100)); pen.lineTo((px,py+100)); pen.closePath()
        glyphs[name], metrics[name], cmap[code] = pen.glyph(), ((width+1)*100 if code!=32 else 400,0), name
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(glyphs)); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics); fb.setupHorizontalHeader(ascent=900,descent=-200)
    fb.setupNameTable({'familyName':family,'styleName':'Regular','uniqueFontIdentifier':family+'-bitmap','fullName':family,'psName':family.replace(' ','')})
    fb.setupOS2(sTypoAscender=900,sTypoDescender=-200,usWinAscent=900,usWinDescent=200)
    fb.setupPost(); fb.setupMaxp(); fb.save(root/output)
    print(output)
