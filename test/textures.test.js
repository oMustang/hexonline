import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const atlas=JSON.parse(readFileSync(new URL('../public/texture-atlas.json',import.meta.url)));
const primary=JSON.parse(readFileSync(new URL('../public/icon-map.json',import.meta.url)));
const css=readFileSync(new URL('../public/textures.css',import.meta.url),'utf8');
test('primary pack wins over fallback for every previously mapped item',()=>{
 for(const [id,entry] of Object.entries(primary.items)){
  if(!entry.texture)continue;
  assert.equal(atlas.items[id]?.source,'skyblockpack',id);
  assert.equal(atlas.items[id]?.texture,entry.texture,id);
 }
});
test('missing primary artwork uses pinned FurfSky for weapons, tools, and armor',()=>{
 assert.equal(atlas.source.fallback.commit,'9b8308f569fbe826cdb06a385b27788155902ac5');
 for(const id of ['TERMINATOR','DIVAN_DRILL','POWER_WITHER_CHESTPLATE','HOT_POTATO_BOOK','RECOMBOBULATOR_3000'])assert.equal(atlas.items[id]?.source,'furfsky',id);
});
test('every resolved icon has a valid sprite class and an atlas position',()=>{
 const image=readFileSync(new URL('../public/texture-atlas.png',import.meta.url));
 const width=image.readUInt32BE(16),height=image.readUInt32BE(20);
 for(const entry of Object.values(atlas.items)){
  assert.match(entry.className,/^tex-[a-z0-9_]+$/);
  const rule=css.split('\n').find(line=>line.startsWith('.'+entry.className+'{'));
  assert.ok(rule,entry.className);
  const [,x,y]=rule.match(/background-position:(-?\d+)px (-?\d+)px/);
  assert.ok(-Number(x)*64/36<width&&-Number(y)*64/36<height);
 }
});

test('vanilla supplies base material and menu icons while preserving pack precedence',()=>{
 assert.equal(atlas.source.vanilla.ref,'23w46a');
 for(const id of ['UI_ENCHANTS','UI_ULTIMATE','UI_BOOKS'])assert.equal(atlas.items[id].source,'vanilla');
 assert.ok(Object.values(atlas.items).some(e=>e.source==='vanilla'&&e.material==='enchanted_book'));
});
