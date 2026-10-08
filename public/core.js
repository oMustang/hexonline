export const roman = n => ['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV'][n] || String(n);
export const weapon = i => ['SWORD','LONGSWORD','BOW','FISHING_WEAPON'].includes(i.category);
export const armor = i => ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'].includes(i.category);
export function applicable(e,item) {if(e.itemIds)return e.itemIds.includes(item.id);return e.categories.includes(item.category) || (item.category==='FISHING_ROD' && (item.stats?.DAMAGE || 0)>0 && e.categories.includes('FISHING_WEAPON'));}
const ENCHANT_PRIORITY={
 SWORD:['sharpness','critical','first_strike','giant_killer','ender_slayer','execute','lethality','looting','luck','scavenger','experience','fire_aspect','venomous','vampirism','syphon','cleave','cubism','impaling','thunderlord','vicious','champion','divine_gift','ultimate_soul_eater','ultimate_swarm','ultimate_combo','ultimate_wise','ultimate_chimera','ultimate_one_for_all','ultimate_fatal_tempo','ultimate_inferno'],
 BOW:['power','overload','infinite_quiver','snipe','piercing','aiming','chance','cubism','impaling','flame','punch','toxophilite','vicious','ultimate_soul_eater','ultimate_swarm','ultimate_reiterate','ultimate_rend','ultimate_fatal_tempo','ultimate_inferno'],
 FISHING_ROD:['expertise','luck_of_the_sea','lure','angler','blessing','magnet','caster','frail','spiked_hook','piscary','ultimate_flash','ultimate_fatal_tempo','ultimate_inferno'],
 PICKAXE:['efficiency','fortune','compact','pristine','experience','smelting_touch','silk_touch','paleontologist','lapidary','ultimate_flowstate'],
 FARMING_TOOL:['cultivating','dedication','harvesting','replenish','delicate','efficiency','turbo_wheat','turbo_carrot','turbo_potato','turbo_pumpkin','turbo_melon','turbo_mushrooms','turbo_cane','turbo_coco','turbo_cactus','turbo_warts','ultimate_crop_fever'],
 EQUIPMENT:['prosperity','green_thumb','cayenne','quantum','ultimate_the_one'],
 HELMET:['protection','growth','rejuvenate','respiration','aqua_affinity','thorns','big_brain','hecatomb','pesterminator','strong_mana','ferocious_mana','mana_vampire','hardened_mana','ultimate_wisdom','ultimate_legion','ultimate_last_stand','ultimate_refrigerate','ultimate_bank'],
 CHESTPLATE:['protection','growth','rejuvenate','thorns','true_protection','counter_strike','reflection','pesterminator','strong_mana','ferocious_mana','mana_vampire','hardened_mana','ultimate_wisdom','ultimate_legion','ultimate_last_stand','ultimate_refrigerate','ultimate_bank'],
 LEGGINGS:['protection','growth','rejuvenate','thorns','smarty_pants','tidal','pesterminator','strong_mana','ferocious_mana','mana_vampire','hardened_mana','ultimate_wisdom','ultimate_legion','ultimate_last_stand','ultimate_refrigerate','ultimate_bank'],
 BOOTS:['protection','growth','feather_falling','depth_strider','sugar_rush','rejuvenate','thorns','pesterminator','strong_mana','ferocious_mana','mana_vampire','hardened_mana','ultimate_wisdom','ultimate_legion','ultimate_last_stand','ultimate_refrigerate','ultimate_bank']
};
export function sortEnchants(enchants,item){
 const aliases={LONGSWORD:'SWORD',FISHING_WEAPON:'SWORD',DRILL:'PICKAXE',GAUNTLET:'PICKAXE',AXE:item.category==='AXE'?'FARMING_TOOL':item.category,GLOVES:'EQUIPMENT',BELT:'EQUIPMENT',NECKLACE:'EQUIPMENT',BRACELET:'EQUIPMENT',CLOAK:'EQUIPMENT'};
 const order=ENCHANT_PRIORITY[aliases[item.category]||item.category]||[],rank=new Map(order.map((id,n)=>[id,n]));
 return [...enchants].sort((a,b)=>(rank.get(a.id)??10000)-(rank.get(b.id)??10000)||a.name.localeCompare(b.name));
}
export function selectEnchant(selected,id,level,catalog) {
 const next={...selected}; delete next[id]; if (!level) return next;
 const e=catalog.enchants.find(e=>e.id===id); if (!e?.levels.some(x=>x.level===level)) return next;
 if (id==='ultimate_one_for_all') return {[id]:level};
 delete next.ultimate_one_for_all;
 for (const group of catalog.conflicts) if(group.includes(id)) for(const other of group) delete next[other];
 if(e.ultimate) for(const other of catalog.enchants) if(other.ultimate) delete next[other.id];
 next[id]=level;return next;
}
export function gemTypes(slot) {
 const all=['RUBY','AMETHYST','SAPPHIRE','JASPER','ONYX','JADE','AMBER','TOPAZ','OPAL','AQUAMARINE','CITRINE','PERIDOT'];
 return slot==='UNIVERSAL'?all:slot==='COMBAT'?['RUBY','AMETHYST','SAPPHIRE','JASPER','ONYX']:slot==='DEFENSIVE'?['RUBY','AMETHYST','OPAL']:slot==='MINING'?['JADE','AMBER','TOPAZ']:all.includes(slot)?[slot]:[];
}
export function availableReforges(catalog,item) {
 const groups={SWORD:['SWORD','LONGSWORD'],ROD:['FISHING_ROD'],ARMOR:['HELMET','CHESTPLATE','LEGGINGS','BOOTS'],EQUIPMENT:['GLOVES','BELT','NECKLACE','BRACELET','CLOAK'],PICKAXE:['PICKAXE','DRILL','GAUNTLET'],FARMING_TOOL:['FARMING_TOOL','AXE']};
 return catalog.reforges.filter(r=>typeof r.types==='object'?r.types.internalName?.includes(item.id):r.types.split('/').some(t=>(groups[t]||[t]).includes(item.category)));
}
export function availableUniqueUpgrades(catalog,item) {
 return (catalog.uniqueUpgrades||[]).filter(u=>(u.itemIds||[]).includes(item.id)||(u.categories||[]).includes(item.category));
}
export function enchantPlan(e,level) {
 const l=e.levels.find(x=>x.level===level);if(!l)return {options:[],note:'Unsupported level'};
 if(l.table) return {options:[[]],note:`Apply with XP (${l.xp??'?'} levels). No book needed.`,xp:l.xp};
 if(e.gameplay) {
  const first=e.levels[0];return {options:first.tag?[[{tag:first.tag,quantity:1}]]:[],note:level>1?'Buy level I, then level through gameplay.':'Buy the starter book.'};
 }
 // Price book enchantments from the lowest tracked level available. Each
 // anvil combination consumes two equal books, so every level doubles count.
 const first=e.levels.find(x=>x.level<=level&&x.tag);
 const options=l.recipe?[l.recipe]:first?[[{tag:first.tag,quantity:2**(level-first.level)}]]:[];
 return {options,note:l.recipe?'Use the verified recipe.':first?`Combine ${2**(level-first.level)} level ${first.level} book${level===first.level?'':'s'}`+(l.xp?` (${l.xp} XP levels)`:'')+'.':'No tracked book or verified recipe for this level.',xp:l.xp};
}
export function buildPlan(catalog,item,state) {
 const groups=[];const add=(name,lines,fee=0,note='')=>groups.push({name,options:[lines],fee,note});
 if(state.buyBase)add('Clean '+item.name,[{tag:item.id,quantity:1,market:'auction',clean:true}]);
 for(const [id,level] of Object.entries(state.enchants)) {const e=catalog.enchants.find(e=>e.id===id);if(!e||!applicable(e,item))continue;groups.push({name:`${e.name} ${level}`,fee:0,...enchantPlan(e,level)});}
 const u=state.upgrades;
 if(u.recomb)add('Recombobulator',[{tag:'RECOMBOBULATOR_3000',quantity:1}]);
 if(u.hpb)add('Hot Potato Books',[{tag:'HOT_POTATO_BOOK',quantity:typeof u.hpb==='number'?u.hpb:10}]);
 if(u.fuming)add('Fuming Potato Books',[{tag:'FUMING_POTATO_BOOK',quantity:typeof u.fuming==='number'?u.fuming:5}]);
 if(u.war)add('The Art of War',[{tag:'THE_ART_OF_WAR',quantity:1}]);
 for(const upgrade of availableUniqueUpgrades(catalog,item)) {
  if(upgrade.choices){const choice=upgrade.choices.find(c=>c.tag===u.unique?.[upgrade.id]);if(choice)add(choice.name,[{tag:choice.tag,quantity:1}]);continue}
  const count=Math.max(0,Math.min(upgrade.max||1,Number(u.unique?.[upgrade.id])||0));
  if(count)add(upgrade.name,upgrade.materials.map(m=>({...m,quantity:m.quantity*count})));
 }
 const costs=cost=>{const lines=[];let fee=0;for(const c of cost||[])if(c.type==='ESSENCE')lines.push({tag:'ESSENCE_'+c.essence_type,quantity:c.amount});else if(c.type==='ITEM')lines.push({tag:c.item_id,quantity:c.amount});else if(c.type==='COINS')fee+=c.coins;return {lines,fee};};
 const starCosts=item.upgrade_costs||[];
 if(u.stars>0) {
  if(!item.dungeon_item && item.dungeon_item_conversion_cost){const c=item.dungeon_item_conversion_cost;add('Dungeon conversion',[{tag:'ESSENCE_'+c.essence_type,quantity:c.amount}]);}
  for(let n=0;n<Math.min(u.stars,starCosts.length);n++){const c=costs(starCosts[n]);add(`Star ${n+1}`,c.lines,c.fee);}
  if(item.dungeon_item || item.dungeon_item_conversion_cost)for(let n=5;n<u.stars;n++)add(`Master Star ${n-4}`,[{tag:['FIRST','SECOND','THIRD','FOURTH','FIFTH'][n-5]+'_MASTER_STAR',quantity:1}]);
 }
 const r=availableReforges(catalog,item).find(r=>r.tag===u.reforge);
 if(r) {const tiers=['COMMON','UNCOMMON','RARE','EPIC','LEGENDARY','MYTHIC','DIVINE'];const tier=tiers[Math.min(tiers.length-1,tiers.indexOf(item.tier)+(u.recomb?1:0))];add(r.name,[{tag:r.tag,quantity:1}],Number(state.reforgeFee??r.fees[tier]??0),'Stone application fee is editable in settings.');}
 for(const [index,tag] of Object.entries(state.gems)) if(tag && item.gemstone_slots?.[index]) {const slot=item.gemstone_slots[index];const c=costs(slot.costs);add(`Gemstone slot ${Number(index)+1}`,[...c.lines,{tag,quantity:1}],c.fee,'Includes unlocking this slot on a clean item.');}
 return groups;
}
// Standing bids are not evidence of fills. Use a conservative liquidity/spread gate for books.
export function bookOrderEligibility(snapshot,quantity,tag) {
 if(!tag.startsWith('ENCHANTMENT_'))return {eligible:true};
 if(snapshot.stale)return {eligible:false,reason:'Stale book market'};
 const minimum=Math.max(20,quantity*7);
 if(!Number.isFinite(snapshot.buyMovingWeek)||!Number.isFinite(snapshot.sellMovingWeek))return {eligible:false,reason:'Book trading volume unavailable'};
 if(Math.min(snapshot.buyMovingWeek,snapshot.sellMovingWeek)<minimum)return {eligible:false,reason:'Low book trading volume'};
 const ask=Math.min(...(snapshot.offers||[]).filter(o=>o.amount>0&&o.pricePerUnit>0).map(o=>o.pricePerUnit));
 const bid=Math.max(0,...(snapshot.bids||[]).filter(o=>o.amount>0&&o.pricePerUnit>0).map(o=>o.pricePerUnit));
 if(!Number.isFinite(ask)||!bid||bid>ask||(ask-bid)/ask>0.20)return {eligible:false,reason:'Wide or invalid book spread'};
 return {eligible:true};
}
export function snapshotQuote(snapshot,quantity=1,threshold=5,mode='smart',tag='') {
 if(snapshot?.error)return {status:'missing',error:snapshot.error};
 if(!snapshot)return {status:'pending'};
 if(snapshot.market==='auction')return Number.isFinite(snapshot.price)?{status:snapshot.stale?'stale':'ready',cost:snapshot.price*quantity,method:'Clean BIN',time:snapshot.time,link:snapshot.link}:{status:'missing',error:snapshot.note||'No clean BIN found'};
 let left=quantity,instant=0;const offers=[...(snapshot.offers||[])].filter(o=>Number.isFinite(o.pricePerUnit)&&o.pricePerUnit>0&&Number.isFinite(o.amount)&&o.amount>0).sort((a,b)=>a.pricePerUnit-b.pricePerUnit);
 for(const offer of offers){const n=Math.min(left,offer.amount);instant+=n*offer.pricePerUnit;left-=n;if(left<=0)break;}
 if(left>0)instant=null;
 const bid=snapshot.bids?.filter(b=>Number.isFinite(b.pricePerUnit)&&b.pricePerUnit>0&&Number.isFinite(b.amount)&&b.amount>0).reduce((a,b)=>Math.max(a,b.pricePerUnit),0)||0;
 const eligibility=bookOrderEligibility(snapshot,quantity,tag);
 const order=eligibility.eligible&&bid>0?(bid+0.1)*quantity:null;
 const saving=instant>0&&order!=null?Math.max(0,(instant-order)/instant*100):null;
 const useOrder=mode==='order'?order!==null:mode==='instant'?false:instant!==null&&order!==null&&saving>=threshold;
 const cost=mode==='order'&&eligibility.eligible?order:useOrder?order:instant;
 return {status:cost==null?'missing':snapshot.stale?'stale':'ready',cost,instant,order,saving,orderFiltered:!eligibility.eligible,orderReason:eligibility.reason,method:((mode==='order'&&eligibility.eligible)||useOrder)?'Buy order':'Instant buy',time:snapshot.time,link:snapshot.link,error:cost==null?'Not enough live sell offers':undefined};
}
export function resolvePlan(groups,snapshots,{threshold=5,mode='smart',overrides={}}={}) {
 const quote=line=> overrides[line.tag]>0?{status:'manual',cost:overrides[line.tag]*line.quantity,method:'Your price'}:snapshotQuote(snapshots[line.tag],line.quantity,threshold,mode,line.tag);
 const resolved=groups.map(group=>{
  const options=group.options.map(lines=>({lines:lines.map(line=>({...line,...quote(line)}))}));
  for(const o of options){o.ready=o.lines.every(x=>['ready','stale','manual'].includes(x.status));o.cost=o.ready?o.lines.reduce((s,l)=>s+l.cost,0)+group.fee:null;}
  const complete=options.filter(o=>o.ready).sort((a,b)=>a.cost-b.cost);const chosen=complete[0]||options[0];
  return {...group,lines:chosen?.lines||[],cost:chosen?.cost??null,complete:!!chosen?.ready,alternativesPending:options.some(o=>o.lines.some(l=>l.status==='pending'))};
 });
 // Aggregate matching tags before pricing so depth is shared across all upgrades.
 const aggregated={};let fees=0;for(const g of resolved) {fees+=g.fee||0;for(const l of g.lines){aggregated[l.tag]??={tag:l.tag,quantity:0};aggregated[l.tag].quantity+=l.quantity;}}
 const materials=Object.values(aggregated).map(l=>({...l,...quote(l)}));
 const missing=resolved.filter(g=>!g.complete).length+materials.filter(l=>l.status==='missing').length;
 return {groups:resolved,materials,fees,total:materials.reduce((s,l)=>s+(l.cost||0),0)+fees,complete:missing===0&&materials.every(l=>['ready','stale','manual'].includes(l.status)),pending:materials.some(l=>l.status==='pending')||resolved.some(g=>g.alternativesPending),stale:materials.some(l=>l.status==='stale'),missing};
}
export const defaultState=()=>({item:'DARK_CLAYMORE',buyBase:true,enchants:{},upgrades:{recomb:false,hpb:false,fuming:false,war:false,stars:0,reforge:'',unique:{}},gems:{},threshold:5,mode:'smart',overrides:{}});
export function claymorePreset(){const s=defaultState();s.enchants={ultimate_chimera:3,critical:7,ender_slayer:7,fire_aspect:3,first_strike:4,lethality:6,prosecute:6,sharpness:7,smite:7,titan_killer:7};s.upgrades={recomb:true,hpb:true,fuming:true,war:true,stars:10,reforge:'WITHER_BLOOD'};s.gems={0:'PERFECT_ONYX_GEM',1:'PERFECT_ONYX_GEM'};return s;}


