// Cloudflare Worker for Vorld. Bind a D1 database as DB and set ALLOWED_ORIGIN.
export const SCHEMA = `CREATE TABLE IF NOT EXISTS profiles (
  name TEXT PRIMARY KEY, salt TEXT NOT NULL, proof TEXT NOT NULL,
  stamp INTEGER NOT NULL, device TEXT NOT NULL, stats TEXT NOT NULL
);`;
const limit=60000;
const modes=new Set(['flag-country','flag-capital','country-capital','map-country','map-capital']);
const isRecord=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const id=(length)=>hex(crypto.getRandomValues(new Uint8Array(length)));
async function digest(s){return new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s)));}
function cleanStats(s){
 if(!isRecord(s)||!isRecord(s.quizzes)||!isRecord(s.routes)||!count(s.runs))return null;
 const quizzes={},routes={};
 const entries=Object.entries(s.quizzes);
 if(entries.length>195)return null;
 for(const [country,data] of entries){
  if(!/^[A-Z]{3}$/.test(country)||!isRecord(data))return null;
  const out={};
  for(const [mode,cell] of Object.entries(data)){
   if(!modes.has(mode)||!isRecord(cell)||!count(cell.right)||!count(cell.total)||cell.right>cell.total)return null;
   out[mode]={right:cell.right,total:cell.total};
  }
  quizzes[country]=out;
 }
 for(const k of ['country','capital']){
  const c=s.routes[k];
  if(!isRecord(c)||!count(c.won)||!count(c.perfect)||c.perfect>c.won)return null;
  routes[k]={won:c.won,perfect:c.perfect};
 }
 return {quizzes,runs:s.runs,routes};
}
async function bodyOf(request){
 if(Number(request.headers.get('content-length'))>limit)return null;
 const reader=request.body?.getReader();
 if(!reader)return null;
 const decoder=new TextDecoder('utf-8',{fatal:true});
 let bytes=0, text='';
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.length;
   if(bytes>limit){await reader.cancel();return null;}
   text+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }catch{return null;}
}
const get=(db,name)=>db.prepare('SELECT salt, proof, stamp, device, stats FROM profiles WHERE name=?').bind(name).first();
async function authorized(row,key){
 const actual=await digest(row.salt+':'+key);
 const expected=Uint8Array.from(row.proof.match(/../g),p=>parseInt(p,16));
 if(crypto.subtle.timingSafeEqual)return crypto.subtle.timingSafeEqual(actual,expected);
 let mismatch=0;for(let i=0;i<32;i++)mismatch|=actual[i]^expected[i];return mismatch===0;
}
export default {async fetch(request,env){
 const origin=env.ALLOWED_ORIGIN||'https://vale-ntins-tag.github.io';
 const reqOrigin=request.headers.get('origin');
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','vary':'Origin'};
 if(origin&&reqOrigin===origin)headers['access-control-allow-origin']=origin;
 const res=(code,value)=>new Response(JSON.stringify(value),{status:code,headers});
 const path=new URL(request.url).pathname;
 if(path==='/'&&request.method==='GET')return res(200,{ok:true,app:'vorld-sync'});
 if(path!=='/sync')return res(404,{error:'not_found'});
 // Browser traffic, including keepalive, uses a simple text/plain POST. This origin check
 // does not replace authentication: every read or write still requires the key.
 if(!origin||reqOrigin!==origin)return res(403,{error:'origin'});
 if(request.method!=='POST')return res(405,{error:'method'});
 try{
  const b=await bodyOf(request);
  if(!isRecord(b)||!/^[a-z0-9_-]{2,30}$/.test(b.name||'')||typeof b.name!=='string'||
    typeof b.key!=='string'||!/^[0-9a-f]{64}$/.test(b.key)||typeof b.device!=='string'||!/^[0-9a-f]{32}$/.test(b.device)||
    !['connect','sync'].includes(b.action))return res(400,{error:'request'});
  const hasSnapshot=b.stats!==undefined;
  const stats=hasSnapshot?cleanStats(b.stats):null;
  const now=Date.now();
  if(hasSnapshot&&(!stats||!Number.isSafeInteger(b.stamp)||b.stamp<1||b.stamp>now+300000))return res(400,{error:'snapshot'});
  let row=await get(env.DB,b.name);
  if(!row&&b.action==='connect'&&stats){
   const salt=id(16),proof=hex(await digest(salt+':'+b.key));
   await env.DB.prepare('INSERT OR IGNORE INTO profiles (name,salt,proof,stamp,device,stats) VALUES (?,?,?,?,?,?)')
    .bind(b.name,salt,proof,b.stamp,b.device,JSON.stringify(stats)).run();
   row=await get(env.DB,b.name);
  }
  if(!row||!await authorized(row,b.key))return res(401,{error:'credentials'});
  if(b.action==='sync'&&stats){
   await env.DB.prepare('UPDATE profiles SET stamp=?, device=?, stats=? WHERE name=? AND (stamp<? OR (stamp=? AND device<?))')
    .bind(b.stamp,b.device,JSON.stringify(stats),b.name,b.stamp,b.stamp,b.device).run();
   row=await get(env.DB,b.name);
  }
  return res(200,{stamp:row.stamp,device:row.device,stats:JSON.parse(row.stats)});
 }catch{return res(503,{error:'unavailable'});}
}};
