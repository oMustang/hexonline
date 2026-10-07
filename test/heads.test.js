import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../public/'+path,import.meta.url));
const heads=JSON.parse(read('head-atlas.json'));
const packed=JSON.parse(read('texture-atlas.json'));
const catalog=JSON.parse(read('catalog.json'));

test('custom head fallbacks fill helmets and materials without replacing pack artwork',()=>{
 const merged={...heads.items,...packed.items};
 for(const [id,icon] of Object.entries(packed.items))assert.deepEqual(merged[id],icon,id);
 for(const id of ['SHARK_SCALE_HELMET','ADAPTIVE_HELMET','SLIME_HAT'])assert.equal(merged[id]?.source,'hypixel-head',id);
 for(const id of ['FIFTH_MASTER_STAR','PERFECT_SAPPHIRE_GEM'])assert.ok(packed.items[id]?.sprite,id);
 assert.ok(catalog.items.filter(i=>heads.items[i.id]).length>=130);
 assert.ok(Object.keys(heads.items).some(id=>catalog.bazaar.includes(id)));
});

test('head sprite positions exist, are in bounds, and retain immutable texture provenance',()=>{
 const png=read('head-atlas.png');const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
 const css=read('heads.css').toString();
 assert.equal(heads.source.endpoint,'https://api.hypixel.net/v2/resources/skyblock/items');
 assert.match(heads.source.resourceSha256,/^[a-f0-9]{64}$/);
 for(const [id,icon]of Object.entries(heads.items)){
  assert.match(icon.textureHash,/^[a-f0-9]{32,64}$/,id);
  assert.equal(icon.className,'head-icon head-'+icon.textureHash,id);
  const rule=css.split('\n').find(line=>line.startsWith('.head-icon.head-'+icon.textureHash+'{'));
  assert.ok(rule,id);const [,x,y]=rule.match(/background-position:(-?\d+)px (-?\d+)px/);
  assert.ok(-Number(x)*64/36<width&&-Number(y)*64/36<height,id);
  assert.ok(!packed.items[id]?.sprite,id+' replaces existing artwork');
 }
});
