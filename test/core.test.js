import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {snapshotQuote,selectEnchant,buildPlan,resolvePlan,claymorePreset,enchantPlan,availableReforges,availableUniqueUpgrades,defaultState} from '../public/core.js';
import {cleanAuction,normalizeSnapshot} from '../src/worker.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../public/catalog.json',import.meta.url)));
const item=catalog.items.find(i=>i.id==='DARK_CLAYMORE');
const snap=(instant,order,amount=1000)=>({market:'bazaar',offers:[{pricePerUnit:instant,amount}],bids:[{pricePerUnit:order-0.1,amount}],time:new Date().toISOString()});
test('5% switches to an order at the boundary; threshold is adjustable',()=>{assert.equal(snapshotQuote(snap(100,95),1,5).method,'Buy order');assert.equal(snapshotQuote(snap(100,95.01),1,5).method,'Instant buy');assert.equal(snapshotQuote(snap(100,90),1,20).method,'Instant buy');assert.equal(snapshotQuote(snap(100,99),1,0).method,'Buy order');});
test('instant buys consume market depth; shortages are never zero',()=>{const s=snap(10,9,2);s.offers.push({pricePerUnit:20,amount:2});assert.equal(snapshotQuote(s,3,50).cost,40);assert.equal(snapshotQuote(s,5).status,'missing');assert.equal(snapshotQuote(s,5).cost,null);});
test('current enchant coexistence and conflict replacement',()=>{let s=selectEnchant({},'sharpness',7,catalog);s=selectEnchant(s,'smite',7,catalog);assert.equal(s.sharpness,7);assert.equal(s.smite,7);s=selectEnchant(s,'first_strike',4,catalog);s=selectEnchant(s,'triple_strike',4,catalog);assert.equal(s.first_strike,undefined);s=selectEnchant(s,'ultimate_chimera',3,catalog);s=selectEnchant(s,'ultimate_wise',5,catalog);assert.equal(s.ultimate_chimera,undefined);s=selectEnchant(s,'ultimate_one_for_all',1,catalog);assert.deepEqual(s,{ultimate_one_for_all:1});});
test('table enchants need XP; gameplay enchants use one starter book',()=>{const first=catalog.enchants.find(e=>e.id==='first_strike');assert.deepEqual(enchantPlan(first,4).options,[[]]);const champion=catalog.enchants.find(e=>e.id==='champion');assert.deepEqual(enchantPlan(champion,10).options,[[{tag:'ENCHANTMENT_CHAMPION_1',quantity:1}]]);});
test('Claymore includes essence, five distinct master stars and both slot unlocks',()=>{const g=buildPlan(catalog,item,claymorePreset());const lines=g.flatMap(x=>x.options[0]||[]);assert.equal(lines.filter(x=>x.tag==='ESSENCE_WITHER').reduce((s,l)=>s+l.quantity,0),3350);assert.equal(lines.filter(x=>x.tag.endsWith('_MASTER_STAR')).length,5);assert.equal(lines.filter(x=>x.tag==='PERFECT_ONYX_GEM').reduce((s,l)=>s+l.quantity,0),2);assert.equal(lines.filter(x=>x.tag==='FINE_JASPER_GEM').reduce((s,l)=>s+l.quantity,0),80);assert.equal(lines.find(x=>x.tag==='HOT_POTATO_BOOK').quantity,10);assert.equal(lines.find(x=>x.tag==='FUMING_POTATO_BOOK').quantity,5);assert.ok(lines.some(x=>x.tag==='ENDSTONE_IDOL'));assert.ok(lines.some(x=>x.tag==='SEVERED_HAND'));});
test('all enchant books use the required count of their lowest tracked level',()=>{const chimera=catalog.enchants.find(e=>e.id==='ultimate_chimera'),critical=catalog.enchants.find(e=>e.id==='critical'),mana=catalog.enchants.find(e=>e.id==='strong_mana');assert.deepEqual(enchantPlan(chimera,3).options,[[{tag:'ENCHANTMENT_ULTIMATE_CHIMERA_1',quantity:4}]]);assert.deepEqual(enchantPlan(critical,7).options,[[{tag:'ENCHANTMENT_CRITICAL_6',quantity:2}]]);assert.deepEqual(enchantPlan(mana,10).options,[[{tag:'ENCHANTMENT_STRONG_MANA_1',quantity:512}]]);const r=resolvePlan([{name:'Chimera III',fee:0,...enchantPlan(chimera,3)}],{ENCHANTMENT_ULTIMATE_CHIMERA_1:snap(10,10)});assert.equal(r.total,40);assert.equal(r.materials[0].quantity,4);});
test('aggregate quantities share sell depth across upgrade groups',()=>{const g=[{name:'a',fee:0,options:[[{tag:'A',quantity:2}]]},{name:'b',fee:0,options:[[{tag:'A',quantity:2}]]}];const s=snap(10,9,2);s.offers.push({pricePerUnit:20,amount:2});const r=resolvePlan(g,{A:s},{threshold:50});assert.equal(r.total,60);assert.equal(r.materials[0].quantity,4);});
test('missing and stale values stay explicit',()=>{const g=[{name:'Unknown',fee:0,options:[]}];assert.equal(resolvePlan(g,{}).complete,false);assert.equal(snapshotQuote({...snap(10,9),stale:true}).status,'stale');});
test('clean BIN rejects applied enchants, stars and rarity changes',()=>{const a={bin:true,count:1,tier:'LEGENDARY',reforge:'None',enchantments:[],flatNbt:{uid:'a',timestamp:'t'},end:new Date(Date.now()+100000).toISOString(),startingBid:1};assert.equal(cleanAuction(a,item),true);assert.equal(cleanAuction({...a,enchantments:[{type:'critical',level:7}]},item),false);assert.equal(cleanAuction({...a,flatNbt:{dungeon_item_level:'1'}},item),false);assert.equal(cleanAuction({...a,tier:'MYTHIC'},item),false);});
test('Cofl snapshot normalization uses offer and bid sides correctly',()=>{const raw={timeStamp:new Date().toISOString().slice(0,-1),buyOrders:[{pricePerUnit:10,amount:2}],sellOrders:[{pricePerUnit:8,amount:5}]};const normalized=normalizeSnapshot(raw,'HOT_POTATO_BOOK');assert.equal(normalized.offers[0].pricePerUnit,10);assert.equal(normalized.bids[0].pricePerUnit,8);assert.equal(normalized.stale,false);});

test('order-only mode does not silently fall back to an instant buy',()=>{const s=snap(100,95);s.bids=[];assert.equal(snapshotQuote(s,1,5,'order').status,'missing');assert.equal(snapshotQuote(s,1,5,'order').cost,null);});


const bookTag='ENCHANTMENT_ULTIMATE_CHIMERA_4';
const liquid=(ask=100,bid=90,volume=100)=>({...snap(ask,bid),buyMovingWeek:volume,sellMovingWeek:volume});
test('thin and implausible book bids fall back to sell offers even in order mode',()=>{
 for(const s of [liquid(100,90,4),liquid(100,30),snap(100,90),{...liquid(),stale:true}]){
  for(const mode of ['smart','order']){const q=snapshotQuote(s,1,5,mode,bookTag);assert.equal(q.method,'Instant buy');assert.equal(q.cost,100);assert.equal(q.order,null);assert.equal(q.orderFiltered,true);}
 }
});
test('liquid narrow-spread books allow orders; volume scales with requested quantity',()=>{
 assert.equal(snapshotQuote(liquid(),1,5,'smart',bookTag).method,'Buy order');
 assert.equal(snapshotQuote(liquid(100,90,20),3,5,'order',bookTag).method,'Instant buy');
 assert.equal(snapshotQuote(liquid(100,90,21),3,5,'order',bookTag).method,'Buy order');
 const noOffers={...liquid(100,30,4),offers:[]};assert.equal(snapshotQuote(noOffers,1,5,'order',bookTag).status,'missing');
});
test('unfillable high-level books cannot undercut real lower-level combinations',()=>{
 const e=catalog.enchants.find(e=>e.id==='ultimate_chimera');
 const quotes={ENCHANTMENT_ULTIMATE_CHIMERA_4:liquid(1000,1,4),ENCHANTMENT_ULTIMATE_CHIMERA_3:liquid(450,10,4),ENCHANTMENT_ULTIMATE_CHIMERA_2:liquid(200,10,4),ENCHANTMENT_ULTIMATE_CHIMERA_1:liquid(80,1,4)};
 const result=resolvePlan([{name:'Chimera IV',fee:0,...enchantPlan(e,4)}],quotes);
 assert.equal(result.total,640);assert.equal(result.materials[0].tag,'ENCHANTMENT_ULTIMATE_CHIMERA_1');assert.equal(result.materials[0].quantity,8);assert.equal(result.materials[0].method,'Instant buy');
});
test('normalization preserves reported weekly volume without inventing missing volume',()=>{
 const normalized=normalizeSnapshot({buyMovingWeek:18,sellMovingWeek:4,timeStamp:new Date().toISOString()},bookTag);
 assert.equal(normalized.buyMovingWeek,18);assert.equal(normalized.sellMovingWeek,4);assert.equal(normalizeSnapshot({},bookTag).sellMovingWeek,null);
});
test('unique upgrades are limited to compatible items and include every material',()=>{
 const hyperion=catalog.items.find(i=>i.id==='HYPERION'),aotv=catalog.items.find(i=>i.id==='ASPECT_OF_THE_VOID');
 assert.deepEqual(availableUniqueUpgrades(catalog,hyperion).map(x=>x.id),['implosion','shadow_warp','wither_shield','book_of_stats','power_scroll']);
 assert.deepEqual(availableUniqueUpgrades(catalog,aotv).map(x=>x.id),['etherwarp','transmission_tuner','book_of_stats','power_scroll']);
 const s=defaultState();s.item=aotv.id;s.buyBase=false;s.upgrades.unique={etherwarp:1,transmission_tuner:4};
 const lines=buildPlan(catalog,aotv,s).flatMap(x=>x.options[0]);
 assert.ok(lines.some(x=>x.tag==='ETHERWARP_CONDUIT'&&x.quantity===1));assert.ok(lines.some(x=>x.tag==='ETHERWARP_MERGER'&&x.quantity===1));assert.ok(lines.some(x=>x.tag==='TRANSMISSION_TUNER'&&x.quantity===4));
});
test('item-specific reforges stay item-specific',()=>{
 const midas=catalog.items.find(i=>i.id==='MIDAS_SWORD'),aotv=catalog.items.find(i=>i.id==='ASPECT_OF_THE_VOID'),claymore=catalog.items.find(i=>i.id==='DARK_CLAYMORE');
 assert.ok(availableReforges(catalog,midas).some(x=>x.tag==='MIDAS_JEWEL'));assert.ok(availableReforges(catalog,aotv).some(x=>x.tag==='AOTE_STONE'));assert.ok(!availableReforges(catalog,claymore).some(x=>['MIDAS_JEWEL','AOTE_STONE'].includes(x.tag)));
});
test('wands and deployables expose only their valid Hex upgrades',()=>{
 const wand=catalog.items.find(i=>i.id==='WAND_OF_ATONEMENT'),orb=catalog.items.find(i=>i.id==='PLASMAFLUX_POWER_ORB');assert.ok(wand);assert.ok(orb);
 assert.deepEqual(availableUniqueUpgrades(catalog,wand).map(x=>x.id),['mana_disintegrator','power_scroll']);
 assert.deepEqual(availableUniqueUpgrades(catalog,orb).map(x=>x.id),['mana_disintegrator','jalapeno_book']);
});
test('power scroll choice is exclusive and prices the selected scroll',()=>{
 const wand=catalog.items.find(i=>i.id==='WAND_OF_ATONEMENT'),s=defaultState();s.item=wand.id;s.buyBase=false;s.upgrades.unique={power_scroll:'JASPER_POWER_SCROLL'};
 const lines=buildPlan(catalog,wand,s).flatMap(x=>x.options[0]);assert.deepEqual(lines,[{tag:'JASPER_POWER_SCROLL',quantity:1}]);
});
test('Art of Peace and Book of Stats are assigned to the Books menu',()=>{
 for(const id of ['art_of_peace','book_of_stats'])assert.equal(catalog.uniqueUpgrades.find(x=>x.id===id).menu,'books');
});

