"""Build deterministic GUI icons: SkyblockPack first, pinned FurfSky second, vanilla materials last.
Usage: python3 scripts/build_texture_atlas.py PACK.zip FURFSKY_CHECKOUT MINECRAFT_ASSETS_CHECKOUT
Animated textures use their first GUI frame. Unrenderable 3D models stay unmapped.
"""
from pathlib import Path
from PIL import Image
import json, sys, zipfile, io, math, subprocess, re
ROOT=Path(__file__).resolve().parents[1]
pack=zipfile.ZipFile(sys.argv[1]); furf=Path(sys.argv[2]); index=json.loads((ROOT/'public/icon-map.json').read_text())
catalog=json.loads((ROOT/'public/catalog.json').read_text())
commit=subprocess.check_output(['git','-C',str(furf),'rev-parse','HEAD'],text=True).strip()
def gui(node):
 if isinstance(node,str):return node
 if not isinstance(node,dict):return None
 kind=node.get('type','').replace('minecraft:','')
 if kind=='model':return node.get('model')
 if kind=='select' and node.get('property')=='minecraft:display_context':
  for case in node.get('cases',[]):
   when=case.get('when',[])
   if 'gui' in (when if isinstance(when,list) else [when]):return gui(case.get('model'))
 if 'fallback' in node:return gui(node['fallback'])
 if kind=='condition':return gui(node.get('on_false'))
 if kind=='range_dispatch' and node.get('entries'):return gui(node['entries'][0].get('model'))
 return None
def refpath(ref,kind):
 ns,path=ref.split(':',1) if ':' in ref else ('minecraft',ref)
 return f'assets/{ns}/{kind}/{path}'+('.json' if kind=='models' else '.png')
def read_pack(path):
 try:return pack.read(path)
 except KeyError:return None
def read_furf(path):
 candidates=[f for f in furf.glob('catharsis/*/'+path) if not f.relative_to(furf/'catharsis').parts[0].startswith('legacy_')]
 return candidates[0].read_bytes() if len(candidates)==1 else None
def layers(ref,read,seen=None):
 seen=set() if seen is None else seen
 if not ref or ref in seen:return {}
 seen.add(ref);raw=read(refpath(ref,'models'))
 if not raw:return {}
 model=json.loads(raw);out=layers(model.get('parent'),read,seen);out.update(model.get('textures',{}));return out
def render(paths,read):
 out=None
 for path in paths:
  raw=read(path)
  if not raw:continue
  im=Image.open(io.BytesIO(raw)).convert('RGBA')
  # Resource pack animations are vertical strips; preserve a square GUI frame.
  if read(path+'.mcmeta') and im.height>im.width:
   meta=json.loads(read(path+'.mcmeta')).get('animation',{});frame=meta.get('frames',[0])[0]
   if isinstance(frame,dict):frame=frame.get('index',0)
   w=meta.get('width',im.width);h=meta.get('height',w)
   cols=max(1,im.width//w);x=(frame%cols)*w;y=(frame//cols)*h
   im=im.crop((x,y,x+w,y+h))
  if out is None:out=im
  elif out.size==im.size:out=Image.alpha_composite(out,im)
 if out is None:return None
 out.thumbnail((48,48),Image.Resampling.NEAREST)
 if max(out.size)<48:
  scale=min(48/out.width,48/out.height);out=out.resize((round(out.width*scale),round(out.height*scale)),Image.Resampling.NEAREST)
 return out
images={};records={}
for tag,entry in index['items'].items():
 if not entry.get('texture'):continue
 im=render(entry.get('layers') or [entry['texture']],read_pack)
 if im is not None:images[tag]=im;records[tag]={'source':'skyblockpack','texture':entry['texture']}
# All non-legacy item modules are explicit SkyBlock IDs. Never overwrite primary artwork.
definitions=sorted(furf.glob('catharsis/item_*/assets/skyblock/items/*.json'))
for module in ['armor_icon','equipment_icon','helmet_icon_2d','helmet_icon']:
 definitions.extend(sorted((furf/'catharsis'/module/'assets/skyblock/items').glob('*.json')))
for definition in definitions:
 tag=definition.stem.upper()
 if tag in images:continue
 ref=gui(json.loads(definition.read_text()).get('model'));tex=layers(ref,read_furf);paths=[]
 for n in range(8):
  value=tex.get(f'layer{n}');seen=set()
  while value and value.startswith('#') and value not in seen:seen.add(value);value=tex.get(value[1:])
  if value and not value.startswith('#') and read_furf(refpath(value,'textures')):paths.append(refpath(value,'textures'))
 im=render(paths,read_furf)
 if im is not None:images[tag]=im;records[tag]={'source':'furfsky','definition':str(definition.relative_to(furf)),'texture':paths[0]}
# Vanilla fallback uses Hypixel's actual item material, never an inferred name.
vanilla=Path(sys.argv[3])
vanilla_commit=subprocess.check_output(['git','-C',str(vanilla),'rev-parse','HEAD'],text=True).strip()
def read_vanilla(path):
 file=vanilla/path
 return file.read_bytes() if file.is_file() else None
materials=json.loads((ROOT/'scripts/vanilla-materials.json').read_text())
for tag,material in sorted(materials.items()):
 if tag in images:continue
 path=f'assets/minecraft/textures/item/{material}.png'
 im=render([path],read_vanilla)
 if im is not None:images[tag]=im;records[tag]={'source':'vanilla','texture':path,'material':material}
for tag,material in {'UI_ENCHANTS':'enchanted_book','UI_ULTIMATE':'writable_book','UI_BOOKS':'book'}.items():
 path=f'assets/minecraft/textures/item/{material}.png'
 images[tag]=render([path],read_vanilla);records[tag]={'source':'vanilla','texture':path,'material':material}
# Keep only IDs reachable through this catalog, its recipes, or known material names.
known={'UI_ENCHANTS','UI_ULTIMATE','UI_BOOKS'}|set(catalog['names'])|set(catalog['bazaar'])|{i['id'] for i in catalog['items']}
images={k:v for k,v in images.items() if k in known};records={k:v for k,v in records.items() if k in images}
cols=32;cell=64;rows=math.ceil(len(images)/cols);atlas=Image.new('RGBA',(cols*cell,rows*cell))
css=['/* Generated by scripts/build_texture_atlas.py. */',f'.texture-icon{{display:inline-block;flex:none;width:36px;height:36px;background-image:url(/texture-atlas.png);background-repeat:no-repeat;background-size:{cols*36}px {rows*36}px;image-rendering:pixelated;vertical-align:middle}}']
for n,(tag,im) in enumerate(sorted(images.items())):
 x=n%cols;y=n//cols;atlas.alpha_composite(im,(x*cell+(cell-im.width)//2,y*cell+(cell-im.height)//2))
 records[tag]['sprite']=True;records[tag]['className']='tex-'+re.sub(r'[^a-z0-9_]',lambda m:'_'+m[0].encode().hex()+'_',tag.lower())
 css.append(f'.{records[tag]["className"]}{{background-position:{-x*36}px {-y*36}px}}')
css+=['.texture-icon.result-icon{width:40px;height:40px;transform:scale(1.11);transform-origin:center}', '.texture-icon.header-texture{transform:scale(1.75);margin:14px}', '.texture-icon.material-icon{transform:scale(.78);margin:-4px}', '.texture-icon.featured-icon{transform:scale(1.6);margin:14px}']
atlas.save(ROOT/'public/texture-atlas.png',optimize=True)
(ROOT/'public/textures.css').write_text('\n'.join(css)+'\n')
source={'primary':index['source'],'fallback':{'repository':'furfsky/reborn','commit':commit},'vanilla':{'repository':'InventivetalentDev/minecraft-assets','ref':'23w46a','commit':vanilla_commit},'rendering':'Composite GUI layers; first animation frame; unresolved models use placeholder'}
(ROOT/'public/texture-atlas.json').write_text(json.dumps({'source':source,'items':records},separators=(',',':'))+'\n')
selectable={i['id'] for i in catalog['items']};counts={s:sum(r['source']==s for r in records.values()) for s in ['skyblockpack','furfsky','vanilla']}
print(json.dumps({'icons':len(records),'sources':counts,'selectableCovered':len(selectable&records.keys()),'selectableUnmapped':len(selectable-records.keys())}))
