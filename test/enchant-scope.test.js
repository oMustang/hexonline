import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applicable,buildPlan,selectEnchant,defaultState} from '../public/core.js';
const catalog=JSON.parse(readFileSync(new URL('../public/catalog.json',import.meta.url)));
const enchant=id=>catalog.enchants.find(e=>e.id===id);
const item=category=>catalog.items.find(i=>i.category===category);

test('armor enchantments respect helmet, chestplate, leggings, and boots slots',()=>{
 for(const [category,ids]of Object.entries({HELMET:['aqua_affinity','respiration','big_brain','small_brain','hecatomb','transylvanian'],CHESTPLATE:['counter_strike','true_protection','reflection'],LEGGINGS:['smarty_pants','tidal'],BOOTS:['depth_strider','sugar_rush','feather_falling']})){
  for(const id of ids){assert.ok(enchant(id),id);for(const slot of ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'])assert.equal(applicable(enchant(id),item(slot)),slot===category,id+' on '+slot);}
 }
 for(const slot of ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'])assert.ok(applicable(enchant('growth'),item(slot)));
});

test('all four mana enchants use tracked books and replace conflicting mana enchants',()=>{
 const ids=['hardened_mana','strong_mana','mana_vampire','ferocious_mana'];
 for(const id of ids){const e=enchant(id);assert.ok(e,id);assert.equal(e.levels.length,10);
  for(const slot of ['HELMET','CHESTPLATE','LEGGINGS','BOOTS'])assert.ok(applicable(e,item(slot)),id+' on '+slot);
  assert.equal(applicable(e,item('SWORD')),false);
  for(const level of e.levels)assert.ok(catalog.bazaar.includes(level.tag),id+' '+level.level);
 }
 assert.deepEqual(selectEnchant({strong_mana:10},'ferocious_mana',10,catalog),{ferocious_mana:10});
 const plan=buildPlan(catalog,item('HELMET'),{...defaultState(),buyBase:false,enchants:{strong_mana:10,depth_strider:3,sugar_rush:3}});
 assert.equal(plan.length,1);assert.deepEqual(plan[0].options,[[{tag:'ENCHANTMENT_STRONG_MANA_1',quantity:512}]]);
 assert.ok(!enchant('strong_vitality'));
});
