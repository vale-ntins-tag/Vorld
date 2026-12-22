import { MODES, REGIONS, key, isCorrect, lookup, quizSet, routePuzzle, routeState, emptyStats, record, tally, score } from './engine.js';
const main=document.querySelector('#main'),tabs=document.querySelector('#tabs');
const STATS_KEY='vorld.stats.v1';
const icons={
  flag:'<path d="M5 21V4m0 1c5-5 8 4 14-1v11c-6 5-9-4-14 1"/>',
  pin:'<path d="M19 10c0 4.5-7 10-7 10s-7-5.5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  way:'<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h10a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h10"/>',
  stats:'<path d="M4 20V4m0 16h16M8 16v-3m4 3V9m4 7V6"/>',
  arrow:'<path d="M4 12h14m-6-6 6 6-6 6"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  back:'<path d="M20 12H6m6-6-6 6 6 6"/>',
};
function icon(k){return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]||icons.map}</svg>`;}
const escape = value => String(value??'').replace(/[&<>"']/g, x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const number=n=>n.toLocaleString('en');
let storageAvailable=true;
function loadStats(){try{const s=JSON.parse(localStorage.getItem(STATS_KEY));if(s&&s.quizzes&&s.routes&&Number.isFinite(s.runs))return s;}catch{}return emptyStats();}
let stats=loadStats();
function save(){try{localStorage.setItem(STATS_KEY,JSON.stringify(stats));}catch{storageAvailable=false;}}
const [countries,world,flags]=await Promise.all(['countries.json','world.json','flags.json'].map(async f=>{
  const r=await fetch(f);if(!r.ok)throw new Error(f);return r.json();
})).catch(()=>[null,null,null]);
if(!countries){main.innerHTML='<section class="panel load-error"><h1>Could not open the atlas</h1><p>Reload the page and try again.</p><button onclick="location.reload()">Reload Vorld</button></section>';throw new Error('Vorld atlas assets could not load');}
const byId=new Map(countries.map(c=>[c.id,c])), graph=new Map(countries.map(c=>[c.id,c.borders]));
const searches={country:lookup(countries,false),capital:lookup(countries,true)};
const modeOf=id=>MODES.find(m=>m.id===id);
const sections=[['practice','Practice','flag'],['routes','Border routes','way'],['stats','Stats','stats']];
const allRoutes=['practice','routes','stats','about'];
const regionOptions=(selected,route=false)=>REGIONS.filter(r=>!route||r!=='Oceania').map(r=>`<option ${r===selected?'selected':''}>${r}</option>`).join('');
const settings={ region:'World', gap:'standard', routeRegion:'World' };
const WORLD_VIEW=[-183,-85,366,148];
let quiz=null, route=null, demoUsed=new Set(), filter='', sort='name', openCard=null, pageLimit=24, prevQuestions=[], lastPair='';
const baseMarkup=Object.entries(world).map(([id,d])=>`<path data-shape="${id}" d="${d}"/>`).join('');
const gridMarkup=[...Array.from({length:11},(_,i)=>`M${i*30-150},-85V63`),...Array.from({length:5},(_,i)=>`M-183,${i*30-60}H183`)].join('');
function boxFor(ids,kind){
  if(!ids.length)return WORLD_VIEW;
  const rows=ids.map(id=>byId.get(id));
  const boxes=rows.map(c=>kind==='quiz'?c.box:[c.mark[0]-4,c.mark[1]-3,c.mark[0]+4,c.mark[1]+3]);
  let x1=Math.min(...boxes.map(b=>b[0])),y1=Math.min(...boxes.map(b=>b[1])),x2=Math.max(...boxes.map(b=>b[2])),y2=Math.max(...boxes.map(b=>b[3]));
  const mx=(x1+x2)/2,my=(y1+y2)/2;
  let w=Math.min(366,Math.max(kind==='quiz'?32:26,(x2-x1)*1.45,(y2-y1)*2.15));
  let h=Math.min(151,Math.max(kind==='quiz'?16:14,(y2-y1)*1.55,w*.52));
  if(w>315)return WORLD_VIEW;
  return [Math.max(-183,Math.min(183-w,mx-w/2)),Math.max(-89,Math.min(65-h,my-h/2)),w,h];
}
function svgMap({view=WORLD_VIEW,colors={},aria='World atlas',kind='atlas',trace=[],silhouettes=false}={}){
  const [x,y,w,h]=view;
  const framed=kind==='hero'?'hero-atlas':'atlas-svg';
  const line=trace.length?`<polyline class="trace" points="${trace.map(id=>byId.get(id).mark.join(',')).join(' ')}"/>`:'';
  const colored=Object.entries(colors).map(([id,state])=>`<path class="land-${state}" data-land="${id}" d="${world[id]}"/>`).join('');
  const dotSize=Math.max(.2,w*(kind==='quiz'?.012:.007));
  const dots=Object.entries(colors).map(([id,state])=>{
    const c=byId.get(id);
    if(kind==='quiz'&&(c.box[2]-c.box[0])*95>=w)return '';
    return `<circle class="land-${state} map-halo" cx="${c.mark[0]}" cy="${c.mark[1]}" r="${dotSize}" data-mark="${id}"/>`;
  }).join('');
  return `<svg class="${framed}" viewBox="${[x,y,w,h].join(' ')}" role="img" aria-label="${escape(aria)}" xmlns="http://www.w3.org/2000/svg"><g class="atlas-grid"><path d="${gridMarkup}"/></g>${silhouettes?'':`<g class="base-land">${baseMarkup}</g>`}<g class="colored-land">${colored}${line}${dots}</g></svg>`;
}
function heading(h,kicker,description){return `<div class="page-head"><p class="eyebrow">${kicker}</p><h1>${h}</h1><p class="deck">${description}</p></div>`;}
function statusLocal(){return storageAvailable?'Stats stay in this browser. They are not sent to a server.':'Browser storage is unavailable. Your stats last only until you close or reload this page.';}
function card(m){return `<button class="drill" data-action="start-quiz" data-mode="${m.id}"><span class="card-icon">${icon(m.icon)}</span><span class="card-text"><strong>${m.title}</strong><span>${m.description}</span></span><span class="card-end"><span>${m.tag}</span>${icon('arrow')}</span></button>`;}
function home(){
 return `<section class="hero"><div class="hero-copy"><div class="eyebrow"><span class="dash"></span> THE GEOGRAPHY PRACTICE ATLAS</div><h1>Know your<br> <em>Vorld.</em></h1><p>Recognize the flag. Name the capital. Find the way across.</p><div class="hero-chips"><span>195 countries</span><span>10 per round</span><span>Typed answers only</span></div></div><div class="hero-map" aria-hidden="true"><span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>${svgMap({kind:'hero',colors:{BRA:'hero',NGA:'hero',JPN:'hero',ISL:'hero',AUS:'hero'}})}<div class="atlas-caption"><span>PLATE 01 &nbsp; / &nbsp; WORLD</span><span>180° W &nbsp;&nbsp; 180° E</span></div></div></section>
 <section class="exercise"><div class="section-head"><div><p class="eyebrow">01 / QUICK STUDY</p><h2>Practice rounds</h2></div><label class="select-label">Region <select id="region" aria-label="Quiz region">${regionOptions(settings.region)}</select></label></div>
 <div class="drills">${MODES.map(card).join('')}</div></section>`;
}
function backButton(hash,label){return `<a class="back" href="${hash}">${icon('back')} ${label}</a>`;}
function answerForm(kind,placeholder,button){
 const label=kind==='capital'?'Capital name':'Country name';
 return `<form class="answer" id="answer-form"><label for="answer">${label}</label><div class="answer-row"><input type="text" maxlength="100" id="answer" placeholder="${placeholder}" enterkeyhint="go" autocomplete="off" autocapitalize="words" spellcheck="false" required><button type="submit" class="primary">${button}${icon('arrow')}</button></div></form>`;
}
function quizUI(){
 const m=modeOf(quiz.mode), idx=quiz.answers.length;
 const turns=quiz.ids.map((id,i)=>`<span class="seg ${i<idx?(quiz.answers[i].correct?'right':'wrong'):i===idx?'current':''}" aria-hidden="true"></span>`).join('');
 if(idx===10&&!quiz.feedback){const right=quiz.answers.filter(a=>a.correct).length;return `<div class="play-wrap">${backButton('#practice','All practice rounds')}<section class="panel results"><p class="eyebrow">ROUND COMPLETE / ${m.title.toUpperCase()}</p><h1 tabindex="-1">${right}<small> / 10</small></h1><p>${right===10?'A clean sweep.':right>=7?'Good round.':'Every round fills in a little more of the atlas.'} ${storageAvailable?'Your results are saved in Stats.':''}</p><div class="bar scorebar" aria-label="${right} correct out of 10">${turns}</div><div class="result-actions"><button class="primary" data-action="start-quiz" data-mode="${m.id}">Play another round ${icon('arrow')}</button><a class="secondary" href="#stats">View stats</a></div></section><div class="panel review"><h2>Review answers</h2>${quiz.answers.map(({id,correct,t})=>{const c=byId.get(id);return `<div class="review-row"><span class="result-mark ${correct?'good':'bad'}" aria-label="${correct?'Correct':'Incorrect'}">${correct?'✓':'×'}</span><div><b>${escape(c.name)}</b>${m.answer==='capital'?`<small>${escape(c.capitals.join(' / '))}</small>`:''}</div>${correct?'':`<small>${t?`You typed: ${escape(t)}`:'Skipped'}</small>`}</div>`;}).join('')}</div></div>`;}
 const selectedIdx=quiz.feedback?idx-1:idx;
 const c=byId.get(quiz.ids[selectedIdx]);
 const feedback=quiz.feedback?quiz.answers.at(-1):null;
 const correctAnswer=m.answer==='capital'?c.capitals.join(' / '):c.name;
 const questionBox=m.type==='flag'? `<div class="figure flag-figure"><span class="figure-index">FIG. ${String(selectedIdx+1).padStart(2,'0')}</span><img class="flag-image" src="${flags[c.id]}" alt="Flag to identify" decoding="async"></div>`:m.type==='map'? `<div class="figure map-figure">${svgMap({view:quiz.world?WORLD_VIEW:boxFor([c.id],'quiz'),colors:{[c.id]:'target'},aria:'Unlabeled map with the question country highlighted',kind:'quiz'})}<button class="map-toggle" type="button" data-action="quiz-map" aria-pressed="${quiz.world}">${quiz.world?'Zoom in':'World view'}</button></div>`:`<div class="figure name-figure"><span class="eyebrow">COUNTRY NAME</span><strong>${escape(c.name)}</strong></div>`;
 return `<div class="play-wrap">${backButton('#practice','All practice rounds')}<section class="panel quiz-card"><div class="play-head"><span class="pill">${icon(m.icon)} ${m.title}</span><span class="mono">${String(selectedIdx+1).padStart(2,'0')} <i>/</i> 10</span></div><div class="bar" role="progressbar" aria-label="Questions answered" aria-valuenow="${idx}" aria-valuemin="0" aria-valuemax="10">${turns}</div><h1>${m.prompt}</h1>${questionBox}
  ${feedback?`<div class="feedback ${feedback.correct?'good':'bad'}" role="status"><div><b>${feedback.correct?'Correct!':feedback.t?'Not quite.':'Answer revealed.'}</b><span>${escape(correctAnswer)}${m.answer==='capital'?` · ${escape(c.name)}`:''}</span>${m.answer==='capital'&&c.note?`<small>${escape(c.note)}</small>`:''}</div><button class="primary" data-action="next-question">${idx===10?'See results':'Next'} ${icon('arrow')}</button></div>`:`${answerForm(m.answer,m.answer==='capital'?'Type the capital':'Type the country','Check')}<div class="under-answer"><small>Accents and punctuation are optional.</small><button class="text-button" type="button" data-action="skip-question">Skip question</button></div>`}</section></div>`;
}
function routeUI(){
 if(!route){return `${heading('Border routes','02 / LAND-BORDER PUZZLES','Two places, one land route. Can you name the countries in between?')}
 <section class="panel route-intro"><div><h2>Choose a route</h2><p>Type full names in any order. A country you try stays visible even if it does not connect. No sea crossings.</p></div><div class="route-settings"><label class="select-label">Region <select id="route-region" aria-label="Route region">${regionOptions(settings.routeRegion,true)}</select></label><label class="select-label">Length <select id="route-gap" aria-label="Route length"><option value="short" ${settings.gap==='short'?'selected':''}>Short</option><option value="standard" ${settings.gap==='standard'?'selected':''}>Standard</option><option value="long" ${settings.gap==='long'?'selected':''}>Long</option></select></label></div><div class="route-cards"><button class="drill" data-action="start-route" data-mode="country"><span class="card-icon">${icon('way')}</span><span class="card-text"><strong>Country routes</strong><span>Type country names to cross borders.</span></span><span class="card-end">${icon('arrow')}</span></button><button class="drill" data-action="start-route" data-mode="capital"><span class="card-icon">${icon('pin')}</span><span class="card-text"><strong>Capital routes</strong><span>Same borders. Type the capital of each country instead.</span></span><span class="card-end">${icon('arrow')}</span></button></div></section>
 <div class="route-intro-map" aria-hidden="true">${svgMap({kind:'hero',colors:{PRT:'start',ESP:'path',FRA:'path',DEU:'goal'},view:boxFor(['PRT','DEU'],'route')})}</div>`;}
 const {start,goal,kind,guesses,chosenRegion,subset}=route;
 const track=routeState(graph,start,goal,guesses,subset);
 const won=track.path.length>0;
 const resultPath=route.revealed?track.best:won?track.path:[];
 const colors={[start]:'start',[goal]:'goal',...Object.fromEntries(track.status)};
 if(route.revealed)for(const id of resultPath.slice(1,-1))colors[id]='path';
 const modeName=kind==='capital'?'Capital routes':'Country routes';
 const showName=id=>kind==='capital'?byId.get(id).capitals[0]:byId.get(id).name;
 const fit=route.camera==='world'?WORLD_VIEW:boxFor([start,goal,...Object.keys(colors)],'route');
 const views=[fit[0]+fit[2]*(1-route.zoom)/2,fit[1]+fit[3]*(1-route.zoom)/2,fit[2]*route.zoom,fit[3]*route.zoom];
 const pathText= resultPath.map(id=>escape(showName(id))).join(' <span aria-hidden="true">→</span> ');
 return `<div class="route-wrap"><button class="back" type="button" data-action="route-menu">${icon('back')} Route modes</button><section class="panel route-play"><div class="play-head"><span class="pill">${icon(kind==='capital'?'pin':'way')} ${modeName}</span><span class="mono">${escape(chosenRegion.toUpperCase())} / LAND ONLY</span></div>
 <div class="endpoints"><div><span class="eyebrow start-key"><i></i> START</span><strong>${escape(showName(start))}</strong>${kind==='capital'?`<small>${escape(byId.get(start).name)}</small>`:''}</div><div class="between">${icon('arrow')}</div><div><span class="eyebrow goal-key"><i></i> GOAL</span><strong>${escape(showName(goal))}</strong>${kind==='capital'?`<small>${escape(byId.get(goal).name)}</small>`:''}</div></div>
 <div class="figure route-figure">${svgMap({view:views,colors,aria:'Land-border map showing start, goal, and guesses',trace:resultPath,silhouettes:!route.borders})}</div>
 ${won||route.revealed?`<div class="route-result ${won?'good':''}" role="status"><b>${won?'Route connected!':'Shortest route'}</b><p>${pathText}</p>${won?`<small>${guesses.length===track.best.length-2?'Perfect. ':''}${guesses.length} ${guesses.length===1?'guess':'guesses'} · ${track.path.length-2} on your path · ${track.best.length-2} minimum</small>`:''}<button class="primary" data-action="start-route" data-mode="${kind}">New route ${icon('arrow')}</button></div>`:
 `<div class="route-meta"><span><b>${track.best.length-2}</b> minimum countries between</span><span><b>${guesses.length}</b> ${guesses.length===1?'guess':'guesses'}</span></div>${answerForm(kind,kind==='capital'?'Type a capital':'Type a country','Guess')}<div class="under-answer"><small>Enter guesses in any order.</small>${route.confirm?'<div class="confirm-line"><button class="text-button" data-action="reveal-now">Yes, reveal</button><button class="text-button" data-action="cancel-reveal">Cancel</button></div>':'<button class="text-button" data-action="reveal-route">Reveal route</button>'}</div><div class="route-message" id="route-message" role="status">${route.message||''}</div>`}
  <div class="map-toolbar"><div class="legend"><span><i class="start"></i>Start</span><span><i class="goal"></i>Goal</span><span><i class="path"></i>On route</span><span><i class="detour"></i>Detour</span><span><i class="off"></i>Not connected</span></div><div class="route-camera" aria-label="Map controls"><button class="map-toggle zoom" data-action="route-zoom" data-mode="in" aria-label="Zoom in" ${route.zoom<=.55?'disabled':''}>+</button><button class="map-toggle zoom" data-action="route-zoom" data-mode="out" aria-label="Zoom out" ${route.zoom>=1.85?'disabled':''}>−</button><button class="map-toggle" data-action="route-camera" data-mode="world" aria-pressed="${route.camera==='world'}">World</button><button class="map-toggle" data-action="route-borders" aria-pressed="${route.borders}">Borders</button></div></div>
 ${guesses.length?`<div class="guesses"><h2>Your guesses</h2><div>${[...guesses].reverse().map(id=>{const status=track.status.get(id);return `<span class="guess ${status}"><i></i>${escape(showName(id))}${kind==='capital'?` <small>· ${escape(byId.get(id).name)}</small>`:''}<span class="screen-reader">, ${status==='off'?'not connected':status==='detour'?'detour':'on route'}</span></span>`;}).join('')}</div></div>`:''}</section></div>`;
}
function percentage(cell){const v=score(cell);return v===null?`<span class="no-attempts">Not tried</span>`:`<span class="pct ${v>=75?'good':v>=50?'fair':'bad'}">${v}%</span><span class="sample">${cell.right}/${cell.total}</span>`;}
function statRows(){
 const query=key(filter);
 const data=countries.filter(c=>!query||c.countryAnswers.some(alias=>key(alias).includes(query))).map(c=>({c,cells:stats.quizzes[c.id]||{},all:tally(Object.values(stats.quizzes[c.id]||{}))}));
 data.sort((a,b)=>sort==='weak'?(score(a.all)??101)-(score(b.all)??101)||b.all.total-a.all.total||a.c.name.localeCompare(b.c.name):sort==='recent'?b.all.total-a.all.total||a.c.name.localeCompare(b.c.name):a.c.name.localeCompare(b.c.name));
 return `<span class="stat-count" role="status">${number(data.length)} ${data.length===1?'country':'countries'}</span><div class="country-rows">${data.slice(0,pageLimit).map(({c,cells,all})=>`<div class="country-stat"><button class="country-line" data-action="stat-details" data-mode="${c.id}" aria-expanded="${openCard===c.id}" aria-controls="stat-${c.id}"><span class="country-id">${escape(c.name)}</span><span class="rating">${percentage(all)}</span><span class="chev" aria-hidden="true">${openCard===c.id?'−':'+'}</span></button><div id="stat-${c.id}" class="stat-detail" ${openCard!==c.id?'hidden':''}>${openCard===c.id?MODES.map(m=>`<div><span>${m.title}</span><span>${percentage(cells[m.id])}</span></div>`).join(''):''}</div></div>`).join('')||'<div class="stats-empty">No countries match. Try another name.</div>'}</div>${data.length>pageLimit?'<button class="secondary more" data-action="show-more">Show more countries</button>':''}`;
}
function statsUI(){
 const values=Object.values(stats.quizzes), global=tally(values.flatMap(c=>Object.values(c))), touched=values.length;
 const wins=stats.routes.country.won+stats.routes.capital.won;
 return `${heading('Your atlas','03 / PROGRESS','See which places you know and what to practice next.')}
 <div class="medals"><div><span>ACCURACY</span><strong>${score(global)===null?'—':`${score(global)}%`}</strong><small>${global.total?`${number(global.right)} of ${number(global.total)} answers right`:'No answers yet'}</small></div><div><span>COUNTRIES TRIED</span><strong>${number(touched)}<sup> / 195</sup></strong><small>${number(stats.runs)} completed quiz ${stats.runs===1?'round':'rounds'}</small></div><div><span>ROUTES SOLVED</span><strong>${number(wins)}</strong><small>${stats.routes.country.won} country · ${stats.routes.capital.won} capital</small></div></div>
 <section class="panel stat-panel"><div class="section-head"><div><p class="eyebrow">COUNTRY BY COUNTRY</p><h2>What you know</h2></div></div><p class="stats-note">Percentages are your observed hit rates, not predicted odds. Open a country to see flags, maps, and capitals by question type.</p><div class="stats-controls"><label class="select-label"><span>Find a country</span><input id="stats-filter" aria-label="Find a country" type="search" placeholder="Country name" autocomplete="off" value="${escape(filter)}"></label><label class="select-label">Sort <select id="stats-sort"><option value="name" ${sort==='name'?'selected':''}>A to Z</option><option value="weak" ${sort==='weak'?'selected':''}>Lowest accuracy</option><option value="recent" ${sort==='recent'?'selected':''}>Most attempted</option></select></label></div><div id="stats-list">${statRows()}</div></section><p class="storage-note">${statusLocal()} Skipped questions count as misses. No cross-device sync.</p>`;
}
function about(){return `${heading('Data &amp; rules','FIELD NOTES','What the atlas covers and how it scores your play.')}
 <div class="panel info"><h2>Practice rounds</h2><p>Each round has 10 different countries. Type a full country or capital name and press Enter or Check. Accents, punctuation and spacing do not matter. Common English and German country names are accepted, plus common variants of capital names. Where a country has more than one recognized capital, Vorld lists the accepted answers after the question.</p><h2>Border routes</h2><p>Inspired by <a href="https://travle.earth/">Travle</a>. Type guesses in any order. Green means your guess is connected to the start and on a shortest route (or on your finished path). Amber means it connects but takes a detour. Gray means it does not yet connect to the start. All valid guesses stay on the map. The route map starts as silhouettes, and you can toggle the background outlines with Borders. You can win with a longer path. In a regional puzzle, the whole route must stay in the chosen region. Capital mode uses the same country borders; type capitals, not countries.</p><h2>Country coverage</h2><p>The quiz set uses the 193 UN members plus the Holy See and the State of Palestine, a study convention, not a claim about disputed status. Routes use selected land borders within that set, with no bridges or ferries across seas and no routes through separately listed dependencies. Integral French Guiana is counted as France. The map is simplified for play; its boundaries and the game's links are not travel or legal advice.</p><h2>Data credits</h2><ul><li>Names, capitals and the base border graph: <a href="https://github.com/mledoze/countries">mledoze/countries</a>, adapted under <a href="DATA-LICENSE.md">ODbL 1.0</a>. <a href="countries.json">Download Vorld's country data</a>.</li><li>Map geometry: <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>, public domain, simplified for display.</li><li>Flag graphics: <a href="https://github.com/lipis/flag-icons">flag-icons</a>, <a href="FLAG-LICENSE.txt">MIT</a>.</li><li>Country-set reference: UN <a href="https://www.un.org/en/about-us/member-states">member states</a> and <a href="https://www.un.org/en/about-us/non-member-states">non-member observer states</a>.</li></ul><h2>Stats</h2><p>${statusLocal()} A percentage is correct answers divided by attempts for a country and a question type. "Not tried" means there is no sample. Route wins have their own separate count.</p></div>`;}
function locationType(){const k=location.hash.slice(1);return k.startsWith('quiz-')&&modeOf(k.slice(5))?'quiz':allRoutes.includes(k)?k:'practice';}
function paint(){
 const view=locationType();
 const active=view==='quiz'?'practice':view;
 tabs.innerHTML=sections.map(([id,title,i])=>`<a class="tab ${id===active?'active':''}" href="#${id}" ${id===active?'aria-current="page"':''}>${icon(i)}<span>${title}</span></a>`).join('');
 if(view==='quiz'){
  const id=location.hash.slice(6);
  if(!quiz||quiz.mode!==id)beginQuiz(id,false);
 }
 main.innerHTML=view==='quiz'?quizUI():view==='routes'?routeUI():view==='stats'?statsUI():view==='about'?about():home();
}
function beginQuiz(id, navigate=true){quiz={mode:id,ids:quizSet(countries,settings.region,prevQuestions),answers:[],feedback:false,world:false};prevQuestions=quiz.ids;if(navigate){const hash='#quiz-'+id;if(location.hash===hash){paint();scrollTo(0,0);focusPrimary();}else location.hash=hash;}}
function focusPrimary(){if(matchMedia('(pointer:fine)').matches)document.querySelector('#answer')?.focus({preventScroll:true});}
function answerQuiz(text){if(!quiz||quiz.feedback||quiz.answers.length>=10)return;const m=modeOf(quiz.mode),id=quiz.ids[quiz.answers.length];const correct=!!text&&isCorrect(byId.get(id),m,text);quiz.answers.push({id,correct,t:text});quiz.feedback=true;record(stats,id,m.id,correct);if(quiz.answers.length===10)stats.runs++;save();paint();document.querySelector('[data-action="next-question"]')?.focus({preventScroll:true});}
function startRoute(kind){
 const chosenRegion=settings.routeRegion, subset=chosenRegion==='World'?undefined:new Set(countries.filter(c=>c.region===chosenRegion).map(c=>c.id));
 const demo=chosenRegion==='World'&&settings.gap==='standard'&&!demoUsed.has(kind);
 const pair=demo?(kind==='capital'?['NOR','ITA']:['PRT','DEU']):routePuzzle(countries,graph,chosenRegion,settings.gap,lastPair,kind==='capital');
 if(!pair)return;
 if(demo)demoUsed.add(kind);lastPair=[...pair].sort().join('|');
 route={kind,start:pair[0],goal:pair[1],guesses:[],camera:'guesses',zoom:1,borders:false,message:'',revealed:false,confirm:false,chosenRegion,subset};paint();scrollTo(0,0);focusPrimary();
}
function routeAnswer(text){
 if(!route||route.revealed)return;
 const message=document.querySelector('#route-message');
 const candidates=searches[route.kind].get(key(text));
 if(!candidates){message.textContent=`That ${route.kind==='capital'?'capital':'country'} is not in Vorld's atlas. Check the full name.`;return;}
 if(candidates.size>1){message.textContent='That name matches more than one place. Try a more specific full name.';return;}
 const id=[...candidates][0];
 if(id===route.start||id===route.goal){message.textContent='That place is already a route endpoint.';return;}
 if(route.guesses.includes(id)){message.textContent='Already marked on the map.';return;}
 route.guesses.push(id);route.camera='guesses';route.zoom=1;route.confirm=false;
 const state=routeState(graph,route.start,route.goal,route.guesses,route.subset);
 const c=byId.get(id), name=route.kind==='capital'?`${c.capitals[0]} (${c.name})`:c.name;
 route.message=`<b>${escape(name)}</b> ${state.status.get(id)==='off'?'is marked in gray, but does not connect to your route yet.':state.status.get(id)==='detour'?'connects to the start, but adds a detour.':'connects to the start and is on a shortest route.'}`;
 if(state.path.length){const s=stats.routes[route.kind];s.won++;if(route.guesses.length===state.best.length-2)s.perfect++;save();}
 paint();if(state.path.length)document.querySelector('.route-result button')?.focus({preventScroll:true});else document.querySelector('#answer')?.focus({preventScroll:true});
}
function updateStatsList(){document.querySelector('#stats-list').innerHTML=statRows();}
main.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]');if(!b)return;
 const m=b.dataset.mode;
 switch(b.dataset.action){
 case 'start-quiz':beginQuiz(m);break;
 case 'skip-question':answerQuiz('');break;
 case 'next-question':quiz.feedback=false;quiz.world=false;paint();focusPrimary();if(quiz.answers.length===10){scrollTo(0,0);document.querySelector('.results h1')?.focus({preventScroll:true});}break;
 case 'quiz-map':quiz.world=!quiz.world;paint();document.querySelector('[data-action="quiz-map"]')?.focus({preventScroll:true});break;
 case 'start-route':startRoute(m);break;
 case 'route-menu':route=null;paint();scrollTo(0,0);break;
 case 'route-camera':route.camera=route.camera===m?'guesses':m;route.zoom=1;paint();document.querySelector(`[data-action="route-camera"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'route-borders':route.borders=!route.borders;paint();document.querySelector('[data-action="route-borders"]')?.focus({preventScroll:true});break;
 case 'route-zoom':route.zoom=Math.min(1.85,Math.max(.55,route.zoom*(m==='in'?.8:1.25)));paint();document.querySelector(`[data-action="route-zoom"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'reveal-route':route.confirm=true;paint();document.querySelector('[data-action="reveal-now"]')?.focus({preventScroll:true});break;
 case 'cancel-reveal':route.confirm=false;paint();document.querySelector('[data-action="reveal-route"]')?.focus({preventScroll:true});break;
 case 'reveal-now':route.revealed=true;route.camera='guesses';route.zoom=1;paint();document.querySelector('.route-result button')?.focus({preventScroll:true});break;
 case 'stat-details':openCard=openCard===m?null:m;updateStatsList();document.querySelector(`[data-action="stat-details"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'show-more':{const oldLimit=pageLimit;pageLimit+=30;updateStatsList();document.querySelectorAll('.country-line')[oldLimit]?.focus({preventScroll:true});break;}
 }
});
main.addEventListener('submit',e=>{if(e.target.id!=='answer-form')return;e.preventDefault();const input=document.querySelector('#answer');const text=input.value.trim();if(!text)return;if(locationType()==='quiz')answerQuiz(text);else if(locationType()==='routes')routeAnswer(text);});
main.addEventListener('change',e=>{
 const target=e.target;
 if(target.id==='region')settings.region=target.value;
 if(target.id==='route-region')settings.routeRegion=target.value;
 if(target.id==='route-gap')settings.gap=target.value;
 if(target.id==='stats-sort'){sort=target.value;pageLimit=24;updateStatsList();}
});
main.addEventListener('input',e=>{if(e.target.id==='stats-filter'){filter=e.target.value;pageLimit=24;updateStatsList();}});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();main.focus();main.scrollIntoView();});
window.addEventListener('hashchange',()=>{paint();scrollTo(0,0);if(locationType()==='quiz')focusPrimary();else main.focus({preventScroll:true});});
paint();
