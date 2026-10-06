import {roman,weapon,armor,applicable,selectEnchant,gemTypes,availableReforges,buildPlan,resolvePlan,defaultState,claymorePreset} from './core.js';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coins=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:0}).format(n)+' coins';
let catalog,state=defaultState(),snapshots={},currentTab='enchants',fetching=false,quoteTimer,toastTimer;
const storage={get(k){try{return localStorage.getItem(k);}catch{return null;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
function normalize(s){
 const d=defaultState();if(!s||typeof s!=='object')return d;
 const item=catalog.items.find(i=>i.id===s.item)||catalog.items.find(i=>i.id===d.item);
 d.item=item.id;d.buyBase=s.buyBase!==false;d.threshold=Math.max(0,Math.min(50,Number(s.threshold) || (s.threshold===0?0:5)));d.mode=['smart','order','instant'].includes(s.mode)?s.mode:'smart';
 for(const [id,lv] of Object.entries(s.enchants||{})){const e=catalog.enchants.find(e=>e.id===id);if(e&&applicable(e,item)&&e.levels.some(x=>x.level===Number(lv)))d.enchants=selectEnchant(d.enchants,id,Number(lv),catalog);}
 const u=s.upgrades||{};d.upgrades.recomb=!!u.recomb;
 if(weapon(item)||armor(item)){d.upgrades.hpb=!!u.hpb;d.upgrades.fuming=!!u.fuming;}
 if(weapon(item))d.upgrades.war=!!u.war;
 const max=item.dungeon_item||item.dungeon_item_conversion_cost?Math.min(10,(item.upgrade_costs?.length||0)+5):item.upgrade_costs?.length||0;
 d.upgrades.stars=Math.max(0,Math.min(max,Math.floor(Number(u.stars)||0)));
 if(availableReforges(catalog,item).some(r=>r.tag===u.reforge))d.upgrades.reforge=u.reforge;
 for(const [ix,tag] of Object.entries(s.gems||{})){const slot=item.gemstone_slots?.[ix];const m=/^(ROUGH|FLAWED|FINE|FLAWLESS|PERFECT)_([A-Z]+)_GEM$/.exec(tag);if(slot&&m&&gemTypes(slot.slot_type).includes(m[2]))d.gems[ix]=tag;}
 if(s.reforgeFee!=null&&Number.isFinite(Number(s.reforgeFee))&&Number(s.reforgeFee)>=0)d.reforgeFee=Number(s.reforgeFee);
 for(const [tag,n] of Object.entries(s.overrides||{}))if(catalog.names[tag]||catalog.bazaar.includes(tag))if(Number(n)>0&&Number.isFinite(Number(n)))d.overrides[tag]=Number(n);
 return d;
}
function item(){return catalog.items.find(i=>i.id===state.item);}
function name(tag){if(catalog.names[tag])return catalog.names[tag];if(tag.startsWith('ENCHANTMENT_')){const [_,id,lv]=/^ENCHANTMENT_(.*)_(\d+)$/.exec(tag)||[];const e=catalog.enchants.find(e=>e.id===id?.toLowerCase());if(e)return e.name+' '+roman(Number(lv))+' book';}return tag.replaceAll('_',' ').toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3000);}
function save(){storage.set('hex-build-v1',JSON.stringify(state));}
function update(){save();renderPreview();renderPrices();clearTimeout(quoteTimer);quoteTimer=setTimeout(fetchPrices,350);}
function renderEnchants(){
 const filter=$('enchant-search').value.toLowerCase();const list=catalog.enchants.filter(e=>applicable(e,item()));
 for(const ultimate of [false,true]){
  const target=$(ultimate?'ultimate-list':'enchants-list');const scroll=target.scrollTop;const active=document.activeElement?.dataset?.enchant;
  const filtered=list.filter(e=>e.ultimate===ultimate && (ultimate||e.name.toLowerCase().includes(filter)));
  target.innerHTML=filtered.length?filtered.map((e,index)=>{
   const lv=state.enchants[e.id]||0;const info=lv?buildPlan(catalog,item(),{...state,buyBase:false,enchants:{[e.id]:lv},upgrades:{},gems:{}})[0]?.note:'';
   return `<div class="enchant-row ${lv?'selected':''}"><div><h3><span class="rune" aria-hidden="true">${['ᒷ','⍑','⍊','ᔑ','⎓','ꖎ'][index%6]}</span>${esc(e.name)}</h3><p>${e.description.startsWith('See the enchantment')?`<a href="${esc(e.wiki)}" target="_blank" rel="noreferrer">Effect & requirements ↗</a>`:esc(e.description)}</p>${lv?`<p>${esc(info)}</p>`:''}</div><label><span class="sr-only">${esc(e.name)} level</span><select data-enchant="${esc(e.id)}"><option value="0">—</option>${e.levels.map(x=>`<option value="${x.level}" ${lv===x.level?'selected':''}>${roman(x.level)}</option>`).join('')}</select></label></div>`;
  }).join(''):'<p class="empty-list">No matching enchantments for this item.</p>';
  target.scrollTop=scroll;if(active){const select=target.querySelector(`select[data-enchant="${active}"]`);select?.focus({preventScroll:true});}
 }
 $('enchant-count').textContent=Object.keys(state.enchants).length?Object.keys(state.enchants).length+' selected':'';
}
function renderUpgrades(){
 const i=item(),u=state.upgrades;const check=(key,title,sub)=>`<label class="check-row"><span>${title}<small>${sub}</small></span><input type="checkbox" data-upgrade="${key}" ${u[key]?'checked':''}></label>`;
 let html='<div class="upgrade-group"><h3>The essentials</h3>'+check('recomb','Recombobulator','Raise item rarity by one tier.');
 if(weapon(i)||armor(i))html+=check('hpb','Hot Potato Books','10 books · the standard stat boost.')+check('fuming','Fuming Potato Books','5 books · a further stat boost.');
 if(weapon(i))html+=check('war','The Art of War','Apply once for extra strength.');html+='</div>';
 const rs=availableReforges(catalog,i);
 if(rs.length)html+=`<div class="upgrade-group"><h3>Reforge</h3><label><span class="sr-only">Reforge stone</span><select id="reforge-select"><option value="">None</option>${rs.map(r=>`<option value="${r.tag}" ${u.reforge===r.tag?'selected':''}>${esc(r.name)} · ${esc(r.stone)}</option>`).join('')}</select></label></div>`;
 const max=i.dungeon_item||i.dungeon_item_conversion_cost?Math.min(10,(i.upgrade_costs?.length||0)+5):i.upgrade_costs?.length||0;
 if(max)html+=`<div class="upgrade-group"><h3>Stars</h3><label><span class="sr-only">Number of stars</span><select id="stars-select">${Array.from({length:max+1},(_,n)=>`<option value="${n}" ${u.stars===n?'selected':''}>${n?`${n} stars${n>5&&(i.dungeon_item||i.dungeon_item_conversion_cost)?' · includes master stars':''}`:'No stars'}</option>`).join('')}</select></label><p class="panel-note">Essence, conversion costs, and master stars are added automatically.</p></div>`;
 if(i.gemstone_slots?.length)html+='<div class="upgrade-group"><h3>Gemstones</h3>'+i.gemstone_slots.map((slot,n)=>{
  const types=gemTypes(slot.slot_type);if(!types.length)return `<p class="panel-note">Slot ${n+1}: ${esc(slot.slot_type)} needs in-game confirmation.</p>`;
  const parts=state.gems[n]?.split('_')||[];
  return `<div class="gem-row"><label>Slot ${n+1} · ${esc(slot.slot_type.toLowerCase())}</label><div class="gem-controls"><select data-gem-type="${n}" aria-label="Gem type for slot ${n+1}"><option value="">Empty</option>${types.map(t=>`<option value="${t}" ${parts[1]===t?'selected':''}>${t[0]+t.slice(1).toLowerCase()}</option>`).join('')}</select><select data-gem-grade="${n}" aria-label="Gem quality for slot ${n+1}">${['ROUGH','FLAWED','FINE','FLAWLESS','PERFECT'].map(g=>`<option value="${g}" ${(parts[0]||'PERFECT')===g?'selected':''}>${g[0]+g.slice(1).toLowerCase()}</option>`).join('')}</select></div></div>`;
 }).join('')+'<p class="panel-note">The materials to unlock each selected slot are included.</p></div>';
 $('panel-upgrades').innerHTML=html;
}
function art(category){
 let path=category==='BOW'?'<path fill="#a58ae8" d="M19 2h3v3h3v5h3v12h-3v5h-3v3h-3v-5h3V7h-3z"/><path fill="#b89a62" d="M13 4h3v24h-3zm-7 11h20v3H6z"/>':armor(item())?'<path fill="#a58ae8" d="M9 5h5v4h4V5h5l6 5v9h-6v10H9V19H3v-9z"/><path fill="#68528d" d="M9 12h3v14H9zm12 0h3v14h-3z"/>':'<path fill="#d8d6dd" d="M25 2h5v5L13 24l-5-5z"/><path fill="#a58ae8" d="M25 7h3L12 23l-2-2z"/><path fill="#73538e" d="M6 16h3v3h3v3h3v3h-3v-3H9v-3H6z"/><path fill="#b89a62" d="M5 23h4v4H5zm-3 4h4v4H2z"/>';
 return `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">${path}</svg>`;
}
function renderPreview(){
 const i=item(),u=state.upgrades;const r=catalog.reforges.find(r=>r.tag===u.reforge);
 $('item-art').innerHTML=art(i.category);$('preview-name').textContent=(r?r.name+' ':'')+i.name;
 const tiers=['COMMON','UNCOMMON','RARE','EPIC','LEGENDARY','MYTHIC','DIVINE'];const tier=tiers[Math.min(tiers.length-1,tiers.indexOf(i.tier)+(u.recomb?1:0))]||i.tier;
 $('preview-type').textContent=tier+' '+i.category.replaceAll('_',' ');$('preview-stars').innerHTML=(i.dungeon_item||i.dungeon_item_conversion_cost)?'★'.repeat(Math.min(5,u.stars))+(u.stars>5?`<span class="master-stars">${'★'.repeat(u.stars-5)}</span>`:''):'★'.repeat(Math.min(10,u.stars))+(u.stars>10?' '+u.stars:'');
 $('preview-enchants').className='preview-enchants';const es=Object.entries(state.enchants).map(([id,lv])=>({...catalog.enchants.find(e=>e.id===id),level:lv})).sort((a,b)=>Number(b.ultimate)-Number(a.ultimate)||a.name.localeCompare(b.name));
 $('preview-enchants').innerHTML=es.length?es.map(e=>`<button class="${e.ultimate?'ultimate':''}" data-remove="${esc(e.id)}" title="Remove ${esc(e.name)}">${esc(e.name)} ${roman(e.level)}</button>`).join(''):'<span class="empty">Your enchantments will appear here.</span>';
 $('preview-upgrades').className='preview-upgrades';const chips=[];if(u.recomb)chips.push('Recombobulated');if(u.hpb)chips.push('10 Hot Potato');if(u.fuming)chips.push('5 Fuming');if(u.war)chips.push('Art of War');for(const tag of Object.values(state.gems))if(tag)chips.push(name(tag));
 $('preview-upgrades').innerHTML=chips.map(t=>`<span class="upgrade-chip">${esc(t)}</span>`).join('');$('preview-upgrades').hidden=!chips.length;
 $('requirements').textContent=(i.requirements||[]).map(r=>r.type==='DUNGEON_TIER'?`Requires ${r.dungeon_type==='MASTER_CATACOMBS'?'Master Catacombs':'Catacombs'} floor ${r.tier} completion.`:r.type==='SKILL'?`Requires ${r.skill} ${r.level}.`:r.type==='SLAYER'?`Requires ${r.slayer_boss_type} Slayer ${r.level}.`:'Check item use requirements in game.').join(' ');
 $('enchant-count').textContent=es.length?es.length+' selected':'';
}
function planned(){return buildPlan(catalog,item(),state);}
function estimate(){return resolvePlan(planned(),snapshots,state);}
function renderPrices(){
 const result=estimate();const progress=result.materials.filter(m=>m.status!=='pending').length;
 $('material-count').textContent='· '+result.materials.length+' materials';
 $('price-total').textContent=result.complete?(result.stale?'Stale estimate · ':'Estimated cost · ')+coins(result.total):result.total>0?'Priced so far · '+coins(result.total):result.pending?'Checking prices…':'Price unavailable';
 $('price-status').textContent=result.pending?`Checking Coflnet · ${progress}/${result.materials.length} materials. First quotes may take a moment.`:result.complete?(result.stale?'Some snapshots are older than 15 minutes. Refresh before buying.':`Uses your ${state.mode==='smart'?state.threshold+'% buy-order rule':state.mode==='instant'?'instant-buy preference':'buy-order preference'}.`):'Some prices are missing. The amount shown is incomplete.';
 const rows=result.materials.map(m=>`<div class="material-row"><div><a href="${esc(m.link||'https://sky.coflnet.com/item/'+m.tag)}" target="_blank" rel="noreferrer">${esc(name(m.tag))} ↗</a><small>${m.quantity} × ${esc(m.method||'Waiting for quote')}${m.status==='stale'?' · stale':''}</small></div><div class="material-price">${m.cost!=null?coins(m.cost):m.status==='pending'?'…':'Unavailable'}${m.time?`<small>${esc(new Date(m.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))}</small>`:''}</div></div>`);
 if(result.fees)rows.push(`<div class="material-row"><div>Application & unlock fees<small>Known fixed coin costs</small></div><div>${coins(result.fees)}</div></div>`);
 const free=result.groups.filter(g=>g.complete&&!g.lines.length);if(free.length)rows.push(...free.map(g=>`<div class="material-row"><div>${esc(g.name)}<small>${esc(g.note)}</small></div><div>XP only</div></div>`));
 for(const g of result.groups.filter(g=>!g.options.length))rows.push(`<div class="material-row"><div>${esc(g.name)}<small>${esc(g.note)}</small></div><div>Untracked</div></div>`);
 $('shopping-list').innerHTML=rows.join('')||'<p class="panel-note">No purchases selected.</p>';
 if($('settings').open)renderManual();
}
async function fetchPrices(){
 if(fetching)return;fetching=true;
 try{
  // Look up only the current plan. Alternatives are needed to compare combining books with direct purchases.
  while(true){
   const tags=[...new Set(planned().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))].filter(t=>!snapshots[t]&&!state.overrides[t]);if(!tags.length)break;
   const batch=tags.slice(0,8);const response=await fetch('/api/prices',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({tags:batch})});
   if(!response.ok)throw new Error('Price service unavailable. Use Settings to enter known prices.');
   const data=await response.json();for(const tag of batch)snapshots[tag]=data[tag]||{error:'No quote returned'};renderPrices();
  }
 }catch(e){const tags=[...new Set(planned().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))];for(const t of tags)if(!snapshots[t])snapshots[t]={error:e.message};renderPrices();$('price-status').textContent=e.message;}
 finally{fetching=false;}
}
function changeItem(id){if(!catalog.items.some(i=>i.id===id))return;const old=state;state=defaultState();state.item=id;state.threshold=old.threshold;state.mode=old.mode;state.buyBase=old.buyBase;state.overrides=old.overrides;$('item-search').value=item().name;$('item-results').hidden=true;$('item-search').setAttribute('aria-expanded','false');renderEnchants();renderUpgrades();update();}
function searchItems(){
 const q=$('item-search').value.trim().toLowerCase();const results=catalog.items.filter(i=>i.name.toLowerCase().includes(q)).sort((a,b)=>Number(b.name.toLowerCase().startsWith(q))-Number(a.name.toLowerCase().startsWith(q))).slice(0,35);
 $('item-results').hidden=false;$('item-search').setAttribute('aria-expanded','true');$('item-results').innerHTML=results.length?results.map(i=>`<button role="option" aria-selected="${i.id===state.item}" data-item="${esc(i.id)}"><span>${esc(i.name)}</span><small>${esc(i.category.replaceAll('_',' '))}</small></button>`).join(''):'<p class="empty-list">No equipment found.</p>';
}
function renderManual(){const tags=[...new Set(planned().flatMap(g=>g.options.flatMap(o=>o.map(l=>l.tag))))];$('manual-prices').innerHTML=tags.map(t=>`<label><span>${esc(name(t))}</span><input type="number" min="0" step="1" data-manual="${esc(t)}" value="${state.overrides[t]||''}" placeholder="Live price" aria-label="Manual unit price for ${esc(name(t))}"></label>`).join('');}
function openSettings(){
 $('buy-base').checked=state.buyBase;$('buy-mode').value=state.mode;$('threshold').value=state.threshold;$('threshold-value').textContent=state.threshold+'%';$('reforge-fee').value=state.reforgeFee??'';renderManual();$('settings').showModal();
}
function initEvents(){
 $('item-search').addEventListener('input',searchItems);$('item-search').addEventListener('focus',searchItems);
 $('item-search').addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();$('item-results').querySelector('button')?.focus();}if(e.key==='Escape'){$('item-results').hidden=true;$('item-search').setAttribute('aria-expanded','false');}if(e.key==='Enter'){$('item-results').querySelector('button')?.click();}});
 $('item-results').addEventListener('click',e=>{const id=e.target.closest('[data-item]')?.dataset.item;if(id)changeItem(id);});
 $('item-results').addEventListener('keydown',e=>{const b=e.target.closest('button');if(e.key==='ArrowDown'){e.preventDefault();b?.nextElementSibling?.focus();}if(e.key==='ArrowUp'){e.preventDefault();(b?.previousElementSibling||$('item-search')).focus();}if(e.key==='Escape'){$('item-results').hidden=true;$('item-search').focus();}});
 document.addEventListener('click',e=>{if(!e.target.closest('.item-picker')){$('item-results').hidden=true;$('item-search').setAttribute('aria-expanded','false');}});
 for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{currentTab=b.dataset.tab;for(const x of document.querySelectorAll('[data-tab]')){x.classList.toggle('active',x===b);x.setAttribute('aria-selected',String(x===b));}for(const t of ['enchants','ultimate','upgrades'])$('panel-'+t).hidden=t!==currentTab;});
 document.querySelector('.tabs').addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const tabs=[...document.querySelectorAll('[data-tab]')],at=tabs.indexOf(document.activeElement);const n=e.key==='Home'?0:e.key==='End'?2:(at+(e.key==='ArrowRight'?1:2))%3;tabs[n].click();tabs[n].focus();}});
 $('enchant-search').addEventListener('input',renderEnchants);
 for(const list of [$('enchants-list'),$('ultimate-list')])list.addEventListener('change',e=>{const id=e.target.dataset.enchant;if(!id)return;const old=Object.keys(state.enchants);state.enchants=selectEnchant(state.enchants,id,Number(e.target.value),catalog);const removed=old.filter(k=>k!==id&&!state.enchants[k]);if(removed.length)toast('Replaced '+removed.map(k=>catalog.enchants.find(e=>e.id===k).name).join(', '));renderEnchants();update();});
 $('preview-enchants').addEventListener('click',e=>{const id=e.target.closest('[data-remove]')?.dataset.remove;if(id){delete state.enchants[id];renderEnchants();update();}});
 $('panel-upgrades').addEventListener('change',e=>{
  const el=e.target;if(el.dataset.upgrade)state.upgrades[el.dataset.upgrade]=el.checked;
  if(el.id==='reforge-select'){state.upgrades.reforge=el.value;delete state.reforgeFee;}
  if(el.id==='stars-select')state.upgrades.stars=Number(el.value);
  if(el.dataset.gemType!==undefined||el.dataset.gemGrade!==undefined){const n=el.dataset.gemType??el.dataset.gemGrade;const type=document.querySelector(`[data-gem-type="${n}"]`).value,grade=document.querySelector(`[data-gem-grade="${n}"]`).value;if(type)state.gems[n]=grade+'_'+type+'_GEM';else delete state.gems[n];}
  update();
 });
 $('preset').addEventListener('click',()=>{const old=state;state=normalize({...claymorePreset(),threshold:old.threshold,mode:old.mode});$('item-search').value=item().name;renderEnchants();renderUpgrades();$('shopping').open=true;update();toast('Your Claymore build is ready to review.');});
 $('reset').addEventListener('click',()=>{const id=state.item;changeItem(id);toast('Upgrades cleared.');});
 $('theme').addEventListener('click',()=>{const t=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=t;storage.set('hex-theme',t);});
 $('settings-button').addEventListener('click',openSettings);$('about').addEventListener('click',()=>$('about-dialog').showModal());
 $('buy-base').addEventListener('change',e=>{state.buyBase=e.target.checked;update();});$('buy-mode').addEventListener('change',e=>{state.mode=e.target.value;update();});
 $('threshold').addEventListener('input',e=>{state.threshold=Number(e.target.value);$('threshold-value').textContent=state.threshold+'%';update();});
 $('reforge-fee').addEventListener('change',e=>{if(e.target.value==='')delete state.reforgeFee;else state.reforgeFee=Math.max(0,Number(e.target.value)||0);update();});
 $('manual-prices').addEventListener('change',e=>{const tag=e.target.dataset.manual;if(!tag)return;const n=Number(e.target.value);if(n>0&&Number.isFinite(n))state.overrides[tag]=n;else delete state.overrides[tag];update();});
 $('refresh').addEventListener('click',()=>{if(fetching){toast('Quotes are still loading.');return;}snapshots={};renderPrices();fetchPrices();});
 $('shopping').addEventListener('toggle',()=>{if($('shopping').open)fetchPrices();});
 $('share').addEventListener('click',async()=>{const shared={...state,overrides:{}};const url=new URL(location.href);url.hash='b='+btoa(JSON.stringify(shared));await copy(url.href,'Build link copied.');});
 $('copy-list').addEventListener('click',async()=>{const result=estimate();const text=[item().name+' — Hex Online',...result.materials.map(m=>`${m.quantity} × ${name(m.tag)}${m.cost!=null?' — '+coins(m.cost)+' ('+m.method+')':' — price unavailable'}`),...result.groups.filter(g=>!g.lines.length).map(g=>g.name+' — '+g.note),...(result.fees?['Fixed fees — '+coins(result.fees)]:[]),`${result.complete?'Estimated total':'Incomplete subtotal'}: ${coins(result.total)}`].join('\n');await copy(text,'Materials copied.');});
 for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});
}
async function copy(text,message){try{await navigator.clipboard.writeText(text);toast(message);}catch{toast('Clipboard unavailable in this browser.');}}
async function boot(){
 try {
  const r=await fetch('/catalog.json');if(!r.ok)throw new Error('Catalog unavailable');catalog=await r.json();
  let saved;try{saved=JSON.parse(storage.get('hex-build-v1'));}catch{}
  try{if(location.hash.startsWith('#b=')&&location.hash.length<20000)saved=JSON.parse(atob(location.hash.slice(3)));}catch{toast('That build link could not be read.');}
  state=normalize(saved);document.documentElement.dataset.theme=storage.get('hex-theme')||'dark';$('catalog-date').textContent=catalog.updated;$('item-search').value=item().name;renderEnchants();renderUpgrades();initEvents();update();
 }catch(e){$('preview-name').textContent='Could not load the catalog';$('preview-type').textContent='Please refresh to try again.';console.error(e);}
}
boot();
