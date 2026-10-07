import {defaultState,applicable,availableReforges,availableUniqueUpgrades,selectEnchant,weapon,armor,gemTypes,roman} from './core.js';
export const unreadable='Could not read the item reliably. Upload a sharper, cropped image of the full item tooltip.';
const clean=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const level=s=>{if(/^\d+$/.test(s))return Number(s);return Array.from({length:15},(_,i)=>i+1).find(n=>roman(n)===s.toUpperCase())||0};
export function parseTooltip(text,confidence,catalog,item){
 if(!Number.isFinite(confidence)||confidence<70||text.length<25)throw Error(unreadable);
 const lines=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),base=clean(item.name);
 const title=lines.slice(0,10).find(s=>{const n=clean(s);return n===base||n.endsWith(' '+base)||n.includes(base+' ')});
 if(!title)throw Error('This image does not clearly show '+item.name+'. Open the matching item page or upload a clearer tooltip.');
 if(!lines.some(s=>/^(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL|VERY SPECIAL)\b/i.test(s)))throw Error(unreadable);
 const state=defaultState();state.item=item.id;state.mode='instant';const detected=[];
 for(const e of catalog.enchants){
  const rx=new RegExp('(?:^|[^a-z])'+escaped(e.name)+'\\s+([IVX]+|\\d+)(?=$|[^a-z0-9])','gi'),matches=[...text.matchAll(rx)];
  for(const m of matches){const n=level(m[1]);if(!e.levels.some(l=>l.level===n)||!applicable(e,item))throw Error('An enchantment could not be read reliably: '+e.name+'. Upload a clearer full tooltip.');
   if(state.enchants[e.id]&&state.enchants[e.id]!==n)throw Error(unreadable);
   const next=selectEnchant(state.enchants,e.id,n,catalog);if(Object.keys(state.enchants).some(id=>id!==e.id&&!next[id]))throw Error('Conflicting enchants were detected. Upload a clearer image of one item.');
   state.enchants=next;
  }
 }
 // A known enchant without a readable level must not silently disappear.
 for(const e of catalog.enchants.filter(e=>applicable(e,item))){const standalone=lines.some(s=>new RegExp('(?:^|[,;]\\s*)'+escaped(e.name)+'(?:\\s|[,;]|$)','i').test(s));if(standalone&&!state.enchants[e.id])throw Error(unreadable)}
 for(const [id,n] of Object.entries(state.enchants)){const e=catalog.enchants.find(e=>e.id===id);detected.push(e.name+' '+n)}
 const rs=availableReforges(catalog,item),ref=rs.find(r=>clean(title).startsWith(clean(r.name)+' '+base));if(ref){state.upgrades.reforge=ref.tag;detected.push(ref.name)}
 const stars=(title.match(/[★✪]/g)||[]).length,starLine=/\b(?:Dungeon )?Stars?\s*[:=]\s*(\d{1,2})\b/i.exec(text),n=starLine?Number(starLine[1]):stars;
 const max=item.dungeon_item||item.dungeon_item_conversion_cost?Math.min(10,(item.upgrade_costs?.length||0)+5):item.upgrade_costs?.length||0;
 if(n){if(n>max)throw Error(unreadable);state.upgrades.stars=n;detected.push(n+' stars')}
 const rarity=lines.find(s=>/^(COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE)\b/i.test(s))?.split(/\s/)[0].toUpperCase(),tiers=['COMMON','UNCOMMON','RARE','EPIC','LEGENDARY','MYTHIC','DIVINE'];
 if(/\bRecombobulated\b|\bRecombobulator(?: 3000)?\s*[:=]\s*(?:Yes|Applied)/i.test(text)||(tiers.indexOf(rarity)>0&&tiers.indexOf(rarity)===tiers.indexOf(item.tier)+1)){state.upgrades.recomb=true;detected.push('Recombobulator')}
 for(const [key,label,max] of [['hpb','Hot Potato Books',10],['fuming','Fuming Potato Books',5]]){
  const m=new RegExp(escaped(label)+'?\\s*[:=]\\s*(\\d+)','i').exec(text);if(m){const count=Number(m[1]);if(count>max||!(weapon(item)||armor(item)))throw Error(unreadable);state.upgrades[key]=count;if(count)detected.push(count+' '+label)}
 }
 if(/\b(?:The )?Art of War\s*[:=]\s*(?:Yes|Applied)/i.test(text)){if(!weapon(item))throw Error(unreadable);state.upgrades.war=true;detected.push('Art of War')}
 for(const upgrade of availableUniqueUpgrades(catalog,item)){
  if(upgrade.choices){const m=new RegExp(escaped(upgrade.name)+'\\s*[:=]\\s*([A-Za-z ]+?)(?:\\s+Power Scroll)?(?:$|[,;])','im').exec(text);if(m){const choice=upgrade.choices.find(c=>clean(c.name.replace(/ power scroll$/i,''))===clean(m[1]));if(!choice)throw Error(unreadable);state.upgrades.unique[upgrade.id]=choice.tag;detected.push(choice.name)}continue}
  const count=new RegExp(escaped(upgrade.name.replace(/s$/,''))+'s?\\s*[:=]\\s*(\\d+)','i').exec(text);
  if(count){const n=Number(count[1]);if(n<1||n>(upgrade.max||1))throw Error(unreadable);state.upgrades.unique[upgrade.id]=n;detected.push(((upgrade.max||1)>1?n+' ':'')+upgrade.name);continue}
  if(new RegExp(escaped(upgrade.name)+'\\s*[:=]\\s*(?:Yes|Applied)','i').test(text)||(upgrade.id==='book_of_stats'&&/\bKills?\s*[:=]\s*[\d,]+/i.test(text))){state.upgrades.unique[upgrade.id]=1;detected.push(upgrade.name)}
 }
 // Gem type/quality can only be imported when written out, not inferred from color.
 for(const m of text.matchAll(/\bGem(?:stone)?\s+Slot\s+(\d+)\s*[:=]\s*(Rough|Flawed|Fine|Flawless|Perfect)\s+(Ruby|Amethyst|Sapphire|Jasper|Onyx|Jade|Amber|Topaz|Opal|Aquamarine|Citrine|Peridot)\b/gi)){
  const ix=Number(m[1])-1,slot=item.gemstone_slots?.[ix],type=m[3].toUpperCase();if(!slot||!gemTypes(slot.slot_type).includes(type))throw Error(unreadable);state.gems[ix]=m[2].toUpperCase()+'_'+type+'_GEM';detected.push(m[2]+' '+m[3]);
 }
 if(!detected.length&&!/\b(?:Damage|Strength|Health|Defense|Mining Speed)\s*:/i.test(text))throw Error(unreadable);
 return {state,detected,text,confidence};
}

