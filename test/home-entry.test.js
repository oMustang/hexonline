import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../public/home.js',import.meta.url),'utf8');
function harness({seen=false,reduced=false,shared=false,blocked=false,sessionSeen=false}={}) {
  const local=new Map(seen?[['hex-entry-seen-v1','1']]:[]),session=new Map(sessionSeen?[['hex-entry-seen-v1','1']]:[]);
  const storage=(map,fail=false)=>({getItem(k){if(fail)throw Error('blocked');return map.get(k)},setItem(k,v){if(fail)throw Error('blocked');map.set(k,v)}});
  const elements={},timers=new Map(),events={};let next=0;
  const classes=()=>({add(){},remove(){}});
  for(const id of ['hex-entry','entry-altar-image','home-search','enter-hex','skip-entry','replay-entry']) elements[id]={open:false,events:{},classList:classes(),showModal(){this.open=true},close(){this.open=false},focus(){this.focused=true},getAttribute(k){return this[k]},addEventListener(k,v){this.events[k]=v}};
  const motion={matches:reduced,addEventListener(k,v){events.motion=v}};
  vm.runInNewContext(source,{document:{getElementById:id=>elements[id],body:{classList:classes()}},localStorage:storage(local,blocked),sessionStorage:storage(session),location:{hash:shared?'#b=shared':''},matchMedia:q=>q.includes('reduced')?motion:{matches:true},window:{addEventListener(k,v){events[k]=v}},setTimeout(f,ms){timers.set(++next,{f,ms});return next},clearTimeout(id){timers.delete(id)}});
  return {elements,local,session,timers,events,motion,click(id){elements[id].events.click()},complete(){for(const {f} of [...timers.values()])f()}};
}
test('first visit enters once, then focuses search',()=>{
  const h=harness();assert.ok(h.elements['hex-entry'].open);assert.equal(h.elements['entry-altar-image'].src,'/assets/hex-altar.png');
  h.click('enter-hex');h.click('enter-hex');assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].ms,1950);
  h.complete();assert.equal(h.elements['hex-entry'].open,false);assert.ok(h.elements['home-search'].focused);assert.equal(h.local.get('hex-entry-seen-v1'),'1');
});
test('returning visits, reduced motion, and shared builds bypass the entrance and image download',()=>{
  for(const options of [{seen:true},{reduced:true},{shared:true},{blocked:true,sessionSeen:true}]){
    const h=harness(options);assert.equal(h.elements['hex-entry'].open,false);assert.equal(h.elements['entry-altar-image'].src,undefined);
  }
});
test('skip, Escape, and replay stay usable with storage unavailable',()=>{
  const h=harness({blocked:true});h.click('skip-entry');assert.equal(h.elements['hex-entry'].open,false);assert.equal(h.session.get('hex-entry-seen-v1'),'1');
  h.click('replay-entry');assert.equal(h.elements['hex-entry'].open,true);
  let prevented=false;h.elements['hex-entry'].events.cancel({preventDefault(){prevented=true}});assert.ok(prevented);assert.equal(h.elements['hex-entry'].open,false);
});
test('leaving during entry cancels the animation and remembers the visit',()=>{
  const h=harness();h.click('enter-hex');h.events.pagehide();assert.equal(h.timers.size,0);assert.equal(h.elements['hex-entry'].open,false);assert.equal(h.local.get('hex-entry-seen-v1'),'1');
});
