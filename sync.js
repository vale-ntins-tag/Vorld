const ROOT='https://vorld-sync.v-bargstaedt.workers.dev';
const ACCOUNT='vorld.sync.v1', DEVICE='vorld.device.v1';
const AFTER_CHANGE=4000, PERIODIC=30000, MAX_BYTES=60000;
const namePattern=/^[a-z0-9_-]{2,30}$/;
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const cleanName=name=>name.trim().toLowerCase();
async function deriveKey(name,passphrase){
 const enc=new TextEncoder();
 const input=await crypto.subtle.importKey('raw',enc.encode(passphrase),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('vorld-sync-v1\0'+name),iterations:600000},input,256);
 return hex(new Uint8Array(bits));
}
const snapshotOk=r=>r&&Number.isSafeInteger(r.stamp)&&r.stamp>0&&typeof r.device==='string'&&r.stats?.quizzes&&r.stats?.routes?.country&&r.stats?.routes?.capital&&Number.isFinite(r.stats.runs);
const cmp=(a,b)=>a.stamp-b.stamp||(a.device===b.device?0:a.device>b.device?1:-1);
const clone=data=>JSON.parse(JSON.stringify(data));
export function makeSync({storage,getGuest,setStats,onStatus,onStorageError,endpoint=ROOT,request=fetch,host=window,doc=document,now=Date.now}){
 const read=k=>{try{return JSON.parse(storage().getItem(k));}catch{return null;}};
 const write=(k,value)=>{try{storage().setItem(k,JSON.stringify(value));}catch{onStorageError();}};
 const remove=k=>{try{storage().removeItem(k);}catch{onStorageError();}};
 const cache=name=>'vorld.profile.v1.'+name;
 let cfg=read(ACCOUNT), device=read(DEVICE);
 if(!(cfg&&namePattern.test(cfg.name)&&/^[0-9a-f]{64}$/.test(cfg.key)))cfg=null;
 if(!/^[0-9a-f]{32}$/.test(device||'')){device=hex(crypto.getRandomValues(new Uint8Array(16)));write(DEVICE,device);}
 let saved=cfg?read(cache(cfg.name)):null;
 if(!snapshotOk(saved))saved=null;
 let status=cfg?'waiting':'local', timer=null, running=null, connecting=false;
 let ready=!!saved;
 const notify=value=>{status=value;onStatus();};
 function store(r,dirty,paint=false){
  const changed=!saved||cmp(r,saved)!==0;
  saved={stamp:r.stamp,device:r.device,stats:clone(r.stats),dirty};write(cache(cfg.name),saved);
  if(paint&&changed)setStats(clone(saved.stats));
 }
 function packet(account,action,s){return JSON.stringify({name:account.name,key:account.key,device:s?.device||device,action,...(s?{stats:s.stats,stamp:s.stamp}:{})});}
 async function send(account,action,s,keepalive=false){
  const body=packet(account,action,s);
  if(new TextEncoder().encode(body).length>MAX_BYTES)throw new Error('size');
  const ctrl=keepalive?null:new AbortController();
  const expiry=ctrl?setTimeout(()=>ctrl.abort(),10000):null;
  try{
   const res=await request(endpoint+'/sync',{method:'POST',headers:{'content-type':'text/plain;charset=UTF-8'},body,keepalive,signal:ctrl?.signal,credentials:'omit'});
   if(res.status===401)throw new Error('credentials');
   if(!res.ok)throw new Error('network');
   const r=await res.json();
   if(!snapshotOk(r))throw new Error('network');
   return r;
  }finally{clearTimeout(expiry);}
 }
 function reconcile(r){
  // Ignore an older response when another update happened during the request.
  // A matching response confirms this exact version without counting anything twice.
  if(!saved||cmp(r,saved)>0)store(r,false,true);
  else if(cmp(r,saved)===0&&saved.dirty)store(r,false);
 }
 function queue(){clearTimeout(timer);timer=setTimeout(()=>refresh(),AFTER_CHANGE);}
 function refresh(){
  if(!cfg||connecting)return Promise.resolve(false);
  if(running)return running;
  const account=cfg, sent=saved?.dirty?saved:null;
  clearTimeout(timer);
  running=(async()=>{
   try{
    const r=await send(account,'sync',sent);
    if(cfg!==account)return false;
    reconcile(r);ready=true;
    notify(saved?.dirty?'pending':'synced');return true;
   }catch(e){if(cfg===account)notify(e.message==='credentials'?'credentials':'offline');return false;}
   finally{running=null;if(cfg===account&&saved?.dirty&&saved!==sent&&status==='pending')queue();}
  })();
  return running;
 }
 function change(stats){
  if(!cfg||!ready)return false;
  store({stamp:Math.max(now(),(saved?.stamp||0)+1),device,stats},true);
  notify('pending');queue();return true;
 }
 async function connect(rawName,passphrase){
  if(connecting||cfg)return;
  const name=cleanName(rawName);
  if(!namePattern.test(name)){notify('name');return;}
  if(passphrase.length<8||passphrase.length>128){notify('passphrase');return;}
  connecting=true;notify('connecting');
  try{
   const account={name,key:await deriveKey(name,passphrase)};
   // An existing cloud profile wins over unrelated guest stats; a new profile starts with them.
   const initial={stamp:now(),device,stats:getGuest()};
   const remote=await send(account,'connect',initial);
   cfg=account;write(ACCOUNT,cfg);ready=true;
   const cached=read(cache(name));saved=snapshotOk(cached)?cached:null;
   reconcile(remote);
   if(saved)setStats(clone(saved.stats));
   const guest=getGuest();
   if(remote.stamp===initial.stamp&&remote.device===initial.device&&JSON.stringify(initial.stats)!==JSON.stringify(guest)){
    change(guest);setStats(guest);
   }
   notify(saved?.dirty?'pending':'synced');
   if(saved?.dirty)queue();
  }catch(e){notify(e.message==='credentials'?'credentials':'offline');}
  finally{connecting=false;onStatus();}
 }
 function disconnect(){
  flush();clearTimeout(timer);cfg=null;saved=null;ready=false;remove(ACCOUNT);setStats(getGuest());notify('local');
 }
 function flush(){
  if(!cfg||!saved?.dirty)return;
  // Best effort on close, but leave the change marked pending until confirmed.
  // This way a dropped Safari/offline request is retried next time Vorld opens.
  send(cfg,'sync',saved,true).catch(()=>{});
 }
 function start(){
  if(saved)setStats(clone(saved.stats));
  host.addEventListener('online',()=>refresh());
  host.addEventListener('pagehide',flush);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)flush();else refresh();});
  setInterval(()=>{if(!doc.hidden)refresh();},PERIODIC);
  if(cfg)refresh();
 }
 return {start,change,connect,disconnect,refresh,get name(){return cfg?.name;},get status(){return status;},get connecting(){return connecting;}};
}
