const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function dropdown(id,label,options,selected,kind='choice'){
 const current=options.find(o=>String(o.value)===String(selected))||options[0],key=kind+'-'+id;
 return '<div class="picker" data-picker="'+esc(key)+'"><button type="button" class="picker-trigger" role="combobox" aria-label="'+esc(label)+'" aria-haspopup="listbox" aria-expanded="false" aria-controls="list-'+esc(key)+'" data-picker-id="'+esc(id)+'" data-picker-kind="'+kind+'"><span>'+esc(current?.label)+'</span><span class="picker-chevron" aria-hidden="true"></span></button><div id="list-'+esc(key)+'" class="picker-menu" role="listbox" aria-label="'+esc(label)+'" hidden>'+options.map(o=>'<button type="button" role="option" tabindex="-1" aria-selected="'+String(String(o.value)===String(selected))+'" data-picker-value="'+esc(o.value)+'">'+esc(o.label)+'</button>').join('')+'</div></div>';
}
export function installDropdowns(onSelect){
 const close=(picker,restore=false)=>{picker.querySelector('.picker-menu').hidden=true;picker.classList.remove('opens-up');const trigger=picker.querySelector('.picker-trigger');trigger.setAttribute('aria-expanded','false');if(restore)trigger.focus()};
 const closeAll=()=>document.querySelectorAll('.picker').forEach(p=>close(p));
 const open=(picker,last=false)=>{closeAll();picker.querySelector('.picker-menu').hidden=false;picker.querySelector('.picker-trigger').setAttribute('aria-expanded','true');if(picker.querySelector('.picker-menu').getBoundingClientRect().bottom>window.innerHeight-12)picker.classList.add('opens-up');const options=[...picker.querySelectorAll('[role=option]')];(last?options.at(-1):picker.querySelector('[aria-selected=true]')||options[0])?.focus()};
 const select=(picker,option)=>{const trigger=picker.querySelector('.picker-trigger'),key=picker.dataset.picker;close(picker);onSelect(trigger.dataset.pickerKind,trigger.dataset.pickerId,option.dataset.pickerValue);document.querySelector('[data-picker="'+CSS.escape(key)+'"] .picker-trigger')?.focus()};
 document.addEventListener('click',e=>{const picker=e.target.closest('.picker');if(!picker){closeAll();return}const trigger=e.target.closest('.picker-trigger'),option=e.target.closest('[data-picker-value]');if(trigger){picker.querySelector('.picker-menu').hidden?open(picker):close(picker,true)}else if(option)select(picker,option)});
 document.addEventListener('keydown',e=>{const picker=e.target.closest('.picker');if(!picker)return;const menu=picker.querySelector('.picker-menu'),options=[...picker.querySelectorAll('[role=option]')],index=options.indexOf(document.activeElement);
  if(e.key==='Escape'){e.preventDefault();close(picker,true);return}if(e.key==='Tab'){close(picker);return}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();if(menu.hidden){open(picker,e.key==='ArrowUp'||e.key==='End');return}const next=e.key==='Home'?0:e.key==='End'?options.length-1:(index+(e.key==='ArrowDown'?1:options.length-1))%options.length;options[next]?.focus();return}
  if(!menu.hidden&&['Enter',' '].includes(e.key)&&index>=0){e.preventDefault();select(picker,options[index]);return}
  if(!menu.hidden&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();const q=e.key.toLowerCase(),rotated=[...options.slice(index+1),...options.slice(0,index+1)];rotated.find(o=>o.textContent.toLowerCase().startsWith(q))?.focus()}
 });
 document.addEventListener('focusin',e=>{document.querySelectorAll('.picker').forEach(p=>{if(!p.contains(e.target))close(p)})});
}
