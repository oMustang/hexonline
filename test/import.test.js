import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {parseTooltip} from '../public/import-core.js';import {galleryItems} from '../public/gallery.js';import {buildPlan} from '../public/core.js';
const catalog=JSON.parse(fs.readFileSync(new URL('../public/catalog.json',import.meta.url))),item=catalog.items.find(i=>i.id==='DARK_CLAYMORE');
const tooltip='Withered Dark Claymore\nDamage: +500\nChimera IV, Sharpness VII\nHot Potato Books: 3\nFuming Potato Books: 2\nStars: 5\nGemstone Slot 1: Perfect Onyx\nMYTHIC DUNGEON SWORD';
test('readable tooltip imports compatible levels, reforge, rarity, counts, stars, and explicit gems',()=>{const r=parseTooltip(tooltip,90,catalog,item);assert.equal(r.state.enchants.ultimate_chimera,4);assert.equal(r.state.enchants.sharpness,7);assert.equal(r.state.upgrades.reforge,'WITHER_BLOOD');assert.equal(r.state.upgrades.recomb,true);assert.equal(r.state.upgrades.hpb,3);assert.equal(r.state.upgrades.fuming,2);assert.equal(r.state.upgrades.stars,5);assert.equal(r.state.gems[0],'PERFECT_ONYX_GEM');const lines=buildPlan(catalog,item,r.state).flatMap(g=>g.options[0]);assert.equal(lines.find(l=>l.tag==='HOT_POTATO_BOOK').quantity,3);});
test('bad quality, wrong item, unsupported levels, and conflicting enchants fail without a guessed build',()=>{for(const [text,confidence] of [[tooltip,20],['noise',99],[tooltip.replaceAll('Dark Claymore','Hyperion'),95],[tooltip.replace('Chimera IV','Chimera IX'),95],[tooltip.replace('Chimera IV','Chimera'),95],[tooltip.replace('Chimera IV','Chimera IV, Ultimate Wise V'),95]])assert.throws(()=>parseTooltip(text,confidence,catalog,item));});
test('clean tooltips can be imported but must contain item name, rarity, and stats',()=>{assert.equal(parseTooltip('Dark Claymore\nDamage: +500\nLEGENDARY DUNGEON SWORD',90,catalog,item).detected.length,0);assert.throws(()=>parseTooltip('Dark Claymore\nChimera IV',90,catalog,item));});
test('tooltip import recognizes visible wand, deployable, and weapon-specific upgrades',()=>{
 const wand=catalog.items.find(i=>i.id==='WAND_OF_ATONEMENT'),orb=catalog.items.find(i=>i.id==='PLASMAFLUX_POWER_ORB'),hyperion=catalog.items.find(i=>i.id==='HYPERION');
 const w=parseTooltip('Wand of Atonement\nMana Disintegrators: 10\nPower Scroll: Jasper\nLEGENDARY WAND',95,catalog,wand);assert.equal(w.state.upgrades.unique.mana_disintegrator,10);assert.equal(w.state.upgrades.unique.power_scroll,'JASPER_POWER_SCROLL');
 const d=parseTooltip('Plasmaflux Power Orb\nMana Disintegrators: 5\nJalapeno Book: Applied\nLEGENDARY DEPLOYABLE',95,catalog,orb);assert.equal(d.state.upgrades.unique.mana_disintegrator,5);assert.equal(d.state.upgrades.unique.jalapeno_book,1);assert.equal(d.state.upgrades.unique.power_scroll,undefined);
 const b=parseTooltip('Hyperion\nKills: 1,234\nLEGENDARY DUNGEON SWORD',95,catalog,hyperion);assert.equal(b.state.upgrades.unique.book_of_stats,1);
});
test('category galleries include longswords and replace previous items where the pool permits',()=>{const swords=Array.from({length:50},(_,n)=>({id:String(n),category:n%2?'SWORD':'LONGSWORD',tier:'LEGENDARY'}));const first=galleryItems(swords,'SWORD',[],()=>0.4),second=galleryItems(swords,'SWORD',first.map(i=>i.id),()=>0.8);assert.equal(first.length,20);assert.equal(new Set(first.map(i=>i.id)).size,20);assert.ok(first.some(i=>i.category==='LONGSWORD'));assert.ok(second.every(i=>!first.some(a=>a.id===i.id)));assert.equal(galleryItems([...swords,{id:'bow',category:'BOW'}],'BOW')[0].id,'bow');});

test('default Minecraft glyph reader preserves roman levels exactly',async()=>{
 const {readPixelText}=await import('../public/pixel-ocr.js'),font=JSON.parse(fs.readFileSync(new URL('../public/pixel-font.json',import.meta.url)));
 const text='Chimera IV, Sharpness VII',scale=3,width=500,height=35,data=new Uint8ClampedArray(width*height*4);for(let n=3;n<data.length;n+=4)data[n]=255;
 let left=3;for(const char of text){if(char===' '){left+=12;continue}const glyph=font[char];for(let y=0;y<8;y++)for(let x=0;x<glyph[0].length;x++)if(glyph[y][x]==='1')for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){const n=((3+y*scale+dy)*width+left+x*scale+dx)*4;data[n+2]=255}left+=(glyph[0].length+1)*scale;}
 const result=readPixelText({width,height,data},font);assert.equal(result.text,text);assert.equal(result.confidence,100);
});

