"""Refresh game metadata. Prices are never bundled with the catalog."""
from html.parser import HTMLParser
from pathlib import Path
import json, re, urllib.request, datetime
ROOT=Path(__file__).resolve().parents[1]
class Node:
 def __init__(self,tag='',attrs=(),parent=None): self.tag=tag;self.attrs=dict(attrs);self.children=[];self.parent=parent
 def all(self,tag=None,cls=None):
  out=[]
  for x in self.children:
   if isinstance(x,Node):
    if (not tag or x.tag==tag) and (not cls or cls in x.attrs.get('class','').split()):out.append(x)
    out.extend(x.all(tag,cls))
  return out
 def text(self):return ' '.join(''.join(x.text() if isinstance(x,Node) else x for x in self.children).split())
class DOM(HTMLParser):
 def __init__(self,s):super().__init__();self.root=Node();self.cur=self.root;self.feed(s)
 def handle_starttag(self,t,a):
  n=Node(t,a,self.cur);self.cur.children.append(n)
  if t not in ['br','hr','img','meta','link','input','wbr']:self.cur=n
 def handle_endtag(self,t):
  n=self.cur
  while n.parent and n.tag!=t:n=n.parent
  if n.parent:self.cur=n.parent
 def handle_data(self,s):self.cur.children.append(s)
def fetch(url,cache):
 p=Path('/tmp')/cache
 if not p.exists():p.write_bytes(urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 HexOnline catalog updater'}),timeout=30).read())
 return p.read_text()
items=json.loads(fetch('https://api.hypixel.net/v2/resources/skyblock/items','hex-items.json'))['items']
bazaar=set(json.loads(fetch('https://sky.coflnet.com/api/items/bazaar/tags','hex-bazaar.json')))
old=json.loads(fetch('https://raw.githubusercontent.com/NotEnoughUpdates/NotEnoughUpdates-REPO/master/constants/enchants.json','hex-enchants.json'))
reforges=json.loads(fetch('https://raw.githubusercontent.com/NotEnoughUpdates/NotEnoughUpdates-REPO/master/constants/reforgestones.json','hex-reforges.json'))
CAT={'Swords':['SWORD','LONGSWORD'],'Bows':['BOW'],'Armor':['HELMET','CHESTPLATE','LEGGINGS','BOOTS'],'Helmets':['HELMET'],'Chestplates':['CHESTPLATE'],'Leggings':['LEGGINGS'],'Boots':['BOOTS'],'Tools':['PICKAXE','DRILL','GAUNTLET','AXE','SPADE','FARMING_TOOL'],'Axes':['AXE'],'Pickaxes':['PICKAXE','DRILL','GAUNTLET'],'Hoes':['FARMING_TOOL'],'Fishing Rods':['FISHING_ROD'],'Fishing Weapons':['FISHING_WEAPON'],'Equipment':['GLOVES','BELT','NECKLACE','BRACELET','CLOAK'],'Gloves':['GLOVES'],'Belts':['BELT'],'Necklaces':['NECKLACE'],'Cloaks':['CLOAK']}
ROM={v:i for i,v in enumerate(['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI','XVII','XVIII','XIX','XX'])}
ALIASES={'dragon_tracer':'aiming','drain':'syphon','prismatic':'pristine','duplex':'ultimate_reiterate','one_for_all':'ultimate_one_for_all','chimera':'ultimate_chimera','hardened_vitality':'hardened_mana','strong_vitality':'strong_mana','vampiric_vitality':'mana_vampire','vivacious_vitality':'ferocious_mana'}
GAME_NAMES={'hardened_mana':'Hardened Mana','strong_mana':'Strong Mana','mana_vampire':'Mana Vampire','ferocious_mana':'Ferocious Mana'}
# Respect the per-enchantment Affects field, rather than a broad section title.
SLOTS={'Helmet':['HELMET'],'Chestplate':['CHESTPLATE'],'Leggings':['LEGGINGS'],'Boots':['BOOTS'],'Necklace':['NECKLACE'],'Axe':['AXE'],'Pickaxe':['PICKAXE'],'Drill':['DRILL'],'Shovel':['SPADE'],'Shears':['SHEARS'],'Gauntlet':['GAUNTLET'],'Farming Tools':['FARMING_TOOL','AXE']}
def enchant_scope(table,cats):
 affects=table.all(cls='enchaffectsdiv')
 if not affects:return cats,None
 value=affects[0].text().replace('Affects:','').strip()
 if value=='All':return cats,None
 if value=='Great Spook Armor':return ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'],[i['id'] for i in items if i.get('category') in ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'] and i['name'].startswith('Great Spook ')]
 scoped=[]
 for label in re.findall(r'Farming Tools|Helmet|Chestplate|Leggings|Boots|Necklace|Axe|Pickaxe|Drill|Shovel|Shears|Gauntlet',value):scoped+=SLOTS[label]
 if not scoped:raise ValueError('Unrecognized enchantment scope: '+value)
 return sorted(set(scoped)),None
known=set(old['enchants_xp_cost'])
for t in bazaar:
 if t.startswith('ENCHANTMENT_'):known.add(t[len('ENCHANTMENT_'):].rsplit('_',1)[0].lower())
enc={};unmapped=set()
for cache,url,ultimate in [('hex-wiki.html','https://hypixelskyblock.minecraft.wiki/w/Enchantments',False),('hex-ultimate.html','https://hypixelskyblock.minecraft.wiki/w/Ultimate_Enchantments',True)]:
 root=DOM(fetch(url,cache)).root
 for grid in root.all(cls='dual-table-grid'):
  n=grid;cat=None
  while n.parent:
   if 'data-title' in n.attrs:cat=n.attrs['data-title'];break
   n=n.parent
  tables=[x for x in grid.children if isinstance(x,Node) and x.tag=='table']
  for i in range(0,len(tables)-1,2):
   a,b=tables[i:i+2];head=a.all(cls='enchnamediv')
   if not head:continue
   links=head[0].all('a')
   if not links:continue
   name=links[0].text();slug=name.lower().replace(' ','_').replace('-','_').replace("'",'')
   eid=ALIASES.get(slug,slug);name=GAME_NAMES.get(eid,name)
   if ultimate and not eid.startswith('ultimate_'):eid='ultimate_'+eid
   if eid not in known:unmapped.add((name,eid))
   rows=b.all('tr')
   if not rows:continue
   levels=[]
   for th in rows[0].all('th'):
    lv=ROM.get(th.text());tips=th.all(cls='minetip');xp=None
    if tips:
     m=re.search(r'Apply Cost:.*?3(\d+) Exp',tips[0].attrs.get('data-minetip-title',''))
     if m:xp=int(m[1])
    if lv:levels.append({'level':lv,'xp':xp,'table':False})
   if not levels:continue
   sourceRows=[r for r in rows[1:] if any(('Enchantment Table' in td.text() or td.all('a')) for td in r.all('td'))]
   if sourceRows:
    pos=0
    for td in sourceRows[-1].all('td'):
     span=int(td.attrs.get('colspan','1'))
     for x in levels[pos:pos+span]:x['table']='Enchantment Table' in td.text()
     pos+=span
   # A book is required for any non-table level; only ultimate books may be combined to higher levels.
   for x in levels:
    tag=f"ENCHANTMENT_{eid.upper()}_{x['level']}";x['tag']=tag if tag in bazaar else None
   cats=CAT.get(cat,[])
   if not cats:
    # Fallback category data uses game enchant IDs, never display names.
    cats=[k.replace(' ','_') for k,v in old['enchants'].items() if eid in v]
   cats,itemIds=enchant_scope(a,cats)
   if eid in enc:enc[eid]['categories']=sorted(set(enc[eid]['categories']+cats));continue
   desc=a.all(cls='enchdisctr');text=desc[0].text() if desc else ''
   enc[eid]={'id':eid,'name':name,'ultimate':ultimate,'categories':cats,'levels':levels,'gameplay':('Cannot be combined in an anvil' in text),'wiki':'https://hypixelskyblock.minecraft.wiki'+links[0].attrs.get('href','')}
   if itemIds is not None:enc[eid]['itemIds']=itemIds
# Ultimate wiki table uses row spans rather than the paired regular-enchantment tables.
root=DOM(Path('/tmp/hex-ultimate.html').read_text()).root
for table in root.all('table'):
 rows=table.all('tr')
 if not rows or 'Enchanting Level Required' not in rows[0].text():continue
 current=None
 for row in rows[1:]:
  cells=[x for x in row.children if isinstance(x,Node) and x.tag=='td']
  if len(cells)>=7:
   links=cells[0].all('a')
   if not links:continue
   name=links[0].text();slug=name.lower().replace(' ','_').replace('-','_').replace("'",'')
   eid=ALIASES.get(slug,slug)
   if not eid.startswith('ultimate_'):eid='ultimate_'+eid
   cats=[]
   for c in cells[-1].all('a'):cats+=CAT.get(c.text(),[])
   if not cats:cats=[k.replace(' ','_') for k,v in old['enchants'].items() if eid in v]
   current={'id':eid,'name':name,'ultimate':True,'categories':sorted(set(cats)) if eid!='ultimate_jerry' else ['SWORD'],'levels':[],'gameplay':False,'wiki':'https://hypixelskyblock.minecraft.wiki'+links[0].attrs.get('href','')}
   enc[eid]=current;cell=cells[-2]
  elif current and len(cells)==1:cell=cells[0]
  else:continue
  m=re.match(r'(XX|XIX|XVIII|XVII|XVI|XV|XIV|XIII|XII|XI|VIII|VII|VI|IV|IX|III|II|X|V|I)\b',cell.text())
  if m:
   lv=ROM[m[1]];tag=f"ENCHANTMENT_{current['id'].upper()}_{lv}"
   current['levels'].append({'level':lv,'xp':None,'table':False,'tag':tag if tag in bazaar else None})
# Turbo-Crop is a table summary; create the individual crop enchants from tradable IDs.
enc.pop('turbo_crop',None)
for eid in sorted({t[len('ENCHANTMENT_'):].rsplit('_',1)[0].lower() for t in bazaar if t.startswith('ENCHANTMENT_TURBO_')}):
 enc[eid]={'id':eid,'name':eid.replace('_',' ').title().replace('Turbo ','Turbo-'),'ultimate':False,'categories':['FARMING_TOOL','AXE'],'gameplay':False,'wiki':'https://hypixelskyblock.minecraft.wiki/w/Turbo-Crop','levels':[{'level':lv,'xp':None,'table':False,'tag':f'ENCHANTMENT_{eid.upper()}_{lv}' if f'ENCHANTMENT_{eid.upper()}_{lv}' in bazaar else None} for lv in range(1,6)]}

print('Enchantments',len(enc),'unmapped',sorted(unmapped))
# Concise, independently written effect summaries. Full source descriptions remain linked, not copied.
DESC={'sharpness':'Deal more melee damage.','smite':'Deal more damage to undead mobs.','bane_of_arthropods':'Deal more damage to arthropods.','critical':'Increase critical hit damage.','ender_slayer':'Deal more damage to End mobs.','fire_aspect':'Set enemies on fire when you hit them.','first_strike':'Boost your first melee hit against a mob.','triple_strike':'Boost your first three melee hits.','lethality':'Hits reduce the target’s defense.','prosecute':'Deal more damage to healthy enemies.','execute':'Deal more damage to wounded enemies.','titan_killer':'Deal more damage to enemies with high defense.','giant_killer':'Deal more damage to enemies with more health than you.','ultimate_chimera':'Copy a portion of your active pet’s stats.','ultimate_one_for_all':'A large damage bonus that replaces other enchants.','ultimate_soul_eater':'Use a defeated enemy’s strength on your next hit.','ultimate_wise':'Reduce the mana cost of item abilities.','looting':'Improve the chance of mob drops.','luck':'Improve the chance of armor drops.','scavenger':'Earn more coins from defeated mobs.','experience':'Earn more experience orbs.','cleave':'Melee hits also hurt nearby enemies.','vampirism':'Heal after defeating a mob.','syphon':'Critical hits restore health.','life_steal':'Melee hits restore health.','mana_steal':'Melee hits restore mana.','venomous':'Poison and slow enemies on hit.','thunderlord':'Repeated hits summon lightning.','thunderbolt':'Repeated hits strike nearby enemies with lightning.','knockback':'Push enemies farther away.','champion':'Gain extra Combat XP; level it by earning Combat XP.','cultivating':'Level by farming crops; boosts farming rewards.','compact':'Level by mining blocks; can yield enchanted materials.','expertise':'Level by catching sea creatures; boosts fishing rewards.','hecatomb':'Level by completing dungeon runs.','efficiency':'Break blocks faster.','fortune':'Improve ordinary block drops.','silk_touch':'Collect blocks in their original form.','smelting_touch':'Automatically smelt eligible mined blocks.','harvesting':'Improve crop drops.','pristine':'Chance to turn mined gemstones into fine gemstones.','power':'Increase bow damage.','aiming':'Arrows track nearby targets.','infinite_quiver':'Use fewer arrows.','overload':'Chance to deal an extra-powerful critical hit.','piercing':'Arrows pass through targets.','punch':'Arrows knock targets farther away.','flame':'Arrows set enemies on fire.','growth':'Increase maximum health.','protection':'Increase defense.','feather_falling':'Reduce fall damage.','depth_strider':'Move faster underwater.','aqua_affinity':'Mine faster underwater.','respiration':'Stay underwater longer.','rejuvenate':'Increase health regeneration.','thorns':'Reflect some incoming damage.','true_protection':'Increase true defense.','big_brain':'Increase intelligence.','ultimate_legion':'Gain stats from nearby players.','ultimate_last_stand':'Increase defense when your health is low.','ultimate_wisdom':'Gain intelligence based on your experience levels.','ultimate_bank':'Keep more coins when you die.','lure':'Catch fish faster.','luck_of_the_sea':'Improve fishing treasure chance.','angler':'Increase sea creature chance.','magnet':'Earn more XP from fishing.','frail':'Sea creatures spawn with less health.','caster':'Use less bait.','piscary':'Deal more damage to sea creatures.','spiked_hook':'Deal more fishing rod damage.'}
DESC.update({'hardened_mana':'Gain defense from mana used nearby.','strong_mana':'Gain strength from mana used nearby.','mana_vampire':'Heal from mana used nearby.','ferocious_mana':'Gain ferocity from mana used nearby.'})
for e in enc.values():e['description']=DESC.get(e['id'],'See the enchantment guide for its effect and requirements.')
if 'ultimate_jerry' in enc:enc['ultimate_jerry']['itemIds']=['ASPECT_OF_THE_JERRY','ASPECT_OF_THE_JERRY_SIGNATURE']
# Current incompatibilities. Sharpness, Smite and Bane coexist after the August 2025 update.
pools=[['first_strike','triple_strike'],['execute','prosecute'],['giant_killer','titan_killer'],['thunderlord','thunderbolt'],['life_steal','syphon','mana_steal'],['silk_touch','smelting_touch','fortune'],['protection','blast_protection','fire_protection','projectile_protection'],['depth_strider','frost_walker'],['rejuvenate','respite'],['big_brain','small_brain'],['thorns','reflection'],['hardened_mana','strong_mana','mana_vampire','ferocious_mana']]
# Higher tiers introduced as material upgrades rather than freely combinable books.
endcaps={'ender_slayer':(7,'ENDSTONE_IDOL'),'smite':(7,'SEVERED_HAND'),'bane_of_arthropods':(7,'ENSNARED_SNAIL')}
for eid,(lv,tag) in endcaps.items():
 if eid in enc:
  for x in enc[eid]['levels']:
   if x['level']==lv:x['recipe']=[{'tag':f'ENCHANTMENT_{eid.upper()}_{lv-1}','quantity':1},{'tag':tag,'quantity':1}]
validCats=set(c for e in enc.values() for c in e['categories'])|{'VACUUM','WAND','DEPLOYABLE'}
fields=['id','name','category','tier','stats','upgrade_costs','gemstone_slots','requirements','dungeon_item','dungeon_item_conversion_cost']
clean=[]
for i in items:
 if i.get('category') not in validCats:continue
 x={k:i[k] for k in fields if k in i};x['name']=re.sub(r'§.','',x['name']);clean.append(x)
rs=[]
for tag,r in reforges.items():
 if tag not in {x['id'] for x in items}:continue
 rs.append({'tag':tag,'name':r['reforgeName'],'types':r['itemTypes'],'fees':r.get('reforgeCosts',{}),'stone':next(x['name'] for x in items if x['id']==tag)})
names={x['id']:re.sub(r'§.','',x['name']) for x in items}
WITHER_BLADES=['NECRON_BLADE','HYPERION','ASTRAEA','VALKYRIE','SCYLLA']
unique=[
 {'id':'implosion','name':'Implosion Scroll','icon':'IMPLOSION_SCROLL','itemIds':WITHER_BLADES,'max':1,'materials':[{'tag':'IMPLOSION_SCROLL','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Implosion'},
 {'id':'shadow_warp','name':'Shadow Warp Scroll','icon':'SHADOW_WARP_SCROLL','itemIds':WITHER_BLADES,'max':1,'materials':[{'tag':'SHADOW_WARP_SCROLL','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Shadow_Warp'},
 {'id':'wither_shield','name':'Wither Shield Scroll','icon':'WITHER_SHIELD_SCROLL','itemIds':WITHER_BLADES,'max':1,'materials':[{'tag':'WITHER_SHIELD_SCROLL','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Wither_Shield'},
 {'id':'etherwarp','name':'Etherwarp Transmission','icon':'ETHERWARP_CONDUIT','itemIds':['ASPECT_OF_THE_END','ASPECT_OF_THE_VOID'],'max':1,'materials':[{'tag':'ETHERWARP_CONDUIT','quantity':1},{'tag':'ETHERWARP_MERGER','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Etherwarp_Merger'},
 {'id':'transmission_tuner','name':'Transmission Tuners','icon':'TRANSMISSION_TUNER','itemIds':['ASPECT_OF_THE_END','ASPECT_OF_THE_VOID'],'max':4,'materials':[{'tag':'TRANSMISSION_TUNER','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Transmission_Tuner'},
 {'id':'wood_singularity','name':'Wood Singularity','icon':'WOOD_SINGULARITY','categories':['AXE'],'max':1,'materials':[{'tag':'WOOD_SINGULARITY','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Wood_Singularity'},
 {'id':'art_of_peace','name':'Art of Peace','icon':'THE_ART_OF_PEACE','menu':'books','categories':['HELMET','CHESTPLATE','LEGGINGS','BOOTS'],'max':1,'materials':[{'tag':'THE_ART_OF_PEACE','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/The_Art_Of_Peace'},
 {'id':'farming_for_dummies','name':'Farming for Dummies','icon':'FARMING_FOR_DUMMIES','categories':['FARMING_TOOL','AXE','VACUUM'],'max':5,'materials':[{'tag':'FARMING_FOR_DUMMIES','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Farming_For_Dummies'},
 {'id':'divan_powder_coating','name':"Divan's Powder Coating",'icon':'DIVAN_POWDER_COATING','itemIds':['DIVAN_HELMET','DIVAN_CHESTPLATE','DIVAN_LEGGINGS','DIVAN_BOOTS'],'categories':['DRILL'],'max':1,'materials':[{'tag':'DIVAN_POWDER_COATING','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Divan%27s_Powder_Coating'}]
RIGHT_CLICK_ITEMS=['ASPECT_OF_THE_END','ASPECT_OF_THE_VOID','NECRON_BLADE','HYPERION','ASTRAEA','VALKYRIE','SCYLLA','ZOMBIE_SWORD','ORNATE_ZOMBIE_SWORD','FLORID_ZOMBIE_SWORD','SPIRIT_SCEPTRE','STARRED_BAT_WAND','BONZO_STAFF','STARRED_BONZO_STAFF','SOUL_WHIP','GIANTS_SWORD','WITHER_CLOAK','FIREDUST_DAGGER','KINDLEBANE_DAGGER','PYROCHAOS_DAGGER','TWILIGHT_DAGGER','MAWDREDGE_DAGGER','DEATHRIPPER_DAGGER']
POWER_SCROLLS=[(x,x.title()+' Power Scroll') for x in ['RUBY','SAPPHIRE','JASPER','AMETHYST','AMBER','OPAL']]
unique += [
 {'id':'book_of_stats','name':'Book of Stats','icon':'BOOK_OF_STATS','menu':'books','categories':['SWORD','LONGSWORD','BOW','FISHING_WEAPON'],'max':1,'materials':[{'tag':'BOOK_OF_STATS','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Book_Of_Stats'},
 {'id':'mana_disintegrator','name':'Mana Disintegrators','icon':'MANA_DISINTEGRATOR','categories':['WAND','DEPLOYABLE'],'max':10,'materials':[{'tag':'MANA_DISINTEGRATOR','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Mana_Disintegrator'},
 {'id':'jalapeno_book','name':'Jalapeno Book','icon':'JALAPENO_BOOK','menu':'books','categories':['DEPLOYABLE'],'max':1,'materials':[{'tag':'JALAPENO_BOOK','quantity':1}],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Jalapeno_Book'},
 {'id':'power_scroll','name':'Power Scroll','icon':'SAPPHIRE_POWER_SCROLL','categories':['WAND','PICKAXE','DRILL'],'itemIds':RIGHT_CLICK_ITEMS,'choices':[{'tag':x+'_POWER_SCROLL','name':name,'icon':x+'_POWER_SCROLL'} for x,name in POWER_SCROLLS],'wiki':'https://hypixelskyblock.minecraft.wiki/w/Power_Scrolls'}]
out={'updated':datetime.date.today().isoformat(),'items':clean,'enchants':sorted(enc.values(),key=lambda x:x['name']),'conflicts':pools,'reforges':rs,'uniqueUpgrades':unique,'bazaar':sorted(bazaar),'names':names,'sources':{'items':'https://api.hypixel.net/v2/resources/skyblock/items','enchants':'https://hypixelskyblock.minecraft.wiki/w/Enchantments','ultimate':'https://hypixelskyblock.minecraft.wiki/w/Ultimate_Enchantments','reforges':'https://github.com/NotEnoughUpdates/NotEnoughUpdates-REPO'}}
(ROOT/'public/catalog.json').write_text(json.dumps(out,separators=(',',':'),ensure_ascii=False))

