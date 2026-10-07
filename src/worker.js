import catalog from '../public/catalog.json' with {type:'json'};
const itemMap=new Map(catalog.items.map(i=>[i.id,i]));
const allowed=new Set([...catalog.bazaar,...Object.keys(catalog.names)]);
const upstream='https://sky.coflnet.com/api';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export function cleanAuction(a,item,now=Date.now()) {
 if(a.bin===false || a.count!==1 || a.tier!==item.tier || (a.reforge && String(a.reforge).toUpperCase()!=='NONE'))return false;
 if(a.end && Date.parse(a.end)<=now)return false;
 if(Array.isArray(a.enchantments)?a.enchantments.length:Object.keys(a.enchantments||{}).length)return false;
 const nbt=a.flatNbt||{};
 const metadata=new Set(['uid','uuid','originTag','timestamp','hideInfo','donated_museum','museum','rarity']);
 // Reject applied upgrades. Unknown metadata is deliberately conservative for clean-item quotes.
 return Object.entries(nbt).every(([k,v])=>metadata.has(k)||v==null||v===''||v==='0'||v===0||v===false);
}
function asTime(s){if(!s)return null;return /(?:Z|[+-]\d{2}:?\d{2})$/.test(s)?s:s+'Z';}
export function normalizeSnapshot(raw,tag) {
 const time=asTime(raw.timeStamp||raw.timestamp);const age=Date.now()-Date.parse(time);
 return {market:'bazaar',offers:raw.buyOrders||[],bids:raw.sellOrders||[],buyMovingWeek:Number.isFinite(raw.buyMovingWeek)&&raw.buyMovingWeek>=0?raw.buyMovingWeek:null,sellMovingWeek:Number.isFinite(raw.sellMovingWeek)&&raw.sellMovingWeek>=0?raw.sellMovingWeek:null,time,stale:!Number.isFinite(age)||age>15*60*1000,link:'https://sky.coflnet.com/item/'+encodeURIComponent(tag)};
}
export class CoflGateway {
 constructor(state,env){this.state=state;this.env=env;this.cache=new Map();this.inflight=new Map();this.queue=Promise.resolve();this.next=0;}
 async get(tag) {
  const cached=this.cache.get(tag);if(cached && Date.now()-cached.at<60000)return cached.value;
  if(this.inflight.has(tag))return this.inflight.get(tag);
  const job=this.queue.then(async()=>{
   const wait=Math.max(0,this.next-Date.now());if(wait)await new Promise(r=>setTimeout(r,wait));this.next=Date.now()+1100;
   try {
    const isBazaar=catalog.bazaar.includes(tag);const path=isBazaar?`/bazaar/${encodeURIComponent(tag)}/snapshot`:`/auctions/tag/${encodeURIComponent(tag)}/active/bin`;
    const response=await fetch(upstream+path,{headers:{accept:'application/json'},signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error(response.status===429?'Coflnet is rate limiting. Try refreshing shortly.':'Coflnet price is temporarily unavailable.');
    const raw=await response.json();let value;
    if(isBazaar)value=normalizeSnapshot(raw,tag);
    else {
     const item=itemMap.get(tag);let auctions=Array.isArray(raw)?raw:raw.auctions||[];
     if(item)auctions=auctions.filter(a=>cleanAuction(a,item));else auctions=auctions.filter(a=>a.bin!==false&&a.count===1&&(!a.end||Date.parse(a.end)>Date.now()));
     auctions.sort((a,b)=>a.startingBid-b.startingBid);const best=auctions[0];
     value={market:'auction',price:best?.startingBid??null,time:new Date().toISOString(),stale:false,link:best?.uuid?'https://sky.coflnet.com/auction/'+best.uuid:'https://sky.coflnet.com/item/'+encodeURIComponent(tag),note:item?'No verified clean BIN found. Enter a price in settings.':'No active BIN found.'};
    }
    this.cache.set(tag,{value,at:Date.now()});return value;
   }catch(err){if(cached)return {...cached.value,stale:true,errorDetail:String(err.message)};return {error:String(err.message)};}
  });
  this.queue=job.catch(()=>{});this.inflight.set(tag,job);job.finally(()=>this.inflight.delete(tag));return job;
 }
 async fetch(request){
  if(request.method!=='POST')return json({error:'POST required'},405);
  let data;try{data=await request.json();}catch{return json({error:'Invalid JSON'},400);}
  if(!Array.isArray(data.tags)||data.tags.length>8||data.tags.some(t=>typeof t!=='string'||!allowed.has(t)))return json({error:'Request 1–8 known item IDs'},400);
  const result={};await Promise.all([...new Set(data.tags)].map(async tag=>{result[tag]=await this.get(tag);}));return json(result);
 }
}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname==='/api/prices'){
   if(request.method!=='POST')return json({error:'POST required'},405);
   if(Number(request.headers.get('content-length'))>3000)return json({error:'Request too large'},413);
   let text;try{text=await request.text();if(text.length>3000)return json({error:'Request too large'},413);const data=JSON.parse(text);if(!Array.isArray(data.tags)||!data.tags.length||data.tags.length>8||data.tags.some(t=>typeof t!=='string'||!allowed.has(t)))return json({error:'Invalid item IDs'},400);}catch{return json({error:'Invalid JSON'},400);}
   const id=env.PRICE_GATEWAY.idFromName('cofl-prices');return env.PRICE_GATEWAY.get(id).fetch('https://internal/prices',{method:'POST',body:text,headers:{'content-type':'application/json'}});
  }
  if(url.pathname.startsWith('/api/'))return json({error:'Not found'},404);
  const response=await env.ASSETS.fetch(request);const out=new Response(response.body,response);
  out.headers.set('X-Content-Type-Options','nosniff');out.headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  out.headers.set('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self' https://cdn.jsdelivr.net; img-src 'self' data: blob: https://raw.githubusercontent.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  return out;
 }
};

