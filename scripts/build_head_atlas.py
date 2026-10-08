"""Render missing SkyBlock custom heads from Hypixel's official item skin values.

Usage: python3 scripts/build_head_atlas.py [hypixel-items.json]
Requires Pillow. Network downloads are cached by immutable Minecraft texture hash.
Run after build_texture_atlas.py; resource-pack artwork always wins.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw, ImageEnhance
import base64, hashlib, io, json, math, re, sys, urllib.request

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = 'https://api.hypixel.net/v2/resources/skyblock/items'
# This Superior Dragon texture puts part of each eye on the normal side UVs.
# In a front-and-side GUI projection that duplicates the eyes across both
# visible planes, so use its clean back UV for the one visible cheek.
SIDE_UV_OVERRIDES = {
    '1e0329f42192ee7c1a0c704f82dbbbe7c00fbfa3f020c1067a208630b991b988': ((24,8,32,16),(56,8,64,16)),
}

def texture_hash(skin):
    """Accept only Mojang texture hashes, never arbitrary download URLs."""
    if not isinstance(skin, dict) or not isinstance(skin.get('value'), str):
        return None
    try:
        encoded = skin['value']
        value = json.loads(base64.b64decode(encoded + '='*(-len(encoded)%4), validate=True))
        url = value['textures']['SKIN']['url']
        match = re.fullmatch(r'https?://textures\.minecraft\.net/texture/([a-f0-9]{32,64})', url)
        return match[1] if match else None
    except (ValueError, KeyError, TypeError):
        return None

def render_head(skin, side_uv=((0,8,8,16),(32,8,40,16)), output_size=64):
    """Render the front-facing angled head shown by Minecraft's skull GUI model."""
    if skin.size not in [(64, 64), (64, 32)]:
        raise ValueError(f'Unsupported skin size: {skin.size}')
    skin = skin.convert('RGBA')
    # Supersample the projected geometry, keeping the source texels flat.
    # This smooths diagonal edges without blurring the Minecraft artwork.
    scale = output_size / 64 * 2
    out = Image.new('RGBA', (output_size * 2, output_size * 2))
    # Match the vanilla skull GUI orientation: top, front, and one cheek are
    # visible. A few custom Hypixel skins put facial details on their side UVs;
    # those can override the cheek with a clean back UV below.
    faces = [
        ((8,0,16,8), (40,0,48,8), [(32,7),(56,19),(32,31),(8,19)], 1.0, None),
        ((8,8,16,16), (40,8,48,16), [(8,19),(32,31),(32,57),(8,45)], .88, None),
        (side_uv[0], side_uv[1], [(32,31),(56,19),(56,45),(32,57)], .7, Image.Transpose.FLIP_LEFT_RIGHT),
    ]
    for base,hat,points,shade,rotation in faces:
        base_face=skin.crop(base)
        hat_face=skin.crop(hat)
        if rotation is not None:
            # Apply any face-specific UV transform before projecting it.
            base_face=base_face.transpose(rotation)
            hat_face=hat_face.transpose(rotation)
        face=ImageEnhance.Brightness(Image.alpha_composite(base_face,hat_face)).enhance(shade)
        draw=ImageDraw.Draw(out);p,q,_,s=points
        for y in range(8):
            for x in range(8):
                def vertex(u,v):return ((p[0]+(q[0]-p[0])*u/8+(s[0]-p[0])*v/8)*scale,(p[1]+(q[1]-p[1])*u/8+(s[1]-p[1])*v/8)*scale)
                color=face.getpixel((x,y))
                if color[3]:draw.polygon([vertex(x,y),vertex(x+1,y),vertex(x+1,y+1),vertex(x,y+1)],fill=color)
    return out.resize((output_size, output_size), Image.Resampling.LANCZOS)

def main():
    raw = Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(ENDPOINT, timeout=30).read()
    resource = json.loads(raw)
    if not resource.get('success') or not isinstance(resource.get('items'), list):
        raise ValueError('Invalid Hypixel item resource')
    catalog = json.loads((ROOT/'public/catalog.json').read_text())
    packed = json.loads((ROOT/'public/texture-atlas.json').read_text())['items']
    # Names includes thousands of unrelated cosmetics. Cover every selectable
    # item, reforge stone, and Bazaar material actually supported by the planner.
    known = set(catalog['bazaar']) | {i['id'] for i in catalog['items']} | {r['tag'] for r in catalog['reforges']}
    heads = {}
    for item in resource['items']:
        tag = item['id']
        if tag in known and not packed.get(tag, {}).get('sprite'):
            digest = texture_hash(item.get('skin'))
            if digest:
                heads[tag] = digest
    cache = ROOT/'.cache/head-skins'
    cache.mkdir(parents=True, exist_ok=True)
    def load(digest):
        path = cache/(digest+'.png')
        if not path.exists():
            request = urllib.request.Request('https://textures.minecraft.net/texture/'+digest, headers={'User-Agent':'HexOnline texture builder'})
            data = urllib.request.urlopen(request, timeout=30).read(1024*1024)
            # Validate before retaining downloads, and never cache an error page.
            image = Image.open(io.BytesIO(data))
            render_head(image)
            path.write_bytes(data)
        return digest, render_head(Image.open(path), SIDE_UV_OVERRIDES.get(digest, ((0,8,8,16),(32,8,40,16))), output_size=128)
    digests = sorted(set(heads.values()))
    rendered = {}
    with ThreadPoolExecutor(max_workers=8) as pool:
        for n, (digest, image) in enumerate(pool.map(load, digests), 1):
            rendered[digest] = image
            if n%100 == 0:
                print(f'Rendered {n}/{len(digests)} unique heads', flush=True)
    cols, cell = 32, 128
    rows = max(1, math.ceil(len(digests)/cols))
    atlas = Image.new('RGBA', (cols*cell, rows*cell))
    positions = {}
    # Bump this query whenever regenerated atlas pixels change so browsers
    # don't keep showing a previous texture at the same static asset URL.
    css = [f'.texture-icon.head-icon{{background-image:url(/head-atlas.png?v=8);background-size:{cols*36}px {rows*36}px;image-rendering:auto}}']
    for n, digest in enumerate(digests):
        x, y = n%cols, n//cols
        atlas.alpha_composite(rendered[digest], (x*cell,y*cell))
        classname = 'head-'+digest
        positions[digest] = classname
        css.append(f'.head-icon.{classname}{{background-position:{-x*36}px {-y*36}px}}')
    records = {tag:{'source':'hypixel-head','textureHash':digest,'sprite':True,'className':'head-icon '+positions[digest]} for tag,digest in sorted(heads.items())}
    atlas.save(ROOT/'public/head-atlas.png', optimize=True)
    (ROOT/'public/heads.css').write_text('\n'.join(css)+'\n')
    (ROOT/'public/head-atlas.json').write_text(json.dumps({'source':{'endpoint':ENDPOINT,'lastUpdated':resource.get('lastUpdated'),'resourceSha256':hashlib.sha256(raw).hexdigest(),'rendering':'Front-facing angled skull GUI view using top, front, and horizontally flipped side UVs with outer skin layer; the Superior Dragon head uses its clean back UV for the visible cheek; resource packs take precedence'},'items':records},separators=(',',':'))+'\n')
    print(json.dumps({'headItems':len(heads),'uniqueTextures':len(digests),'selectableHeads':sum(i['id'] in heads for i in catalog['items'])}), flush=True)

if __name__ == '__main__':
    main()

