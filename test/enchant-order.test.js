import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applicable,sortEnchants} from '../public/core.js';
const catalog=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url)));
const item=category=>catalog.items.find(i=>i.category===category);
const ordered=category=>sortEnchants(catalog.enchants.filter(e=>applicable(e,item(category))&&!e.ultimate),item(category)).map(e=>e.id);

test('common armor enchants lead each valid slot',()=>{
 assert.deepEqual(ordered('HELMET').slice(0,5),['protection','growth','rejuvenate','respiration','aqua_affinity']);
 assert.deepEqual(ordered('CHESTPLATE').slice(0,5),['protection','growth','rejuvenate','thorns','true_protection']);
 assert.deepEqual(ordered('LEGGINGS').slice(0,5),['protection','growth','rejuvenate','thorns','smarty_pants']);
 assert.deepEqual(ordered('BOOTS').slice(0,6),['protection','growth','feather_falling','depth_strider','sugar_rush','rejuvenate']);
});

test('common weapon and tool enchants lead their categories',()=>{
 assert.deepEqual(ordered('SWORD').slice(0,5),['sharpness','critical','first_strike','giant_killer','ender_slayer']);
 assert.deepEqual(ordered('BOW').slice(0,5),['power','overload','infinite_quiver','snipe','piercing']);
 assert.deepEqual(ordered('PICKAXE').slice(0,4),['efficiency','fortune','compact','pristine']);
});

test('unranked enchants remain visible in alphabetical order',()=>{
 const sample=[{id:'z',name:'Zulu'},{id:'a',name:'Alpha'}];
 assert.deepEqual(sortEnchants(sample,{category:'VACUUM'}).map(e=>e.id),['a','z']);
});
