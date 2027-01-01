export const MODES = [
  { id:'flag-country', title:'Flag to country', prompt:'Which country flies this flag?', type:'flag', answer:'country', tag:'01', icon:'flag', description:'See a flag. Type the country.' },
  { id:'flag-capital', title:'Flag to capital', prompt:'What is the capital of the country that flies this flag?', type:'flag', answer:'capital', tag:'02', icon:'flag', description:'Recognize the flag, then name the capital.' },
  { id:'country-capital', title:'Country to capital', prompt:'What is the capital of this country?', type:'name', answer:'capital', tag:'03', icon:'pin', description:'See a country name. Type its capital.' },
  { id:'map-country', title:'Map to country', prompt:'Which country is highlighted?', type:'map', answer:'country', tag:'04', icon:'map', description:'Find the country from its unlabeled outline.' },
  { id:'map-capital', title:'Map to capital', prompt:'What is the capital of the highlighted country?', type:'map', answer:'capital', tag:'05', icon:'map', description:'Read the map, then name the capital.' },
];
export const REGIONS = ['World','Europe','Asia','Africa','Americas','Oceania'];
export const clean = (s='') => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/ß/g,'ss').replace(/[łø]/g,c=>c==='ł'?'l':'o').replace(/[‘’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/^the /,'');
export const key = (s) => clean(s).replace(/ /g,'');
export function isCorrect(country, mode, text) {
  const value=key(text);
  return !!value && (mode.answer==='capital'? country.capitalAnswers : country.countryAnswers).some(a=>key(a)===value);
}
export function lookup(countries, isCapital) {
  const names = new Map();
  for(const c of countries) for(const s of (isCapital?c.capitalAnswers:c.countryAnswers)) {
    const k = key(s);
    if(!k) continue;
    if(!names.has(k)) names.set(k,new Set());
    names.get(k).add(c.id);
  }
  return names;
}
export function shuffled(items,random=Math.random) {
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
// Adaptive practice. Every country lands in one tier from your record in this mode:
//   new      never tried
//   learning tried, still mixed - the main diet of a round
//   known    mostly right, so it only comes back for maintenance
//   hard     nearly always wrong, so it shows up now and then and cannot take over a round
export const ROUND_MIX={learning:5,new:2,known:2,hard:1};
export const TIER_ORDER=['learning','new','known','hard'];
export function mastery(stats, id, mode) {
  const cell=stats?.quizzes?.[id]?.[mode];
  const right=cell?.right||0, total=cell?.total||0;
  // Laplace-smoothed hit rate: one lucky answer does not make a country known.
  return {right,total,strength:(right+1)/(total+2)};
}
export function masteryTier({total,strength}) {
  if(!total) return 'new';
  if(total>=3 && strength>=0.8) return 'known';
  if(total>=2 && strength<=0.35) return 'hard';
  return 'learning';
}
function weightedShuffle(items, weightOf, random) {
  // Efraimidis-Spirakis: a higher weight is more likely to come first.
  return items.map(item=>({item,key:Math.pow(random(),1/Math.max(weightOf(item),1e-6))}))
    .sort((a,b)=>b.key-a.key).map(entry=>entry.item);
}
export function quizSet(countries, region, prev=[], random=Math.random, plan=null) {
  const pool=countries.filter(c=>region==='World'|| c.region===region);
  const record=new Map(pool.map(c=>[c.id,plan?.stats?mastery(plan.stats,c.id,plan.mode):null]));
  const tierOf=id=>{const seen=record.get(id);return seen?masteryTier(seen):'new';};
  const queues=new Map(TIER_ORDER.map(tier=>{
    const ids=pool.filter(c=>tierOf(c.id)===tier).map(c=>c.id);
    // Inside the learning tier the countries closest to being learned repeat most.
    const weight=id=>tier==='learning'?0.35+record.get(id).strength:1;
    const ordered=weightedShuffle(ids,weight,random);
    // Nothing returns in the next round while its tier still has an unused country.
    return [tier,[...ordered.filter(id=>!prev.includes(id)),...ordered.filter(id=>prev.includes(id))]];
  }));
  const result=[];
  let target=0;
  for(const tier of TIER_ORDER){
    target+=ROUND_MIX[tier];
    const queue=queues.get(tier);
    while(result.length<target && queue.length) result.push(queue.shift());
  }
  // A short tier hands its slots to the next one instead of leaving the round half empty.
  for(const tier of TIER_ORDER){
    const queue=queues.get(tier);
    while(result.length<10 && queue.length) result.push(queue.shift());
  }
  return result.slice(0,10);
}
export function distances(graph, start, allowed) {
  const dist=new Map([[start,0]]), queue=[start];
  for(let i=0;i<queue.length;i++) for(const next of graph.get(queue[i]) || []) {
    if(dist.has(next) || (allowed && !allowed.has(next))) continue;
    dist.set(next,dist.get(queue[i])+1);queue.push(next);
  }
  return dist;
}
export function shortestPath(graph, start, goal, allowed) {
  const dist=distances(graph,goal,allowed);
  if(!dist.has(start)) return [];
  const p=[start];
  while(p.at(-1)!==goal){const x=p.at(-1);p.push(graph.get(x).find(y=>dist.has(y)&&dist.get(y)===dist.get(x)-1));}
  return p;
}
export function routePuzzle(countries, graph, region, level, previous, isCapital=false, random=Math.random) {
  const regionIds=countries.filter(c=>(region==='World'||c.region===region)&&graph.get(c.id)?.length).map(c=>c.id);
  const allDistances=level==='long'?[5,6,7,8,9]:level==='short'?[2,3,4]:[3,4,5,6];
  const cap=new Map(countries.map(c=>[c.id,key(c.capitals[0])]));
  const subset=region==='World' ? undefined : new Set(regionIds);
  const starts=shuffled(regionIds,random);
  const find=(targetRange)=>{
    for(const a of starts){
      const info=distances(graph,a,subset);
      const options=regionIds.filter(b=>targetRange.includes(info.get(b)) && [a,b].sort().join('|')!==previous && (!isCapital||cap.get(a)!==cap.get(b)));
      if(options.length)return [a,options[Math.floor(random()*options.length)]];
    }
  };
  // Regions with mostly islands may have only shorter playable pairs.
  return find(allDistances) || find([2,3,4,5,6,7,8,9]);
}
export function routeState(graph, start, goal, guesses, subset) {
  const best=shortestPath(graph,start,goal,subset);
  const picked=new Set([start,goal,...guesses].filter(id=>!subset||subset.has(id)));
  const reachable=distances(graph,start,picked), fromGoal=distances(graph,goal,picked);
  const path=shortestPath(graph,start,goal,picked);
  const d1=distances(graph,start,subset),d2=distances(graph,goal,subset);
  const status=new Map(guesses.map(id=>{
    if(!path.length)return [id,reachable.has(id)?'start':fromGoal.has(id)?'goal':'off'];
    return [id,!reachable.has(id)?'off':path.includes(id)||d1.get(id)+d2.get(id)===best.length-1?'path':'detour'];
  }));
  const closest=Math.min(...[...reachable.keys()].map(id=>d2.get(id)??Infinity));
  return { best, path, status, remaining: Number.isFinite(closest)?closest:0 };
}
export const emptyStats = () => ({quizzes:{}, runs:0, routes:{country:{won:0,perfect:0},capital:{won:0,perfect:0}}});
export function record(stats, country, mode, correct) {
  const detail=(stats.quizzes[country] ||= {});
  const count=(detail[mode] ||= {right:0,total:0});
  count.total++; if(correct)count.right++;
}
export function tally(cells) {
  return cells.reduce((acc,c)=>({right:acc.right+(c?.right||0),total:acc.total+(c?.total||0)}),{right:0,total:0});
}
export const score = (count) => count?.total ? Math.round(100*count.right/count.total) : null;
