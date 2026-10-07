import {roman,weapon,armor,applicable,selectEnchant,gemTypes,availableReforges,buildPlan,resolvePlan,defaultState} from './core.js';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coin=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n)+' coins';
const compact=n=>{if(!Number.isFinite(n))return '—';const a=Math.abs(n);return (a>=1e9?(n/1e9).toFixed(2)+'B':a>=1e6?(n/1e6).toFixed(2)+'M':a>=1e3?(n/1e3).toFixed(1)+'K':Math.round(n).toLocaleString('en-US'))+' coins';};
let catalog,icons={},state=defaultState(),snapshots={},currentTab='enchants',fetching=false,quoteTimer,toastTimer,undoState=null;
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
function theme(){document.documentElement.dataset.theme=storage.get('hex-theme')||'light'}
function item(){return catalog.items.find(i=>i.id===state.item)}
function itemURL(id){return '/hex/?item='+encodeURIComponent(id)}
function iconMarkup(id,cls){const entry=icons[id];return '<span class="'+esc(cls||'item-icon')+' '+(entry?.sprite?'texture-icon '+esc(entry.className):'missing-icon')+'" aria-hidden="true"></span>'}
function name(tag){if(catalog.names[tag])return catalog.names[tag];if(tag.startsWith('ENCHANTMENT_')){const m=/^ENCHANTMENT_(.*)_(\d+)$/.exec(tag),e=catalog.enchants.find(e=>e.id===m?.[1]?.toLowerCase());if(e)return e.name+' '+roman(Number(m[2]))+' book'}return tag.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())}
function toast(message,undo){const t=$('toast');t.innerHTML='<span>'+esc(message)+'</span>'+(undo?'<button data-undo class="undo-button">Undo</button>':'');t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,5000)}
function save(){storage.set('hex-build-v1',JSON.stringify(state));storage.set('hex-build-v1-'+state.item,JSON.stringify(state))}
function loadBuild(id){let s;try{s=JSON.parse(storage.get('hex-build-v1-'+id)||storage.get('hex-build-v1'))}catch{}if(s&&id&&s.item!==id)s={...defaultState(),threshold:s.threshold,mode:s.mode};return s}
function normalize(s,itemId){
 const d=defaultState(),found=catalog.items.find(i=>i.id===itemId)||catalog.items.find(i=>i.id===s?.item)||catalog.items.find(i=>i.id===d.item);d.item=found.id;
 if(!s||typeof s!=='object')s={};d.buyBase=s.buyBase!==false;d.threshold=Math.max(0,Math.min(50,Number(s.threshold)||(s.threshold===0?0:5)));d.mode=['smart','order','instant'].includes(s.mode)?s.mode:'smart';
 for(const [id,lv] of Object.entries(s.enchants||{})){const e=catalog.enchants.find(e=>e.id===id);if(e&&applicable(e,found)&&e.levels.some(x=>x.level===Number(lv)))d.enchants=selectEnchant(d.enchants,id,Number(lv),catalog)}
 const u=s.upgrades||{};d.upgrades.recomb=!!u.recomb;if(weapon(found)||armor(found)){d.upgrades.hpb=!!u.hpb;d.upgrades.fuming=!!u.fuming}if(weapon(found))d.upgrades.war=!!u.war;
 const max=found.dungeon_item||found.dungeon_item_conversion_cost?Math.min(10,(found.upgrade_costs?.length||0)+5):found.upgrade_costs?.length||0;d.upgrades.stars=Math.max(0,Math.min(max,Math.floor(Number(u.stars)||0)));
 if(availableReforges(catalog,found).some(r=>r.tag===u.reforge))d.upgrades.reforge=u.reforge;
 for(const [ix,tag]of Object.entries(s.gems||{})){const slot=found.gemstone_slots?.[ix],m=/^(ROUGH|FLAWED|FINE|FLAWLESS|PERFECT)_([A-Z]+)_GEM$/.exec(tag);if(slot&&m&&gemTypes(slot.slot_type).includes(m[2]))d.gems[ix]=tag}
 if(s.reforgeFee!=null&&Number(s.reforgeFee)>=0)d.reforgeFee=Number(s.reforgeFee);for(const [tag,n]of Object.entries(s.overrides||{}))if((catalog.names[tag]||catalog.bazaar.includes(tag))&&Number(n)>0)d.overrides[tag]=Number(n);return d;
}
function updateURL(){const u=new URL(location.href);u.searchParams.set('item',state.item);history.replaceState({item:state.item},'',u)}
function update(){save();renderHeader();renderPreview();renderPrices();clearTimeout(quoteTimer);quoteTimer=setTimeout(fetchPrices,180)}
function choose(id,label,options,selected){return '<label class="choice"><span>'+esc(label)+'</span><select data-choice-select="'+esc(id)+'" aria-label="'+esc(label)+'">'+options.map(o=>'<option value="'+esc(o.value)+'" '+(String(o.value)===String(selected)?'selected':'')+'>'+esc(o.label)+'</option>').join('')+'</select></label>'}
function renderEnchants(){
 const q=$('enchant-search').value.trim().toLowerCase(),all=catalog.enchants.filter(e=>applicable(e,item())&&(!$('selected-only').checked||state.enchants[e.id])),render=list=>list.map(e=>{
  const lv=state.enchants[e.id]||0,plans=lv?buildPlan(catalog,item(),{...state,buyBase:false,enchants:{[e.id]:lv},upgrades:{},gems:{}})[0]:null,quote=plans?resolvePlan([plans],snapshots,state).groups[0]:null,price=plans?.options?.every(o=>!o.length)?(plans.xp?plans.xp+' XP levels':'No material cost'):quote?.complete?coin(quote.cost):quote?.lines.some(x=>x.status==='pending')?'Loading price…':quote?'Price unavailable':'';
  return '<article class="enchant-row '+(lv?'selected':'')+'"><div class="enchant-main"><div class="enchant-name">'+esc(e.name)+'</div><p class="enchant-effect">'+esc(e.description)+'</p><details class="enchant-details"><summary>Requirements &amp; price</summary><a href="'+esc(e.wiki)+'" target="_blank" rel="noreferrer">Open enchantment guide ↗</a>'+(plans?'<p>'+esc(plans.note)+'</p><p id="enchant-price-'+esc(e.id)+'">Selected level · '+esc(price)+'</p>':'')+'</details></div><select class="level-select" data-enchant-level="'+esc(e.id)+'" aria-label="'+esc(e.name)+' level"><option value="0" '+(!lv?'selected':'')+'>Off</option>'+e.levels.map(x=>'<option value="'+x.level+'" '+(lv===x.level?'selected':'')+'>'+roman(x.level)+'</option>').join('')+'</select></article>';

 }).join('')||'<p class="empty-list">No matching enchants.</p>';
 $('enchants-list').innerHTML=render(all.filter(e=>!e.ultimate&&e.name.toLowerCase().includes(q)));
 $('ultimate-heading').hidden=!all.some(e=>e.ultimate&&e.name.toLowerCase().includes(q));
 $('ultimate-list').innerHTML=render(all.filter(e=>e.ultimate&&e.name.toLowerCase().includes(q)));
 $('enchant-count').textContent=Object.keys(state.enchants).length?Object.keys(state.enchants).length:'';
}
function renderUpgrades(){
 const i=item(),u=state.upgrades,check=(k,t)=>'<label class="check-row"><input type="checkbox" data-upgrade="'+k+'" '+(u[k]?'checked':'')+'><span>'+t+'</span></label>';
 let h='<section class="upgrade-group"><h2>Books &amp; item upgrades</h2>'+check('recomb','Recombobulator')+(weapon(i)||armor(i)?check('hpb','10 Hot Potato Books')+check('fuming','5 Fuming Potato Books'):'')+(weapon(i)?check('war','Art of War'):'')+'</section>';
 const rs=availableReforges(catalog,i);if(rs.length)h+='<section class="upgrade-group"><h2>Reforge</h2>'+choose('reforge','Reforge',[{value:'',label:'None'},...rs.map(r=>({value:r.tag,label:r.name+' · '+r.stone}))],u.reforge||'',true)+'</section>';
 const max=i.dungeon_item||i.dungeon_item_conversion_cost?Math.min(10,(i.upgrade_costs?.length||0)+5):i.upgrade_costs?.length||0;
 if(max)h+='<section class="upgrade-group"><h2>Stars</h2>'+choose('stars','Star level',Array.from({length:max+1},(_,n)=>({value:n,label:n?n+' star'+(n===1?'':'s'):'Off'})),u.stars,false)+'<details class="help-details"><summary>Star costs</summary><p>Essence, conversion costs, and master stars are included.</p></details></section>';
 if(i.gemstone_slots?.length)h+='<section class="upgrade-group"><h2>Gemstones</h2>'+i.gemstone_slots.map((s,n)=>{const types=gemTypes(s.slot_type),parts=state.gems[n]?.split('_')||[];if(!types.length)return '<p class="helper">Slot '+(n+1)+' ('+esc(s.slot_type)+') needs in-game confirmation.</p>';return '<div class="gem-line"><h3>Slot '+(n+1)+' · '+esc(s.slot_type.toLowerCase())+'</h3>'+choose('gemtype-'+n,'Gem type',[{value:'',label:'Empty'},...types.map(t=>({value:t,label:t[0]+t.slice(1).toLowerCase(),icon:null}))],parts[1]||'',true)+choose('gemgrade-'+n,'Quality',['ROUGH','FLAWED','FINE','FLAWLESS','PERFECT'].map(g=>({value:g,label:g[0]+g.slice(1).toLowerCase()})),parts[0]||'PERFECT',false)+'</div>'}).join('')+'<details class="help-details"><summary>Gemstone slots</summary><p>Opening a locked slot adds its known unlock materials.</p></details></section>';
 $('panel-upgrades').innerHTML=h;
}
function renderHeader(){const i=item();$('header-name').textContent=i.name;$('header-icon').className=(icons[i.id]?.sprite?'texture-icon '+icons[i.id].className+' header-texture':'missing-icon');$('header-rarity').textContent=i.tier+' · '+i.category.replaceAll('_',' ').toLowerCase();document.title=i.name+' · Hex Online';}
function renderPreview(){
 const i=item();$('own-item').checked=!state.buyBase;
 const ench=Object.entries(state.enchants).map(([id,lv])=>({e:catalog.enchants.find(x=>x.id===id),lv})).filter(x=>x.e);
 const rows=ench.map(({e,lv})=>'<div class="build-entry"><span>'+esc(e.name)+' '+lv+'</span><button type="button" data-remove-enchant="'+esc(e.id)+'" aria-label="Remove '+esc(e.name)+'">×</button></div>');
 const u=state.upgrades,up=[];if(u.recomb)up.push(['Recombobulator',()=>{state.upgrades.recomb=false}]);if(u.hpb)up.push(['10 Hot Potato Books',()=>{state.upgrades.hpb=false}]);if(u.fuming)up.push(['5 Fuming Potato Books',()=>{state.upgrades.fuming=false}]);if(u.war)up.push(['Art of War',()=>{state.upgrades.war=false}]);if(u.stars)up.push([u.stars+' stars',()=>{state.upgrades.stars=0}]);if(u.reforge){const r=catalog.reforges.find(x=>x.tag===u.reforge);if(r)up.push([r.name,()=>{state.upgrades.reforge='';delete state.reforgeFee}])}for(const [n,tag]of Object.entries(state.gems))if(tag)up.push([name(tag),()=>delete state.gems[n]]);
 rows.push(...up.map(([t],n)=>'<div class="build-entry"><span>'+esc(t)+'</span><button type="button" data-remove-upgrade="'+n+'" aria-label="Remove '+esc(t)+'">×</button></div>'));
 $('selected-build').innerHTML=rows.join('')||'<p class="empty-build">Choose an enchant or upgrade.</p>';$('enchant-count').textContent=ench.length?ench.length+' enchants':'';
}
function planned(){return buildPlan(catalog,item(),state)}
function estimate(){return resolvePlan(planned(),snapshots,state)}
function costOf(lines){return lines.reduce((sum,m)=>sum+(m.cost??0),0)}
function renderMaterialRows(result){
 return result.materials.map(m=>'<div class="material-row"><div class="material-description">'+(icons[m.tag]?.sprite?iconMarkup(m.tag,'material-icon'):'')+'<span>'+esc(name(m.tag))+'</span><small>'+m.quantity+' × '+esc(m.method||'Waiting for quote')+(m.status==='stale'?' · stale':'')+(m.saving!=null?' · Order saves '+m.saving.toFixed(1)+'%':'')+(m.time?' · '+new Date(m.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'')+'</small></div><strong title="'+(m.cost!=null?esc(coin(m.cost)):'')+'">'+(m.cost!=null?compact(m.cost):m.status==='pending'?'Loading…':'Unavailable')+'</strong></div>');
}
function renderEnchantPrices(){for(const e of catalog.enchants){const el=$('enchant-price-'+e.id),lv=state.enchants[e.id];if(!el||!lv)continue;const p=buildPlan(catalog,item(),{...state,buyBase:false,enchants:{[e.id]:lv},upgrades:{},gems:{}})[0],r=resolvePlan([p],snapshots,state).groups[0];el.textContent='Selected level · '+(p.options?.every(o=>!o.length)?(p.xp?p.xp+' XP levels':'No material cost'):r?.complete?coin(r.cost):r?.lines.some(x=>x.status==='pending')?'Loading price…':'Price unavailable')}}
function renderPrices(){
 renderEnchantPrices();const r=estimate(),itemLine=r.materials.filter(m=>m.tag===state.item),upgrades=r.materials.filter(m=>m.tag!==state.item),priced=costOf(r.materials)+r.fees;
 const pendingRows=r.materials.some(m=>m.status==='pending'),missingCount=r.materials.filter(m=>m.status==='missing').length+r.groups.filter(g=>!g.complete&&!g.alternativesPending&&!g.lines.some(l=>l.status==='pending')).length;
 const total=r.pending&&!missingCount?'Loading…':missingCount&&!priced?'—':compact(priced);$('total-label').textContent=r.complete?'Estimated total':pendingRows&&!missingCount?'Loading estimate':missingCount?'Subtotal · '+missingCount+' price'+(missingCount===1?'':'s')+' missing':r.pending?'Loading estimate':'Estimated total';
 $('price-total').textContent=total;$('price-total').title=coin(priced);$('price-total').setAttribute('aria-label','Exact amount '+coin(priced));$('price-status').textContent=r.pending?'Loading selected prices…':r.complete?(r.stale?'Some quotes are stale. Refresh before buying.':''):r.missing?'Unavailable prices are excluded from this subtotal.':'';
 $('mobile-label').textContent=$('total-label').textContent;$('mobile-total').textContent=total;$('mobile-total').title=coin(priced);$('mobile-total').setAttribute('aria-label','Exact amount '+coin(priced));
 $('base-cost').title=itemLine[0]?.cost!=null?coin(itemLine[0].cost):'';$('base-cost').textContent=itemLine.length&&itemLine[0].cost!=null?compact(itemLine[0].cost):state.buyBase?(itemLine[0]?.status==='pending'?'Loading…':'Unavailable'):'Owned';$('item-cost').textContent=$('base-cost').textContent;$('item-cost').title=$('base-cost').title;
 const upgradeNum=costOf(upgrades)+r.fees;$('upgrade-cost').textContent=upgrades.some(m=>m.status==='pending')?'Loading…':upgrades.some(m=>m.status==='missing')?'Unavailable':compact(upgradeNum);
 let rows=renderMaterialRows(r);if(r.fees)rows+='<div class="material-row"><span>Known application &amp; unlock fees</span><strong title="'+esc(coin(r.fees))+'">'+compact(r.fees)+'</strong></div>';for(const g of r.groups.filter(g=>!g.options.length))rows+='<div class="material-row"><span>'+esc(g.name)+'<small>'+esc(g.note||'No tracked recipe')+'</small></span><strong>Untracked</strong></div>';$('shopping-list').innerHTML=rows||'<p class="helper">No materials selected.</p>';$('dialog-materials').innerHTML=rows||'<p class="helper">No materials selected.</p>';$('dialog-total').textContent=total;$('dialog-total').title=coin(priced);$('dialog-total-label').textContent=$('total-label').textContent;
 if($('settings').open)renderManual();
}
async function fetchPrices(){
 if(fetching)return;fetching=true;
 try{while(true){const tags=[...new Set(planned().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))].filter(t=>!snapshots[t]&&!state.overrides[t]);if(!tags.length)break;
 const batch=tags.slice(0,8),res=await fetch('/api/prices',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tags:batch})});if(!res.ok)throw Error('Price service unavailable');const data=await res.json();for(const t of batch)snapshots[t]=data[t]||{error:'No quote returned'};renderPrices();}
 }catch(e){for(const g of planned())for(const o of g.options)for(const l of o)if(!snapshots[l.tag])snapshots[l.tag]={error:e.message};renderPrices();$('price-status').textContent=e.message}
 finally{fetching=false}
}
function renderManual(){const tags=[...new Set(planned().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))];$('manual-prices').innerHTML=tags.map(t=>'<label class="manual-row">'+esc(name(t))+'<input type="number" min="0" step="1" data-manual="'+esc(t)+'" value="'+(state.overrides[t]||'')+'" placeholder="Live price"></label>').join('')||'<p class="helper">Select an upgrade to edit its price.</p>'}
function openSettings(){$('buy-mode-choice').innerHTML=choose('mode','Buying preference',[{value:'smart',label:'Instant buy unless order saves enough'},{value:'instant',label:'Always instant buy'},{value:'order',label:'Always buy order'}],state.mode,false);$('threshold').value=state.threshold;$('threshold-value').textContent=state.threshold+'%';$('reforge-fee').value=state.reforgeFee??'';renderManual();$('settings').showModal()}
function searchHome(){
 const input=$('home-search'),q=input.value.trim().toLowerCase(),box=$('home-results');if(!q){box.hidden=true;input.setAttribute('aria-expanded','false');return}
 const hits=catalog.items.filter(x=>x.name.toLowerCase().includes(q)||x.id.toLowerCase().includes(q)).sort((a,b)=>Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q))).slice(0,12);
 box.innerHTML=hits.length?hits.map(i=>'<button type="button" role="option" aria-selected="false" data-item="'+esc(i.id)+'">'+iconMarkup(i.id,'result-icon')+'<span class="result-name"><strong>'+esc(i.name)+'</strong><small>'+esc(i.tier+' · '+i.category.replaceAll('_',' ').toLowerCase())+'</small></span><span class="result-arrow" aria-hidden="true">↗</span></button>').join(''):'<p class="empty-list">No items found. Try a different name.</p>';box.hidden=false;input.setAttribute('aria-expanded','true');

}
function setTab(tab){currentTab=tab;for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));$('panel-'+b.dataset.tab).hidden=!on}}
function renderFeatured(category){
 const defaults=['HYPERION','TERMINATOR','DIVAN_DRILL','ASPECT_OF_THE_END'];
 const choices=category==='popular'?defaults.map(id=>catalog.items.find(i=>i.id===id)).filter(Boolean):catalog.items.filter(i=>category==='armor'?armor(i):category==='tools'?['PICKAXE','DRILL','FARMING_TOOL','HOE','AXE','FISHING_ROD'].includes(i.category):i.category===category).sort((a,b)=>Number(!!icons[b.id]?.sprite)-Number(!!icons[a.id]?.sprite)).slice(0,4);
 $('featured-items').innerHTML=choices.map(i=>'<a class="featured-card" href="'+esc(itemURL(i.id))+'">'+iconMarkup(i.id,'featured-icon')+'<span class="card-arrow" aria-hidden="true">↗</span><h3>'+esc(i.name)+'</h3><p>'+esc(i.tier+' · '+i.category.replaceAll('_',' '))+'</p></a>').join('');
}
function init(){
 $('theme').addEventListener('click',()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;storage.set('hex-theme',t)});
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();($('home-search')||$('enchant-search'))?.focus()}});
 document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));

 const home=document.body.classList.contains('home-page');if(home){renderFeatured('popular');$('search-status').textContent=catalog.items.length.toLocaleString()+' items · Enchants, reforges, stars & gemstones';document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderFeatured(b.dataset.category)}));try{if(location.hash.startsWith('#b=')){const shared=JSON.parse(atob(location.hash.slice(3)));if(catalog.items.some(i=>i.id===shared.item)){location.replace(itemURL(shared.item)+location.hash);return}}}catch{}$('home-search').addEventListener('input',searchHome);$('home-search-form').addEventListener('submit',e=>{e.preventDefault();document.querySelector('#home-results [data-item]')?.click()});$('home-results').addEventListener('click',e=>{const b=e.target.closest('[data-item]');if(b)location.href=itemURL(b.dataset.item)});$('home-search').addEventListener('keydown',e=>{const b=[...$('home-results').querySelectorAll('[data-item]')];if(e.key==='ArrowDown'&&b.length){e.preventDefault();b[0].focus()}else if(e.key==='Escape')($('home-results').hidden=true,$('home-search').setAttribute('aria-expanded','false'))});$('home-results').addEventListener('keydown',e=>{const b=e.target.closest('[data-item]');if(e.key==='ArrowDown'){e.preventDefault();(b?.nextElementSibling||$('home-results').querySelector('[data-item]'))?.focus()}if(e.key==='ArrowUp'){e.preventDefault();(b?.previousElementSibling||$('home-search')).focus()}if(e.key==='Enter'){e.preventDefault();b?.click()}if(e.key==='Escape'){($('home-results').hidden=true,$('home-search').setAttribute('aria-expanded','false'));$('home-search').focus()}});return}
 $('selected-only').addEventListener('change',renderEnchants);$('clear-build').addEventListener('click',()=>{state={...defaultState(),item:state.item,buyBase:state.buyBase,mode:state.mode,threshold:state.threshold,overrides:state.overrides};renderEnchants();renderUpgrades();update();toast('Upgrades cleared')});$('change-item').href='/';$('enchant-search').addEventListener('input',renderEnchants);for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>setTab(b.dataset.tab));
 document.querySelector('.tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const t=[...document.querySelectorAll('[data-tab]')],n=t.indexOf(document.activeElement),next=(n+(e.key==='ArrowRight'?1:1))%2;t[next].focus();t[next].click()});

 document.addEventListener('click',e=>{
  const open=e.target.closest('[data-open-choice]');if(open){const id=open.dataset.openChoice,p=document.querySelector('[data-choice-pop="'+CSS.escape(id)+'"]'),shown=!p.hidden;document.querySelectorAll('.choice-popover,.level-popover').forEach(x=>x.hidden=true);document.querySelectorAll('[aria-expanded=true]').forEach(x=>x.setAttribute('aria-expanded','false'));p.hidden=shown;open.setAttribute('aria-expanded',String(!shown));if(!shown)p.querySelector('input')?.focus();return}
  const level=e.target.closest('[data-level-open]');if(level){const id=level.dataset.levelOpen,p=document.querySelector('[data-level-pop="'+CSS.escape(id)+'"]'),shown=!p.hidden;document.querySelectorAll('.choice-popover,.level-popover').forEach(x=>x.hidden=true);document.querySelectorAll('[aria-expanded=true]').forEach(x=>x.setAttribute('aria-expanded','false'));p.hidden=shown;level.setAttribute('aria-expanded',String(!shown));if(!shown)p.querySelector('button')?.focus();return}
  const lv=e.target.closest('[data-level-set]');if(lv){const id=lv.dataset.levelSet,old={...state.enchants},before=Object.keys(old);state.enchants=selectEnchant(state.enchants,id,Number(lv.dataset.value),catalog);const removed=before.filter(k=>k!==id&&!state.enchants[k]);undoState=removed.length?old:null;document.querySelectorAll('.level-popover').forEach(x=>x.hidden=true);renderEnchants();document.querySelector('[data-level-open="'+CSS.escape(id)+'"]')?.focus();update();if(removed.length)toast(catalog.enchants.find(x=>x.id===removed[0])?.name+' replaced',true);return}
  const cv=e.target.closest('[data-choice-value]');if(cv){applyChoice(cv.dataset.choiceValue,cv.dataset.value);return}
  const undo=e.target.closest('[data-undo]');if(undo&&undoState){state.enchants=undoState;undoState=null;renderEnchants();update();$('toast').hidden=true;return}
  const re=e.target.closest('[data-remove-enchant]');if(re){delete state.enchants[re.dataset.removeEnchant];renderEnchants();update();return}
  const rem=e.target.closest('[data-remove-upgrade]');if(rem){const list=[...$('selected-build').querySelectorAll('[data-remove-upgrade]')],idx=list.indexOf(rem),up=[];const u=state.upgrades;if(u.recomb)up.push(()=>u.recomb=false);if(u.hpb)up.push(()=>u.hpb=false);if(u.fuming)up.push(()=>u.fuming=false);if(u.war)up.push(()=>u.war=false);if(u.stars)up.push(()=>u.stars=0);if(u.reforge)up.push(()=>{u.reforge='';delete state.reforgeFee});for(const n in state.gems)if(state.gems[n])up.push(()=>delete state.gems[n]);up[idx]?.();renderUpgrades();update();return}
  if(!e.target.closest('.choice,.level-wrap')){document.querySelectorAll('.choice-popover,.level-popover').forEach(x=>x.hidden=true);document.querySelectorAll('[aria-expanded=true]').forEach(x=>x.setAttribute('aria-expanded','false'))}
 });
 $('panel-enchants').addEventListener('keydown',e=>{const pop=e.target.closest('.level-popover');if(e.key==='Escape'&&pop){pop.hidden=true;pop.parentElement.querySelector('[data-level-open]')?.focus()}if(['ArrowLeft','ArrowRight'].includes(e.key)&&pop){const bs=[...pop.querySelectorAll('button')],n=bs.indexOf(document.activeElement);bs[(n+(e.key==='ArrowRight'?1:bs.length-1))%bs.length]?.focus()}});
 document.addEventListener('input',e=>{const id=e.target.dataset.choiceFilter;if(id){const q=e.target.value.toLowerCase();document.querySelectorAll('[data-choice-value="'+CSS.escape(id)+'"]').forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q))}});
 document.addEventListener('change',e=>{const id=e.target.dataset.choiceSelect;if(id){applyChoice(id,e.target.value);document.querySelector('[data-choice-select="'+CSS.escape(id)+'"]')?.focus();return}const enchant=e.target.dataset.enchantLevel;if(enchant){const old={...state.enchants};state.enchants=selectEnchant(state.enchants,enchant,Number(e.target.value),catalog);const removed=Object.keys(old).filter(k=>k!==enchant&&!state.enchants[k]);undoState=removed.length?old:null;renderEnchants();document.querySelector('[data-enchant-level="'+CSS.escape(enchant)+'"]')?.focus();update();if(removed.length)toast(catalog.enchants.find(x=>x.id===removed[0])?.name+' replaced',true)}});
 $('panel-upgrades').addEventListener('change',e=>{if(e.target.dataset.upgrade){state.upgrades[e.target.dataset.upgrade]=e.target.checked;update()}});
 document.addEventListener('click',e=>{const help=e.target.closest('.help-details summary');if(help&&e.detail===0)return});
 $('own-item').addEventListener('change',e=>{state.buyBase=!e.target.checked;update()});
 $('settings-button').addEventListener('click',openSettings);$('about').addEventListener('click',()=>$('about-dialog').showModal());
 $('threshold').addEventListener('input',e=>{state.threshold=Number(e.target.value);$('threshold-value').textContent=state.threshold+'%';update()});
 $('reforge-fee').addEventListener('change',e=>{if(e.target.value==='')delete state.reforgeFee;else state.reforgeFee=Math.max(0,Number(e.target.value)||0);update()});
 $('manual-prices').addEventListener('change',e=>{const t=e.target.dataset.manual;if(!t)return;const n=Number(e.target.value);if(n>0)state.overrides[t]=n;else delete state.overrides[t];update()});
 $('refresh').addEventListener('click',()=>{snapshots={};renderPrices();fetchPrices()});$('materials-button').addEventListener('click',()=>$('materials-dialog').showModal());$('mobile-materials').addEventListener('click',()=>$('materials-dialog').showModal());
 $('share').addEventListener('click',async()=>{const u=new URL(location.href),shared={...state,overrides:{}};u.hash='b='+btoa(JSON.stringify(shared));try{await navigator.clipboard.writeText(u.href);toast('Build link copied')}catch{toast('Could not access clipboard')}});
 $('copy-list').addEventListener('click',async()=>{const r=estimate(),txt=[item().name,...r.materials.map(m=>m.quantity+' × '+name(m.tag)+' — '+(m.cost!=null?coin(m.cost):'price unavailable')),$('total-label').textContent+': '+coin(costOf(r.materials)+r.fees)].join('\n');try{await navigator.clipboard.writeText(txt);toast('Materials copied')}catch{toast('Could not access clipboard')}});
 document.addEventListener('keydown',e=>{const pop=e.target.closest('.choice-popover,.level-popover');if(e.key==='Escape'&&pop){const trigger=pop.parentElement.querySelector('[aria-haspopup],[data-level-open]');pop.hidden=true;trigger?.setAttribute('aria-expanded','false');trigger?.focus()}if(['ArrowDown','ArrowUp'].includes(e.key)&&pop){const buttons=[...pop.querySelectorAll('button:not([hidden])')],at=buttons.indexOf(document.activeElement),step=e.key==='ArrowDown'?1:-1;if(buttons.length){buttons[(at+step+buttons.length)%buttons.length]?.focus();e.preventDefault()}}});
}
function applyChoice(id,value){
 if(id==='mode')state.mode=value;else if(id==='reforge'){state.upgrades.reforge=value;delete state.reforgeFee}
 else if(id==='stars')state.upgrades.stars=Number(value)
 else {const m=/^(gemtype|gemgrade)-(\d+)$/.exec(id);if(m){const n=m[2],slot=item().gemstone_slots[n],parts=state.gems[n]?.split('_')||[],type=m[1]==='gemtype'?value:parts[1]||'',grade=m[1]==='gemgrade'?value:parts[0]||'PERFECT';if(type)state.gems[n]=grade+'_'+type+'_GEM';else delete state.gems[n]}}
 document.querySelectorAll('.choice-popover').forEach(x=>x.hidden=true);document.querySelectorAll('[aria-expanded=true]').forEach(x=>x.setAttribute('aria-expanded','false'));renderUpgrades();document.querySelector('[data-open-choice="'+CSS.escape(id)+'"]')?.focus();update();
}
async function boot(){
 theme();try{
 const responses=await Promise.all([fetch('/catalog.json'),fetch('/texture-atlas.json')]);if(!responses[0].ok)throw Error('Catalog unavailable');catalog=await responses[0].json();if(responses[1].ok)icons=(await responses[1].json()).items||{};
 init();if(document.body.classList.contains('home-page'))return;
 const requestedItem=new URLSearchParams(location.search).get('item');let saved=loadBuild(requestedItem);let shared=null;try{if(location.hash.startsWith('#b=')&&location.hash.length<20000)shared=JSON.parse(atob(location.hash.slice(3)))}catch{toast('This shared build could not be opened')}
 const itemId=new URLSearchParams(location.search).get('item');if(itemId&&!catalog.items.some(i=>i.id===itemId)){location.replace('/');return}
 state=normalize(shared||saved,itemId);updateURL();renderEnchants();renderUpgrades();update();
 window.addEventListener('popstate',()=>{const id=new URLSearchParams(location.search).get('item');if(id&&catalog.items.some(i=>i.id===id)){state=normalize(loadBuild(id),id);renderEnchants();renderUpgrades();update()}});
 window.addEventListener('hashchange',()=>{try{if(location.hash.startsWith('#b=')){state=normalize(JSON.parse(atob(location.hash.slice(3))),new URLSearchParams(location.search).get('item'));renderEnchants();renderUpgrades();update()}}catch{}});
 }catch(e){console.error(e);if(document.body.classList.contains('hex-page'))$('header-name').textContent='Could not load item data';else $('search-status').textContent='Could not load the item catalog. Please refresh.'}
}
function render(){
 renderHeader();renderEnchants();renderUpgrades();renderPreview();renderPrices()
}
boot();
