import {dropdown,installDropdowns} from './dropdown.js';
import {galleryItems} from './gallery.js';
import {scanImage} from './import-image.js';
import {roman,weapon,armor,applicable,sortEnchants,selectEnchant,gemTypes,availableReforges,availableUniqueUpgrades,buildPlan,resolvePlan,defaultState} from './core.js';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coin=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n)+' coins';
const compact=n=>{if(!Number.isFinite(n))return '—';const a=Math.abs(n);return (a>=1e9?(n/1e9).toFixed(2)+'B':a>=1e6?(n/1e6).toFixed(2)+'M':a>=1e3?(n/1e3).toFixed(1)+'K':Math.round(n).toLocaleString('en-US'))+' coins';};
let catalog,icons={},state=defaultState(),snapshots={},currentTab=null,fetching=false,quoteTimer,toastTimer,undoState=null,importCandidate=null,previewURL=null,importBusy=false,galleryCategory='popular',galleryPrevious=[];
const storage={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
function theme(){document.documentElement.dataset.theme=storage.get('hex-theme')||'light'}
function item(){return catalog.items.find(i=>i.id===state.item)}
function itemURL(id){return '/hex/?item='+encodeURIComponent(id)}
function iconMarkup(id,cls){const entry=icons[id];return '<span class="'+esc(cls||'item-icon')+' '+(entry?.sprite?'texture-icon '+esc(entry.className):'missing-icon')+'" aria-hidden="true"></span>'}
function name(tag){if(catalog.names[tag])return catalog.names[tag];if(tag.startsWith('ENCHANTMENT_')){const m=/^ENCHANTMENT_(.*)_(\d+)$/.exec(tag),e=catalog.enchants.find(e=>e.id===m?.[1]?.toLowerCase());if(e)return e.name+' '+String(Number(m[2]))+' book'}return tag.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase())}
function toast(message,undo){const t=$('toast');t.innerHTML='<span>'+esc(message)+'</span>'+(undo?'<button data-undo class="undo-button">Undo</button>':'');t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,5000)}
function save(){storage.set('hex-build-v1',JSON.stringify(state));storage.set('hex-build-v1-'+state.item,JSON.stringify(state))}
function loadBuild(id){let s;try{s=JSON.parse(storage.get('hex-build-v1-'+id)||storage.get('hex-build-v1'))}catch{}if(s&&id&&s.item!==id)s={...defaultState(),threshold:s.threshold,mode:s.mode};return s}
function normalize(s,itemId){
 const d=defaultState(),found=catalog.items.find(i=>i.id===itemId)||catalog.items.find(i=>i.id===s?.item)||catalog.items.find(i=>i.id===d.item);d.item=found.id;
 if(!s||typeof s!=='object')s={};d.buyBase=true;d.threshold=Math.max(0,Math.min(50,Number(s.threshold)||(s.threshold===0?0:5)));d.mode=['smart','order','instant'].includes(s.mode)?s.mode:'smart';
 for(const [id,lv] of Object.entries(s.enchants||{})){const e=catalog.enchants.find(e=>e.id===id);if(e&&applicable(e,found)&&e.levels.some(x=>x.level===Number(lv)))d.enchants=selectEnchant(d.enchants,id,Number(lv),catalog)}
 const u=s.upgrades||{};d.upgrades.recomb=!!u.recomb;if(weapon(found)||armor(found)){d.upgrades.hpb=u.hpb===true?10:Math.max(0,Math.min(10,Math.floor(Number(u.hpb)||0)));d.upgrades.fuming=u.fuming===true?5:Math.max(0,Math.min(5,Math.floor(Number(u.fuming)||0)))}if(weapon(found))d.upgrades.war=!!u.war;
 for(const x of availableUniqueUpgrades(catalog,found)){if(x.choices){if(x.choices.some(c=>c.tag===u.unique?.[x.id]))d.upgrades.unique[x.id]=u.unique[x.id]}else{const n=Math.max(0,Math.min(x.max||1,Math.floor(Number(u.unique?.[x.id])||0)));if(n)d.upgrades.unique[x.id]=n}}
 const max=found.dungeon_item||found.dungeon_item_conversion_cost?Math.min(10,(found.upgrade_costs?.length||0)+5):found.upgrade_costs?.length||0;d.upgrades.stars=Math.max(0,Math.min(max,Math.floor(Number(u.stars)||0)));
 if(availableReforges(catalog,found).some(r=>r.tag===u.reforge))d.upgrades.reforge=u.reforge;
 for(const [ix,tag]of Object.entries(s.gems||{})){const slot=found.gemstone_slots?.[ix],m=/^(ROUGH|FLAWED|FINE|FLAWLESS|PERFECT)_([A-Z]+)_GEM$/.exec(tag);if(slot&&m&&gemTypes(slot.slot_type).includes(m[2]))d.gems[ix]=tag}
 if(s.reforgeFee!=null&&Number(s.reforgeFee)>=0)d.reforgeFee=Number(s.reforgeFee);for(const [tag,n]of Object.entries(s.overrides||{}))if((catalog.names[tag]||catalog.bazaar.includes(tag))&&Number(n)>0)d.overrides[tag]=Number(n);return d;
}
function updateURL(){const u=new URL(location.href);u.searchParams.set('item',state.item);history.replaceState({item:state.item},'',u)}
function update(){save();renderHeader();renderPreview();renderPrices();clearTimeout(quoteTimer);quoteTimer=setTimeout(fetchPrices,180)}
function choose(id,label,options,selected){return '<div class="choice"><span>'+esc(label)+'</span>'+dropdown(id,label,options,selected)+'</div>'}
function wikiLink(label,url){return '<a class="wiki-link" href="'+esc(url||'https://hypixelskyblock.minecraft.wiki/w/Special:Search?search='+encodeURIComponent(label))+'" target="_blank" rel="noreferrer" aria-label="Wiki: '+esc(label)+'" title="Wiki: '+esc(label)+'">↗</a>'}
function renderEnchants(){
 const q=$('enchant-search').value.trim().toLowerCase();
 const all=sortEnchants(catalog.enchants.filter(e=>applicable(e,item())&&(!$('selected-only').checked||state.enchants[e.id])&&e.name.toLowerCase().includes(q)),item());
 const rows=list=>list.map(e=>{const lv=state.enchants[e.id]||0;return '<article class="enchant-row '+(lv?'selected':'')+'">'+iconMarkup(e.ultimate?'UI_ULTIMATE':'UI_ENCHANTS')+'<span class="enchant-name" title="'+esc(e.description)+'">'+esc(e.name)+'</span>'+dropdown(e.id,e.name+' level',[{value:0,label:'None'},...e.levels.map(x=>({value:x.level,label:String(x.level)}))],lv,'enchant')+wikiLink(e.name,e.wiki)+'</article>'}).join('')||'<p class="empty-list">No matches</p>';
 $('enchants-list').innerHTML=rows(all.filter(e=>!e.ultimate));$('ultimate-list').innerHTML=rows(all.filter(e=>e.ultimate));
}
function renderUpgrades(){
 const i=item(),u=state.upgrades;
 const check=(k,tag,label)=>'<div class="upgrade-row">'+iconMarkup(tag)+'<label for="upgrade-'+k+'">'+esc(label)+'</label><input id="upgrade-'+k+'" type="checkbox" data-upgrade="'+k+'" '+(u[k]?'checked':'')+' aria-label="'+esc(label)+'">'+wikiLink(name(tag))+'</div>';
 const bookCount=(key,tag,label,max)=>'<div class="upgrade-row">'+iconMarkup(tag)+choose(key,label,Array.from({length:max+1},(_,n)=>({value:n,label:n?String(n):'None'})),u[key]===true?max:u[key]||0)+wikiLink(name(tag))+'</div>';
 const specialRows=menu=>availableUniqueUpgrades(catalog,i).filter(x=>(x.menu||'modifiers')===menu).map(x=>{const value=u.unique?.[x.id]||'';if(x.choices){const choice=x.choices.find(c=>c.tag===value);return '<div class="upgrade-row">'+iconMarkup(choice?.icon||x.icon||x.choices[0].icon)+choose('unique-'+x.id,x.name,[{value:'',label:'None'},...x.choices.map(c=>({value:c.tag,label:c.name}))],value)+wikiLink(x.name,x.wiki)+'</div>'}if((x.max||1)>1)return '<div class="upgrade-row">'+iconMarkup(x.icon||x.materials[0].tag)+choose('unique-'+x.id,x.name,Array.from({length:x.max+1},(_,v)=>({value:v,label:v?String(v):'None'})),value)+wikiLink(x.name,x.wiki)+'</div>';return '<div class="upgrade-row">'+iconMarkup(x.icon||x.materials[0].tag)+'<label for="unique-'+esc(x.id)+'">'+esc(x.name)+'</label><input id="unique-'+esc(x.id)+'" type="checkbox" data-unique-upgrade="'+esc(x.id)+'" '+(value?'checked':'')+' aria-label="'+esc(x.name)+'">'+wikiLink(x.name,x.wiki)+'</div>'}).join('');
 $('panel-books').innerHTML=(weapon(i)||armor(i)?bookCount('hpb','HOT_POTATO_BOOK','Hot Potato Books',10)+bookCount('fuming','FUMING_POTATO_BOOK','Fuming Potato Books',5):'')+(weapon(i)?check('war','THE_ART_OF_WAR','Art of War'):'')+specialRows('books');
 if(!$('panel-books').innerHTML)$('panel-books').innerHTML='<p class="empty-list">No compatible books</p>';
 let h=check('recomb','RECOMBOBULATOR_3000','Recombobulator');
 const max=i.dungeon_item||i.dungeon_item_conversion_cost?Math.min(10,(i.upgrade_costs?.length||0)+5):i.upgrade_costs?.length||0;
 if(max)h+='<div class="modifier-control">'+iconMarkup('FIFTH_MASTER_STAR')+choose('stars','Stars',Array.from({length:max+1},(_,n)=>({value:n,label:n?String(n):'None'})),u.stars)+wikiLink('Dungeon Stars')+'</div>';
 if(i.gemstone_slots?.length)h+=i.gemstone_slots.map((slot,n)=>{const types=gemTypes(slot.slot_type),parts=state.gems[n]?.split('_')||[];if(!types.length)return '';return '<div class="gem-line">'+iconMarkup(n===1?'PERFECT_JASPER_GEM':'PERFECT_SAPPHIRE_GEM')+'<span class="slot-label">Slot '+(n+1)+'</span>'+choose('gemtype-'+n,'Gemstone '+(n+1),[{value:'',label:'None'},...types.map(t=>({value:t,label:t[0]+t.slice(1).toLowerCase()}))],parts[1]||'')+choose('gemgrade-'+n,'Quality '+(n+1),['ROUGH','FLAWED','FINE','FLAWLESS','PERFECT'].map(g=>({value:g,label:g[0]+g.slice(1).toLowerCase()})),parts[0]||'PERFECT')+wikiLink(parts[1]?name(state.gems[n]):'Gemstone')+'</div>'}).join('');
 h+=specialRows('modifiers');
 $('panel-modifiers').innerHTML=h;
 const rs=availableReforges(catalog,i);
 $('panel-reforges').innerHTML=rs.length?'<div class="reforge-row"><label for="reforge-none">None</label><input id="reforge-none" type="checkbox" name="reforge" value="" '+(!u.reforge?'checked':'')+'><span class="wiki-spacer" aria-hidden="true"></span></div>'+rs.map(r=>'<div class="reforge-row '+(u.reforge===r.tag?'selected':'')+'">'+iconMarkup(r.tag)+'<label for="reforge-'+esc(r.tag)+'" title="'+esc(r.stone)+'">'+esc(r.name)+'</label><input id="reforge-'+esc(r.tag)+'" type="checkbox" name="reforge" value="'+esc(r.tag)+'" '+(u.reforge===r.tag?'checked':'')+'>'+wikiLink(r.stone)+'</div>').join(''):'<p class="empty-list">No compatible reforges</p>';
 for(const b of document.querySelectorAll('[data-menu-icon]'))b.querySelector('.menu-art').innerHTML=iconMarkup(b.dataset.menuIcon);
}
function renderHeader(){const i=item();$('header-name').textContent=i.name;$('header-icon').className=(icons[i.id]?.sprite?'texture-icon '+icons[i.id].className+' header-texture':'missing-icon');$('header-rarity').textContent=i.tier+' · '+i.category.replaceAll('_',' ').toLowerCase();$('item-wiki').href='https://hypixelskyblock.minecraft.wiki/w/Special:Search?search='+encodeURIComponent(i.name);document.title=i.name+' · The Hex';}
function renderPreview(){
 const i=item();
 const ench=Object.entries(state.enchants).map(([id,lv])=>({e:catalog.enchants.find(x=>x.id===id),lv})).filter(x=>x.e);
 const rows=ench.map(({e,lv})=>'<div class="build-entry"><span>'+esc(e.name)+' '+lv+'</span><button type="button" data-remove-enchant="'+esc(e.id)+'" aria-label="Remove '+esc(e.name)+'">×</button></div>');
 const u=state.upgrades,up=[];if(u.recomb)up.push(['Recombobulator']);if(u.hpb)up.push([(u.hpb===true?10:u.hpb)+' Hot Potato Books']);if(u.fuming)up.push([(u.fuming===true?5:u.fuming)+' Fuming Potato Books']);if(u.war)up.push(['Art of War']);if(u.stars)up.push([u.stars+' stars']);for(const x of availableUniqueUpgrades(catalog,i)){const n=u.unique?.[x.id];if(n){const choice=x.choices?.find(c=>c.tag===n);up.push([choice?.name||((x.max||1)>1?n+' ':'')+x.name])}}if(u.reforge){const r=catalog.reforges.find(x=>x.tag===u.reforge);if(r)up.push([r.name])}for(const [n,tag]of Object.entries(state.gems))if(tag)up.push([name(tag)]);
 rows.push(...up.map(([t],n)=>'<div class="build-entry"><span>'+esc(t)+'</span><button type="button" data-remove-upgrade="'+n+'" aria-label="Remove '+esc(t)+'">×</button></div>'));
 $('selected-build').innerHTML=rows.join('')||'';$('enchant-count').textContent=rows.length?rows.length+' selected':'';
}
function planned(){return buildPlan(catalog,item(),state)}
function pricingPlans(){return [...planned(),...importPlans()]}
function estimate(){return resolvePlan(planned(),snapshots,state)}
function costOf(lines){return lines.reduce((sum,m)=>sum+(m.cost??0),0)}
function materialWiki(tag){const m=/^ENCHANTMENT_(.*)_\d+$/.exec(tag),e=m&&catalog.enchants.find(e=>e.id===m[1].toLowerCase());return e?wikiLink(e.name,e.wiki):wikiLink(tag.startsWith('ESSENCE_')?'Essence':name(tag))}
function renderMaterialRows(result){
 return result.materials.map(m=>'<div class="material-row"><div class="material-description">'+(icons[m.tag]?.sprite?iconMarkup(m.tag,'material-icon'):'')+'<span>'+esc(name(m.tag))+' '+materialWiki(m.tag)+'</span><small title="'+esc(m.orderReason||'')+'">'+m.quantity+' × '+esc(m.method||'Waiting for quote')+(m.status==='stale'?' · stale':'')+'</small></div><strong title="'+(m.cost!=null?esc(coin(m.cost)):'')+'">'+(m.cost!=null?compact(m.cost):m.status==='pending'?'Loading…':'Unavailable')+'</strong></div>').join('');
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
 if($('settings').open)renderManual();renderImportReview();
}
async function fetchPrices(){
 if(fetching)return;fetching=true;
 try{while(true){const tags=[...new Set(pricingPlans().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))].filter(t=>!snapshots[t]&&!state.overrides[t]);if(!tags.length)break;
 const batch=tags.slice(0,8),res=await fetch('/api/prices',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tags:batch})});if(!res.ok)throw Error('Price service unavailable');const data=await res.json();for(const t of batch)snapshots[t]=data[t]||{error:'No quote returned'};renderPrices();}
 }catch(e){for(const g of pricingPlans())for(const o of g.options)for(const l of o)if(!snapshots[l.tag])snapshots[l.tag]={error:e.message};renderPrices();$('price-status').textContent=e.message}
 finally{fetching=false}
}
function renderManual(){const tags=[...new Set(pricingPlans().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))];$('manual-prices').innerHTML=tags.map(t=>'<label class="manual-row">'+esc(name(t))+'<input type="number" min="0" step="1" data-manual="'+esc(t)+'" value="'+(state.overrides[t]||'')+'" placeholder="Live price"></label>').join('')||'<p class="helper">Select an upgrade to edit its price.</p>'}
function openSettings(){$('buy-mode-choice').innerHTML=choose('mode','Buying preference',[{value:'smart',label:'Instant buy unless order saves enough'},{value:'instant',label:'Always instant buy'},{value:'order',label:'Buy orders where liquid'}],state.mode,false);$('threshold').value=state.threshold;$('threshold-value').textContent=state.threshold+'%';$('reforge-fee').value=state.reforgeFee??'';renderManual();$('settings').showModal()}
function searchHome(){
 const input=$('home-search'),q=input.value.trim().toLowerCase(),box=$('home-results');if(!q){box.hidden=true;input.setAttribute('aria-expanded','false');return}
 const hits=catalog.items.filter(x=>x.name.toLowerCase().includes(q)||x.id.toLowerCase().includes(q)).sort((a,b)=>Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q))).slice(0,12);
 box.innerHTML=hits.length?hits.map(i=>'<button type="button" role="option" aria-selected="false" data-item="'+esc(i.id)+'">'+iconMarkup(i.id,'result-icon')+'<span class="result-name"><strong>'+esc(i.name)+'</strong></span><span class="result-arrow" aria-hidden="true">↗</span></button>').join(''):'<p class="empty-list">No items found. Try a different name.</p>';box.hidden=false;input.setAttribute('aria-expanded','true');

}
function setTab(tab){if(tab!==currentTab&&['enchants','ultimate'].includes(tab)){$('enchant-search').value='';renderEnchants()}currentTab=tab;const labels={enchants:'Enchants',ultimate:'Ultimate enchants',books:'Books',modifiers:'Modifiers',reforges:'Reforges'};
 $('menu-view').hidden=!tab;$('menu-title').textContent=labels[tab]||'';
 $('enchant-toolbar').hidden=!['enchants','ultimate'].includes(tab);
 for(const b of document.querySelectorAll('[data-tab]')){const on=b.dataset.tab===tab;b.classList.toggle('active',on);b.setAttribute('aria-expanded',String(on));$('panel-'+b.dataset.tab).hidden=!on}
}
function renderFeatured(category){
 galleryCategory=category;
 const choices=galleryItems(catalog.items.filter(i=>icons[i.id]?.sprite),category,galleryPrevious);galleryPrevious=choices.map(i=>i.id);
 const cards=choices.map(i=>'<a class="featured-card" href="'+esc(itemURL(i.id))+'">'+iconMarkup(i.id,'featured-icon')+'<span class="card-arrow" aria-hidden="true">↗</span><h3>'+esc(i.name)+'</h3></a>').join('');
 $('featured-items').innerHTML='<div class="gallery-run">'+cards+'</div><div class="gallery-run" aria-hidden="true">'+cards.replaceAll('<a ','<a tabindex="-1" ')+'</div>';
}
function importPlans(){return importCandidate?buildPlan(catalog,item(),importCandidate.state):[]}
function renderImportReview(){
 if(!importCandidate)return;
 const r=resolvePlan(importPlans(),snapshots,importCandidate.state);
 $('import-cost-label').textContent=r.complete?'Estimated replacement cost':r.pending?'Loading estimate':'Subtotal · missing prices';
 $('import-cost').textContent=r.pending?'Loading…':r.complete?compact(r.total):r.total?compact(r.total):'Unavailable';$('import-cost').title=coin(r.total);
}
async function importPhoto(file){
 if(!file||importBusy)return;importBusy=true;importCandidate=null;$('import-file').disabled=true;$('import-apply').disabled=true;$('import-review').hidden=true;$('import-status').classList.remove('error');
 try{
  const candidate=await scanImage(file,catalog,item(),message=>{$('import-status').textContent=message});
  importCandidate=candidate;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=URL.createObjectURL(file);$('import-preview').src=previewURL;$('import-preview').hidden=false;
  $('import-detected').innerHTML=candidate.detected.length?candidate.detected.map(t=>'<li>'+esc(t)+'</li>').join(''):'<li>No supported upgrades detected</li>';
  $('import-review').hidden=false;$('import-status').textContent='Review detected upgrades';$('import-apply').disabled=false;renderImportReview();fetchPrices();
 }catch(e){$('import-status').textContent=e.message||'Could not read this photo. Try a clearer full tooltip.';$('import-status').classList.add('error')}
 finally{importBusy=false;$('import-file').disabled=false;$('import-file').value=''}
}
function applyEnchant(id,value){const old={...state.enchants};state.enchants=selectEnchant(state.enchants,id,Number(value),catalog);const removed=Object.keys(old).filter(k=>k!==id&&!state.enchants[k]);undoState=removed.length?old:null;renderEnchants();update();if(removed.length)toast(catalog.enchants.find(x=>x.id===removed[0])?.name+' replaced',true)}
function init(){
 installDropdowns((kind,id,value)=>kind==='enchant'?applyEnchant(id,value):applyChoice(id,value));
 $('theme').addEventListener('click',()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;storage.set('hex-theme',t)});
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();($('home-search')||$('enchant-search'))?.focus()}});
 document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));

 const home=document.body.classList.contains('home-page');if(home){window.addEventListener('pageshow',e=>{if(e.persisted)renderFeatured(galleryCategory)});$('gallery-toggle').addEventListener('click',()=>{const paused=$('featured-items').classList.toggle('paused');$('gallery-toggle').setAttribute('aria-pressed',String(paused));$('gallery-toggle').setAttribute('aria-label',paused?'Play item gallery':'Pause item gallery');$('gallery-toggle').textContent=paused?'▶':'Ⅱ'});renderFeatured('popular');$('search-status').textContent='';document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-category]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderFeatured(b.dataset.category)}));try{if(location.hash.startsWith('#b=')){const shared=JSON.parse(atob(location.hash.slice(3)));if(catalog.items.some(i=>i.id===shared.item)){location.replace(itemURL(shared.item)+location.hash);return}}}catch{}$('home-search').addEventListener('input',searchHome);$('home-search-form').addEventListener('submit',e=>{e.preventDefault();document.querySelector('#home-results [data-item]')?.click()});$('home-results').addEventListener('click',e=>{const b=e.target.closest('[data-item]');if(b)location.href=itemURL(b.dataset.item)});$('home-search').addEventListener('keydown',e=>{const b=[...$('home-results').querySelectorAll('[data-item]')];if(e.key==='ArrowDown'&&b.length){e.preventDefault();b[0].focus()}else if(e.key==='Escape')($('home-results').hidden=true,$('home-search').setAttribute('aria-expanded','false'))});$('home-results').addEventListener('keydown',e=>{const b=e.target.closest('[data-item]');if(e.key==='ArrowDown'){e.preventDefault();(b?.nextElementSibling||$('home-results').querySelector('[data-item]'))?.focus()}if(e.key==='ArrowUp'){e.preventDefault();(b?.previousElementSibling||$('home-search')).focus()}if(e.key==='Enter'){e.preventDefault();b?.click()}if(e.key==='Escape'){($('home-results').hidden=true,$('home-search').setAttribute('aria-expanded','false'));$('home-search').focus()}});return}
 $('import-file').addEventListener('change',e=>importPhoto(e.target.files[0]));$('import-apply').addEventListener('click',()=>{if(!importCandidate)return;state=normalize(importCandidate.state,state.item);renderEnchants();renderUpgrades();update();toast('Imported build applied')});
 $('menu-back').addEventListener('click',()=>{const previous=currentTab;setTab(null);document.querySelector('[data-tab="'+previous+'"]')?.focus()});$('menu-view').addEventListener('change',e=>{if(e.target.name==='reforge')applyChoice('reforge',e.target.checked?e.target.value:'')});$('selected-only').addEventListener('change',renderEnchants);$('clear-build').addEventListener('click',()=>{state={...defaultState(),item:state.item,buyBase:state.buyBase,mode:state.mode,threshold:state.threshold,overrides:state.overrides};renderEnchants();renderUpgrades();update();toast('Upgrades cleared')});$('change-item').href='/';$('enchant-search').addEventListener('input',renderEnchants);for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>setTab(b.dataset.tab));
 document.querySelector('.tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const t=[...document.querySelectorAll('[data-tab]')],n=t.indexOf(document.activeElement),next=(n+(e.key==='ArrowRight'?1:t.length-1))%t.length;t[next].focus();t[next].click()});

 document.addEventListener('click',e=>{
  const undo=e.target.closest('[data-undo]');if(undo&&undoState){state.enchants=undoState;undoState=null;renderEnchants();update();$('toast').hidden=true;return}
  const re=e.target.closest('[data-remove-enchant]');if(re){delete state.enchants[re.dataset.removeEnchant];renderEnchants();update();return}
  const rem=e.target.closest('[data-remove-upgrade]');if(rem){const list=[...$('selected-build').querySelectorAll('[data-remove-upgrade]')],idx=list.indexOf(rem),up=[];const u=state.upgrades;if(u.recomb)up.push(()=>u.recomb=false);if(u.hpb)up.push(()=>u.hpb=false);if(u.fuming)up.push(()=>u.fuming=false);if(u.war)up.push(()=>u.war=false);if(u.stars)up.push(()=>u.stars=0);for(const x of availableUniqueUpgrades(catalog,item()))if(u.unique?.[x.id])up.push(()=>delete u.unique[x.id]);if(u.reforge)up.push(()=>{u.reforge='';delete state.reforgeFee});for(const n in state.gems)if(state.gems[n])up.push(()=>delete state.gems[n]);up[idx]?.();renderUpgrades();update();return}
 });
 $('menu-view').addEventListener('change',e=>{if(e.target.dataset.upgrade){state.upgrades[e.target.dataset.upgrade]=e.target.checked;update()}else if(e.target.dataset.uniqueUpgrade){state.upgrades.unique[e.target.dataset.uniqueUpgrade]=e.target.checked?1:0;update()}});

 $('settings-button').addEventListener('click',openSettings);$('about').addEventListener('click',()=>$('about-dialog').showModal());
 $('threshold').addEventListener('input',e=>{state.threshold=Number(e.target.value);$('threshold-value').textContent=state.threshold+'%';update()});
 $('reforge-fee').addEventListener('change',e=>{if(e.target.value==='')delete state.reforgeFee;else state.reforgeFee=Math.max(0,Number(e.target.value)||0);update()});
 $('manual-prices').addEventListener('change',e=>{const t=e.target.dataset.manual;if(!t)return;const n=Number(e.target.value);if(n>0)state.overrides[t]=n;else delete state.overrides[t];update()});
 $('refresh').addEventListener('click',()=>{snapshots={};renderPrices();fetchPrices()});$('materials-button').addEventListener('click',()=>$('materials-dialog').showModal());$('mobile-materials').addEventListener('click',()=>$('materials-dialog').showModal());
 $('share').addEventListener('click',async()=>{const u=new URL(location.href),shared={...state,overrides:{}};u.hash='b='+btoa(JSON.stringify(shared));try{await navigator.clipboard.writeText(u.href);toast('Build link copied')}catch{toast('Could not access clipboard')}});
 $('copy-list').addEventListener('click',async()=>{const r=estimate(),txt=[item().name,...r.materials.map(m=>m.quantity+' × '+name(m.tag)+' — '+(m.cost!=null?coin(m.cost):'price unavailable')),$('total-label').textContent+': '+coin(costOf(r.materials)+r.fees)].join('\n');try{await navigator.clipboard.writeText(txt);toast('Materials copied')}catch{toast('Could not access clipboard')}});

}
function applyChoice(id,value){
 if(id==='mode')state.mode=value;else if(id==='reforge'){state.upgrades.reforge=value;delete state.reforgeFee}
 else if(id==='stars')state.upgrades.stars=Number(value)
 else if(['hpb','fuming'].includes(id))state.upgrades[id]=Number(value)
 else if(id.startsWith('unique-')){const key=id.slice(7),upgrade=catalog.uniqueUpgrades.find(x=>x.id===key);state.upgrades.unique[key]=upgrade?.choices?value:Number(value)}
 else {const m=/^(gemtype|gemgrade)-(\d+)$/.exec(id);if(m){const n=m[2],slot=item().gemstone_slots[n],parts=state.gems[n]?.split('_')||[],type=m[1]==='gemtype'?value:parts[1]||'',grade=m[1]==='gemgrade'?value:parts[0]||'PERFECT';if(type)state.gems[n]=grade+'_'+type+'_GEM';else delete state.gems[n]}}
 renderUpgrades();update();
}
async function boot(){
 theme();try{
 const responses=await Promise.all([fetch('/catalog.json'),fetch('/texture-atlas.json'),fetch('/head-atlas.json?v=6')]);if(!responses[0].ok)throw Error('Catalog unavailable');catalog=await responses[0].json();if(responses[2].ok)icons=(await responses[2].json()).items||{};if(responses[1].ok)icons={...icons,...(await responses[1].json()).items};
 init();if(document.body.classList.contains('home-page')){searchHome();return;}
 const requestedItem=new URLSearchParams(location.search).get('item');let saved=loadBuild(requestedItem);let shared=null;try{if(location.hash.startsWith('#b=')&&location.hash.length<20000)shared=JSON.parse(atob(location.hash.slice(3)))}catch{toast('This shared build could not be opened')}
 const itemId=new URLSearchParams(location.search).get('item');if(itemId&&!catalog.items.some(i=>i.id===itemId)){location.replace('/');return}
 state=normalize(shared||saved,itemId);updateURL();renderEnchants();renderUpgrades();setTab(null);update();
 window.addEventListener('popstate',()=>{const id=new URLSearchParams(location.search).get('item');if(id&&catalog.items.some(i=>i.id===id)){state=normalize(loadBuild(id),id);renderEnchants();renderUpgrades();update()}});
 window.addEventListener('hashchange',()=>{try{if(location.hash.startsWith('#b=')){state=normalize(JSON.parse(atob(location.hash.slice(3))),new URLSearchParams(location.search).get('item'));renderEnchants();renderUpgrades();update()}}catch{}});
 }catch(e){console.error(e);if(document.body.classList.contains('hex-page'))$('header-name').textContent='Could not load item data';else $('search-status').textContent='Could not load the item catalog. Please refresh.'}
}
function render(){
 renderHeader();renderEnchants();renderUpgrades();renderPreview();renderPrices()
}
boot();

