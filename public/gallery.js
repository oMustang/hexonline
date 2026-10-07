export function galleryItems(items,category,previous=[],random=Math.random){
 const pool=items.filter(i=>category==='popular'?['LEGENDARY','MYTHIC','DIVINE','SPECIAL','VERY_SPECIAL'].includes(i.tier):category==='SWORD'?['SWORD','LONGSWORD'].includes(i.category):category==='armor'?['HELMET','CHESTPLATE','LEGGINGS','BOOTS'].includes(i.category):category==='tools'?['PICKAXE','DRILL','GAUNTLET','FARMING_TOOL','HOE','AXE','FISHING_ROD','WAND'].includes(i.category):i.category===category);
 const shuffle=list=>{const a=[...list];for(let n=a.length-1;n>0;n--){const k=Math.floor(random()*(n+1));[a[n],a[k]]=[a[k],a[n]]}return a};
 const old=new Set(previous),fresh=shuffle(pool.filter(i=>!old.has(i.id))),rest=shuffle(pool.filter(i=>old.has(i.id)));
 return [...fresh,...rest].slice(0,20);
}

