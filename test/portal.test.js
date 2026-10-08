import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/portal.js',import.meta.url),'utf8');
function harness({home=false,reduced=false}={}) {
  const events={},frames=new Map(),elements=[];
  let next=0,clock=0;
  const context=()=>({fillRect(){},clearRect(){},drawImage(){},createPattern(){return {}},createRadialGradient(){return {addColorStop(){}}}});
  const element=tag=>({tag,attrs:{},events:{},width:0,height:0,getContext:context,setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},addEventListener(k,v){this.events[k]=v},remove(){}});
  const nav={prepend(e){elements.push(e)}};
  const page={prepend(e){elements.push(e)},querySelector(){return nav}};
  const document={hidden:false,querySelector(){return home?null:page},createElement:element,addEventListener(k,v){events[k]=v},documentElement:{addEventListener(k,v){events[k]=v}}};
  const motion={matches:reduced,addEventListener(k,v){events.motion=v}};
  const sandbox={document,window:{addEventListener(k,v){events[k]=v}},matchMedia:()=>motion,localStorage:{getItem(){return null},setItem(){}},innerWidth:1200,innerHeight:800,performance:{now:()=>clock},requestAnimationFrame(f){frames.set(++next,f);return next},cancelAnimationFrame(id){frames.delete(id)},Image:class{width=16;height=512;set src(v){this.onload()}}};
  vm.runInNewContext(source,sandbox);
  return {events,frames,elements,document,motion,step(time){clock=time;const callbacks=[...frames.values()];frames.clear();callbacks.forEach(f=>f(time))}};
}
test('portal is absent on the home page',()=>{
  const h=harness({home:true});assert.equal(h.frames.size,0);assert.equal(h.elements.length,0);
  const home=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');assert.ok(!home.includes('/portal.js'));
});
test('portal animates and pauses cleanly across visibility and user controls',()=>{
  const h=harness();assert.equal(h.frames.size,1);
  h.events.pointermove({pointerType:'mouse',clientX:300,clientY:200});h.step(100);assert.equal(h.frames.size,1);
  h.document.hidden=true;h.events.visibilitychange();assert.equal(h.frames.size,0);
  h.document.hidden=false;h.events.visibilitychange();assert.equal(h.frames.size,1);
  const button=h.elements.find(e=>e.tag==='button');button.events.click();assert.equal(h.frames.size,0);
  button.events.click();assert.equal(h.frames.size,1);
  h.events.pagehide();assert.equal(h.frames.size,0);
});
test('reduced motion renders a static background and starts only when preference changes',()=>{
  const h=harness({reduced:true});assert.equal(h.frames.size,0);
  assert.equal(h.elements.find(e=>e.tag==='button').disabled,true);
  h.motion.matches=false;h.events.motion();assert.equal(h.frames.size,1);
});
