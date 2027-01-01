import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MODES,REGIONS,key,isCorrect,lookup,quizSet,routePuzzle,routeState,shortestPath,emptyStats,record,tally,score,mastery,masteryTier,ROUND_MIX,TIER_ORDER} from './engine.js';
import {lang,setLang,t,countryName,capitalNames,countryNote,withGermanAliases} from './locale.js';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const countries=read('countries.json'),world=read('world.json'),flags=read('flags.json');
const byId=new Map(countries.map(x=>[x.id,x])),g=new Map(countries.map(x=>[x.id,x.borders]));
assert.equal(countries.length,195);assert.equal(new Set(countries.map(x=>x.id)).size,195);
for(const c of countries){assert.ok(c.capitals.length&&flags[c.id].startsWith('data:image/svg+xml;base64,')&&world[c.id].startsWith('M'),c.id);assert.equal(c.box.length,4);assert.equal(c.mark.length,2);for(const b of c.borders)assert.ok(g.get(b).includes(c.id));}
const state=(guesses,a='PRT',b='DEU')=>routeState(g,a,b,guesses);
assert.deepEqual(state([]).best,['PRT','ESP','FRA','DEU']);
assert.equal(state(['JPN']).status.get('JPN'),'off');
assert.equal(state(['FRA']).status.get('FRA'),'goal');
assert.equal(state(['ESP','MAR']).status.get('MAR'),'start');
assert.equal(state(['ESP','MAR','FRA']).status.get('MAR'),'detour');
const osloRome=(guesses,subset)=>routeState(g,'NOR','ITA',guesses,subset);
const europe=new Set(countries.filter(c=>c.region==='Europe').map(c=>c.id));
assert.equal(osloRome(['SWE']).status.get('SWE'),'start');
assert.equal(osloRome(['CHE']).status.get('CHE'),'goal');
assert.equal(osloRome(['RUS']).status.get('RUS'),'start');
assert.equal(osloRome(['POL']).status.get('POL'),'off');
assert.equal(osloRome(['POL','RUS']).status.get('POL'),'start');
assert.equal(osloRome(['DEU']).status.get('DEU'),'off');
assert.equal(osloRome(['DEU','CHE']).status.get('DEU'),'goal');
assert.equal(osloRome(['JPN','DEU','CHE','SWE'],europe).status.get('JPN'),'off');
assert.deepEqual(osloRome(['POL','RUS','DEU','CHE','SWE']).path,['NOR','RUS','POL','DEU','CHE','ITA']);
assert.equal(osloRome(['POL','RUS','DEU','CHE','SWE']).status.get('POL'),'path');
assert.deepEqual(state(['JPN','FRA','ESP']).path,['PRT','ESP','FRA','DEU']);
assert.equal(state(['JPN','FRA','ESP']).status.get('JPN'),'off');
assert.deepEqual(shortestPath(g,'CAN','JPN'),[]);
assert.deepEqual(shortestPath(g,'FRA','SUR'),['FRA','SUR']);
assert.deepEqual(shortestPath(g,'FRA','BRA'),['FRA','BRA']);
const straight=routeState(g,'PRT','BEL',['ESP','FRA']);assert.ok(straight.path.length);
const smaller=new Map([['A',['S','T']],['B',['S','C']],['C',['B','T']],['T',['A','C']],['S',['A','B']]]);
assert.deepEqual(routeState(smaller,'S','T',['B','C']).path,['S','B','C','T']);
assert.deepEqual(routeState(smaller,'S','T',['B','C']).best,['S','A','T']);
const ds=lookup(countries,false),cs=lookup(countries,true);
for(const [v,d] of [['Deutschland','DEU'],['Cote d Ivoire','CIV'],['Türkiye','TUR'],['Republic of the Congo','COG'],['Democratic Republic of the Congo','COD']])assert.deepEqual([...ds.get(key(v))],[d]);
for(const [v,d] of [['Wien','AUT'],['Washington D.C.','USA'],['Ciudad de la Paz','GNQ'],['East Jerusalem','PSE'],['Cape Town','ZAF'],['Bern','CHE']])assert.deepEqual([...cs.get(key(v))],[d]);
assert.ok(!ds.has(key('DE')));assert.ok(!isCorrect(byId.get('DEU'),MODES[2],'Ber'));assert.ok(isCorrect(byId.get('FRA'),MODES[2],' Paris! '));
let seed=7;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2**32);
let playables=0;
for(const reg of REGIONS){
 const first=quizSet(countries,reg,[],random);assert.equal(first.length,10);assert.equal(new Set(first).size,10);
 assert.ok(first.every(x=>reg==='World'||byId.get(x).region===reg));
 assert.equal(Math.max(0,20-countries.filter(x=>reg==='World'||x.region===reg).length),quizSet(countries,reg,first,random).filter(x=>first.includes(x)).length);
 if(reg==='Oceania'){assert.equal(routePuzzle(countries,g,reg,'standard','',false,random),undefined);continue;}
 for(const size of ['short','standard','long'])for(const capital of [false,true])for(let i=0;i<25;i++){
   const pair=routePuzzle(countries,g,reg,size,'',capital,random);assert.ok(pair,`${reg} ${size}`);
   const subset=reg==='World'?undefined:new Set(countries.filter(c=>c.region===reg).map(x=>x.id));
   const shortest=shortestPath(g,...pair,subset);assert.ok(shortest.length>=3);
   const r=routeState(g,...pair,shortest.slice(1,-1).reverse(),subset);assert.deepEqual(r.path,shortest);playables++;
 }
}
const stats=emptyStats();record(stats,'DEU','flag-country',true);record(stats,'DEU','flag-country',false);record(stats,'DEU','map-country',true);
assert.equal(score(stats.quizzes.DEU['flag-country']),50);assert.equal(score(tally(Object.values(stats.quizzes.DEU))),67);assert.equal(score(null),null);
// Adaptive rounds: the country's record in this mode decides how often it comes back.
const ids=countries.map(c=>c.id), mode='flag-country';
const learning=ids.slice(0,60), known=ids.slice(60,100), hard=ids.slice(100,130), fresh=ids[150];
const plan=emptyStats();
const seed2=list=>list.forEach(id=>{plan.quizzes[id]={[mode]:{right:0,total:0}};});
seed2(learning);learning.forEach(id=>plan.quizzes[id]={[mode]:{right:2,total:4}});
known.forEach(id=>plan.quizzes[id]={[mode]:{right:9,total:10}});
hard.forEach(id=>plan.quizzes[id]={[mode]:{right:0,total:5}});
assert.equal(masteryTier(mastery(plan,learning[0],mode)),'learning');
assert.equal(masteryTier(mastery(plan,known[0],mode)),'known');
assert.equal(masteryTier(mastery(plan,hard[0],mode)),'hard');
assert.equal(masteryTier(mastery(plan,fresh,mode)),'new');
assert.equal(masteryTier(mastery(plan,learning[0],'map-country')),'new','another question type starts its own record');
const tier=(right,total)=>{const s=emptyStats();s.quizzes.X={[mode]:{right,total}};return masteryTier(mastery(s,'X',mode));};
assert.equal(tier(0,1),'learning','a single miss is not a hopeless country yet');
assert.equal(tier(1,2),'learning');
assert.equal(tier(2,5),'learning');
assert.equal(tier(3,3),'known');
assert.equal(tier(4,5),'learning');
assert.equal(tier(1,5),'hard');
assert.equal(tier(0,2),'hard');
assert.deepEqual(Object.values(ROUND_MIX).reduce((a,b)=>a+b,0),10);
assert.deepEqual([...TIER_ORDER].sort(),['hard','known','learning','new']);
let prevRound=[];
for(let round=0;round<12;round++){
  const idsInRound=quizSet(countries,'World',prevRound,random,{stats:plan,mode});
  assert.equal(idsInRound.length,10);assert.equal(new Set(idsInRound).size,10);
  const tiers=idsInRound.map(id=>masteryTier(mastery(plan,id,mode)));
  assert.deepEqual(TIER_ORDER.map(x=>tiers.filter(y=>y===x).length),[5,2,2,1],`round ${round+1} mixes the tiers`);
  assert.ok(idsInRound.every(id=>!prevRound.includes(id)),`round ${round+1} does not repeat the previous round`);
  prevRound=idsInRound;
}
// A round with no learning pool still fills all ten slots from what is left.
const knownOnly=emptyStats();
for(const c of countries)knownOnly.quizzes[c.id]={[mode]:{right:5,total:5}};
assert.equal(quizSet(countries,'World',[],random,{stats:knownOnly,mode}).length,10);
const hardOnly=emptyStats();
for(const c of countries)hardOnly.quizzes[c.id]={[mode]:{right:0,total:4}};
const hardRound=quizSet(countries,'World',[],random,{stats:hardOnly,mode});
assert.equal(hardRound.length,10);assert.equal(new Set(hardRound).size,10);
assert.ok(hardRound.every(id=>masteryTier(mastery(hardOnly,id,mode))==='hard'));
console.log('Verified adaptive rounds: tier boundaries, the 5/2/2/1 mix per round, no repeat of the previous round while a tier has unused countries, and full rounds from a single tier.');

console.log(`Verified all 195 records and flags, reciprocal graph, aliases, off-route/out-of-order/detour behavior, stats math, and ${playables} randomized solvable puzzles.`);

// A locale change must not alter stable IDs, the route graph, or grading in either language.
const bilingual=countries.map(withGermanAliases);
assert.equal(lang(),'en');
assert.equal(t('Practice'),'Practice');
assert.equal(countryName(bilingual.find(c=>c.id==='DEU')),'Germany');
setLang('de');
assert.equal(t('Practice'),'Üben');
assert.equal(t('connects to the goal.'),'ist mit dem Ziel verbunden.');
assert.equal(t('missing source key'),'missing source key');
assert.equal(countryName(bilingual.find(c=>c.id==='DEU')),'Deutschland');
assert.deepEqual(capitalNames(bilingual.find(c=>c.id==='AUT')),['Wien']);
assert.notEqual(countryNote(bilingual.find(c=>c.id==='PSE')),byId.get('PSE').note);
for(const [i,c] of bilingual.entries()){
 const source=countries[i];
 assert.equal(c.id,source.id);assert.deepEqual(c.borders,source.borders);
 for(const alias of source.countryAnswers)assert.ok(isCorrect(c,MODES[0],alias),`${c.id}: ${alias}`);
 for(const alias of source.capitalAnswers)assert.ok(isCorrect(c,MODES[1],alias),`${c.id}: ${alias}`);
 assert.ok(isCorrect(c,MODES[0],countryName(c)),c.id);
 for(const name of capitalNames(c))assert.ok(isCorrect(c,MODES[1],name),`${c.id}: ${name}`);
}
for(const isCapital of [false,true]){
 const original=lookup(countries,isCapital), extended=lookup(bilingual,isCapital);
 for(const [alias,ids] of original)assert.deepEqual(extended.get(alias),ids,alias);
 for(const [alias,ids] of extended)if(!original.has(alias))assert.equal(ids.size,1,alias);
}
setLang('fr');
assert.equal(lang(),'en');
assert.equal(t('Practice'),'Practice');
assert.ok(isCorrect(bilingual.find(c=>c.id==='AUT'),MODES[1],'Wien'));
console.log('Verified German labels and all displayed answers for 195 countries, preserved legacy aliases and route lookup, and English fallback.');
