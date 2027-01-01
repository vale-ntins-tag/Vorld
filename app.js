import { lang, de, setLang, t, countryName, capitalNames, countryNote, withGermanAliases, germanAbout } from './locale.js?v=vorld-cloud-4';
import { MODES, REGIONS, key, isCorrect, lookup, quizSet, routePuzzle, routeState, emptyStats, record, tally, score } from './engine.js?v=adaptive-1';
import { makeSync } from './sync.js?v=vorld-cloud-1';
const main=document.querySelector('#main'),tabs=document.querySelector('#tabs');
const STATS_KEY='vorld.stats.v1';
const switcher=document.querySelector('#site-language');
const ariaNodes=[...document.querySelectorAll('.brand[aria-label], #tabs[aria-label]')].map(el=>[el,el.getAttribute('aria-label')]);
function paintChrome(){
 document.documentElement.lang=lang();
 document.title=t('Vorld | The geography practice atlas');
 for(const el of document.querySelectorAll('[data-copy]'))el.textContent=t(el.dataset.copy.replace(' & ', ' &amp; ')).replaceAll('&amp;','&');
 for(const [el,label] of ariaNodes)el.setAttribute('aria-label',t(label));
 switcher.value=lang();
 switcher.setAttribute('aria-label',de()?'Sprache der Website':'Website language');
 document.querySelector('meta[name=description]').content=t('Vorld is a typing-first geography trainer for flags, maps, capitals, and land-border puzzles.');
}
let repaint=()=>{};
switcher.addEventListener('change',()=>{
 const draft=document.querySelector('#answer')?.value;
 setLang(switcher.value); paintChrome(); repaint();
 if(draft&&document.querySelector('#answer'))document.querySelector('#answer').value=draft;
});
paintChrome();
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
const number=n=>n.toLocaleString(lang());
let storageAvailable=true;
function loadStats(){try{const s=JSON.parse(localStorage.getItem(STATS_KEY));if(s&&s.quizzes&&s.routes&&Number.isFinite(s.runs))return s;}catch{}return emptyStats();}
let stats=loadStats();
function save(){if(sync.change(stats))return;try{localStorage.setItem(STATS_KEY,JSON.stringify(stats));}catch{storageAvailable=false;}}
const sync=makeSync({storage:()=>localStorage,getGuest:loadStats,
 setStats:next=>{stats=next;if(locationType()==='stats'&&main.querySelector('.medals'))paintStatsValues();},
 onStatus:()=>updateSyncUI(),onStorageError:()=>{storageAvailable=false;}});
const [sourceCountries,world,flags]=await Promise.all(['countries.json','world.json','flags.json'].map(async f=>{
  const r=await fetch(f);if(!r.ok)throw new Error(f);return r.json();
})).catch(()=>[null,null,null]);
if(!sourceCountries){main.innerHTML=`<section class="panel load-error"><h1>${t("Could not open the atlas")}</h1><p>${t("Reload the page and try again.")}</p><button onclick="location.reload()">${t("Reload Vorld")}</button></section>`;throw new Error('Vorld atlas assets could not load');}
const countries=sourceCountries.map(withGermanAliases);
const byId=new Map(countries.map(c=>[c.id,c])), graph=new Map(countries.map(c=>[c.id,c.borders]));
const searches={country:lookup(countries,false),capital:lookup(countries,true)};
const modeOf=id=>MODES.find(m=>m.id===id);
const sections=[['practice','Practice','flag'],['routes','Border routes','way'],['stats','Stats','stats']];
const allRoutes=['practice','routes','stats','about'];
const regionOptions=(selected,route=false)=>REGIONS.filter(r=>!route||r!=='Oceania').map(r=>`<option value="${r}" ${r===selected?'selected':''}>${t(r)}</option>`).join('');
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
function svgMap({view=WORLD_VIEW,colors={},aria=t("World atlas"),kind='atlas',trace=[],silhouettes=false}={}){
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
function statusLocal(){if(sync.name)return t("Vorld syncs your stats to your cloud profile. Language and in-progress rounds stay on this device.");return storageAvailable?t("Stats stay in this browser. They are not sent to a server."):t("Browser storage is unavailable. Your stats last only until you close or reload this page.");}
function card(m){return `<button class="drill" data-action="start-quiz" data-mode="${m.id}"><span class="card-icon">${icon(m.icon)}</span><span class="card-text"><strong>${t(m.title)}</strong><span>${t(m.description)}</span></span><span class="card-end"><span>${m.tag}</span>${icon('arrow')}</span></button>`;}
function home(){
 return `<section class="hero"><div class="hero-copy"><div class="eyebrow"><span class="dash"></span> ${t("THE GEOGRAPHY PRACTICE ATLAS")}</div><h1>${de()?"Entdecke die<br> <em>Welt.</em>":"Know your<br> <em>Vorld.</em>"}</h1><p>${t("Recognize the flag. Name the capital. Find the way across.")}</p><div class="hero-chips"><span>${t("195 countries")}</span><span>${t("10 per round")}</span><span>${t("Typed answers only")}</span></div></div><div class="hero-map" aria-hidden="true"><span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>${svgMap({kind:'hero',colors:{BRA:'hero',NGA:'hero',JPN:'hero',ISL:'hero',AUS:'hero'}})}<div class="atlas-caption"><span>${t("PLATE 01 &nbsp; / &nbsp; WORLD")}</span><span>180° W &nbsp;&nbsp; 180° E</span></div></div></section>
 <section class="exercise"><div class="section-head"><div><p class="eyebrow">${t("01 / QUICK STUDY")}</p><h2>${t("Practice rounds")}</h2></div><label class="select-label">Region <select id="region" aria-label="${t("Quiz region")}">${regionOptions(settings.region)}</select></label></div>
 <div class="drills">${MODES.map(card).join('')}</div><p class="stats-note">${t("Rounds adapt: countries you almost know come up most; ones you always get right, or always get wrong, only now and then.")}</p></section>`;
}
function backButton(hash,label){return `<a class="back" href="${hash}">${icon('back')} ${label}</a>`;}
function answerForm(kind,placeholder,button){
 const label=kind==='capital'?t("Capital name"):t("Country name");
 return `<form class="answer" id="answer-form"><label for="answer">${label}</label><div class="answer-row"><input type="text" maxlength="100" id="answer" placeholder="${placeholder}" enterkeyhint="go" autocomplete="off" autocapitalize="words" spellcheck="false" required><button type="submit" class="primary">${button}${icon('arrow')}</button></div></form>`;
}
function quizUI(){
 const m=modeOf(quiz.mode), idx=quiz.answers.length;
 const turns=quiz.ids.map((id,i)=>`<span class="seg ${i<idx?(quiz.answers[i].correct?'right':'wrong'):i===idx?'current':''}" aria-hidden="true"></span>`).join('');
 if(idx===10&&!quiz.feedback){const right=quiz.answers.filter(a=>a.correct).length;return `<div class="play-wrap">${backButton('#practice',t("All practice rounds"))}<section class="panel results"><p class="eyebrow">${t("ROUND COMPLETE / ")}${t(m.title).toLocaleUpperCase(lang())}</p><h1 tabindex="-1">${right}<small> / 10</small></h1><p>${right===10?t("A clean sweep."):right>=7?t("Good round."):t("Every round fills in a little more of the atlas.")} ${storageAvailable?t("Your results are saved in Stats."):''}</p><div class="bar scorebar" aria-label="${de() ? `${right} von 10 richtig` : `${right} correct out of 10`}">${turns}</div><div class="result-actions"><button class="primary" data-action="start-quiz" data-mode="${m.id}">${t("Play another round ")}${icon('arrow')}</button><a class="secondary" href="#stats">${t("View stats")}</a></div></section><div class="panel review"><h2>${t("Review answers")}</h2>${quiz.answers.map(({id,correct,t:typed})=>{const c=byId.get(id);return `<div class="review-row"><span class="result-mark ${correct?'good':'bad'}" aria-label="${correct?t("Correct"):t("Incorrect")}">${correct?'✓':'×'}</span><div><b>${escape(countryName(c))}</b>${m.answer==='capital'?`<small>${escape(capitalNames(c).join(' / '))}</small>`:''}</div>${correct?'':`<small>${typed?`${t("You typed: ")}${escape(typed)}`:t("Skipped")}</small>`}</div>`;}).join('')}</div></div>`;}
 const selectedIdx=quiz.feedback?idx-1:idx;
 const c=byId.get(quiz.ids[selectedIdx]);
 const feedback=quiz.feedback?quiz.answers.at(-1):null;
 const correctAnswer=m.answer==='capital'?capitalNames(c).join(' / '):countryName(c);
 const questionBox=m.type==='flag'? `<div class="figure flag-figure"><span class="figure-index">${t("FIG. ")}${String(selectedIdx+1).padStart(2,'0')}</span><img class="flag-image" src="${flags[c.id]}" alt="${t("Flag to identify")}" decoding="async"></div>`:m.type==='map'? `<div class="figure map-figure">${svgMap({view:quiz.world?WORLD_VIEW:boxFor([c.id],'quiz'),colors:{[c.id]:'target'},aria:t("Unlabeled map with the question country highlighted"),kind:'quiz'})}<button class="map-toggle" type="button" data-action="quiz-map" aria-pressed="${quiz.world}">${quiz.world?t("Zoom in"):t("World view")}</button></div>`:`<div class="figure name-figure"><span class="eyebrow">${t("COUNTRY NAME")}</span><strong>${escape(countryName(c))}</strong></div>`;
 return `<div class="play-wrap">${backButton('#practice',t("All practice rounds"))}<section class="panel quiz-card"><div class="play-head"><span class="pill">${icon(m.icon)} ${t(m.title)}</span><span class="mono">${String(selectedIdx+1).padStart(2,'0')} <i>/</i> 10</span></div><div class="bar" role="progressbar" aria-label="${t("Questions answered")}" aria-valuenow="${idx}" aria-valuemin="0" aria-valuemax="10">${turns}</div><h1>${t(m.prompt)}</h1>${questionBox}
  ${feedback?`<div class="feedback ${feedback.correct?'good':'bad'}" role="status"><div><b>${feedback.correct?t("Correct!"):feedback.t?t("Not quite."):t("Answer revealed.")}</b><span>${escape(correctAnswer)}${m.answer==='capital'?` · ${escape(countryName(c))}`:''}</span>${m.answer==='capital'&&c.note?`<small>${escape(countryNote(c))}</small>`:''}</div><button class="primary" data-action="next-question">${idx===10?t("See results"):t("Next")} ${icon('arrow')}</button></div>`:`${answerForm(m.answer,m.answer==='capital'?t("Type the capital"):t("Type the country"),t("Check"))}<div class="under-answer"><small>${t("Accents and punctuation are optional.")}</small><button class="text-button" type="button" data-action="skip-question">${t("Skip question")}</button></div>`}</section></div>`;
}
const routeGuessFeedback={
 start:'connects to the start.',
 goal:'connects to the goal.',
 off:'is marked in gray, but does not connect to either end yet.',
};
const routeGuessLabels={start:'connected to start',goal:'connected to goal',path:'on route',detour:'detour',off:'not connected'};
function routeMessage(){
 if(!route.message)return '';
 if(route.message.error)return escape(t(route.message.error));
 const {id,status}=route.message, c=byId.get(id);
 const name=route.kind==='capital'?`${capitalNames(c)[0]} (${countryName(c)})`:countryName(c);
 return `<b>${escape(name)}</b> ${t(routeGuessFeedback[status])}`;
}
const ZOOM_MIN=.25,ZOOM_MAX=1.85,TAP_SLOP=8;
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
function resetRouteView(){route.zoom=1;route.pan=[0,0];route.selected=null;}
function routeView([x,y,w,h]){
 return [x+w*(1-route.zoom)/2+route.pan[0],y+h*(1-route.zoom)/2+route.pan[1],w*route.zoom,h*route.zoom];
}
function selectMapPlace(id){
 route.selected=id;
 const popup=main.querySelector('.map-place'), text=popup.querySelector('.map-place-text');
 popup.hidden=!id;
 if(!id){text.replaceChildren();return;}
 const c=byId.get(id),name=document.createElement('strong'),capital=document.createElement('span');
 name.textContent=countryName(c);capital.textContent=capitalNames(c).join(' / ');
 text.replaceChildren(name,capital);
}
function bindRouteMap(){
 const svg=main.querySelector('.route-figure .atlas-svg');
 const fit=route.camera==='world'?WORLD_VIEW:boxFor([route.start,route.goal,...Array.from(svg.querySelectorAll('[data-land]'),el=>el.dataset.land)],'route');
 const zoomIn=main.querySelector('[data-action="route-zoom"][data-mode="in"]');
 const zoomOut=main.querySelector('[data-action="route-zoom"][data-mode="out"]');
 const pointers=new Map();
 let dragged=false, tapId=null, start=null;
 const point=e=>[e.clientX,e.clientY];
 const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 function move(from,to,factor=1){
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const inv=matrix.inverse();
  const a=new DOMPoint(...from).matrixTransform(inv), b=new DOMPoint(...to).matrixTransform(inv);
  const oldZoom=route.zoom;
  route.zoom=clamp(oldZoom*factor,ZOOM_MIN,ZOOM_MAX);
  const ratio=route.zoom/oldZoom, cx=fit[0]+fit[2]/2, cy=fit[1]+fit[3]/2;
  route.pan=[clamp(a.x+(cx+route.pan[0]-b.x)*ratio,-183,183)-cx,
             clamp(a.y+(cy+route.pan[1]-b.y)*ratio,-89,65)-cy];
  svg.setAttribute('viewBox',routeView(fit).join(' '));
  zoomIn.disabled=route.zoom<=ZOOM_MIN;zoomOut.disabled=route.zoom>=ZOOM_MAX;
 }
 svg.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2)return;
  const p=point(e);
  if(!pointers.size){
   start=p;dragged=false;
   // Unplayed countries remain a puzzle even with the optional borders visible.
   const hit=e.target.closest('[data-mark], [data-land]');
   tapId=hit?.dataset.mark??hit?.dataset.land??null;
  }else dragged=true;
  pointers.set(e.pointerId,p);svg.setPointerCapture(e.pointerId);
 });
 svg.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const before=[...pointers.values()],p=point(e);
  pointers.set(e.pointerId,p);
  if(!dragged&&gap(start,p)<TAP_SLOP)return;
  const from=dragged?before[0]:start;
  dragged=true;svg.classList.add('panning');
  if(pointers.size===1)move(from,p);
  else{
   const after=[...pointers.values()], distance=gap(...after);
   if(distance>0)move(mid(...before),mid(...after),gap(...before)/distance||1);
  }
 });
 function finish(e){
  if(!pointers.delete(e.pointerId)||pointers.size)return;
  svg.classList.remove('panning');
  if(e.type==='pointerup'&&!dragged&&gap(start,point(e))<TAP_SLOP)selectMapPlace(tapId);
 }
 for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,finish);
}
function routeUI(){
 if(!route){return `${heading(t("Border routes"),t("02 / LAND-BORDER PUZZLES"),t("Two places, one land route. Can you name the countries in between?"))}
 <section class="panel route-intro"><div><h2>${t("Choose a route")}</h2><p>${t("Type full names in any order. A country you try stays visible even if it does not connect. No sea crossings.")}</p></div><div class="route-settings"><label class="select-label">Region <select id="route-region" aria-label="${t("Route region")}">${regionOptions(settings.routeRegion,true)}</select></label><label class="select-label">${t("Length ")}<select id="route-gap" aria-label="${t("Route length")}"><option value="short" ${settings.gap==='short'?'selected':''}>${t("Short")}</option><option value="standard" ${settings.gap==='standard'?'selected':''}>Standard</option><option value="long" ${settings.gap==='long'?'selected':''}>${t("Long")}</option></select></label></div><div class="route-cards"><button class="drill" data-action="start-route" data-mode="country"><span class="card-icon">${icon('way')}</span><span class="card-text"><strong>${t("Country routes")}</strong><span>${t("Type country names to cross borders.")}</span></span><span class="card-end">${icon('arrow')}</span></button><button class="drill" data-action="start-route" data-mode="capital"><span class="card-icon">${icon('pin')}</span><span class="card-text"><strong>${t("Capital routes")}</strong><span>${t("Same borders. Type the capital of each country instead.")}</span></span><span class="card-end">${icon('arrow')}</span></button></div></section>
 <div class="route-intro-map" aria-hidden="true">${svgMap({kind:'hero',colors:{PRT:'start',ESP:'path',FRA:'path',DEU:'goal'},view:boxFor(['PRT','DEU'],'route')})}</div>`;}
 const {start,goal,kind,guesses,chosenRegion,subset}=route;
 const track=routeState(graph,start,goal,guesses,subset);
 const won=track.path.length>0;
 const resultPath=route.revealed?track.best:won?track.path:[];
 const colors={[start]:'start',[goal]:'goal',...Object.fromEntries(track.status)};
 if(route.revealed)for(const id of resultPath.slice(1,-1))colors[id]='path';
 const modeName=kind==='capital'?t("Capital routes"):t("Country routes");
 const showName=id=>kind==='capital'?capitalNames(byId.get(id))[0]:countryName(byId.get(id));
 const fit=route.camera==='world'?WORLD_VIEW:boxFor([start,goal,...Object.keys(colors)],'route');
 const views=routeView(fit);
 const pathList=resultPath.map(id=>{
  const c=byId.get(id);
  return `<li><span>${escape(countryName(c))}</span><small>${escape(capitalNames(c).join(' / '))}</small></li>`;
 }).join('');
 const selected=byId.get(route.selected);
 const info=selected?`<strong>${escape(countryName(selected))}</strong><span>${escape(capitalNames(selected).join(' / '))}</span>`:'';
 return `<div class="route-wrap"><button class="back" type="button" data-action="route-menu">${icon('back')}${t(" Route modes")}</button><section class="panel route-play"><div class="play-head"><span class="pill">${icon(kind==='capital'?'pin':'way')} ${modeName}</span><span class="mono">${escape(t(chosenRegion).toLocaleUpperCase(lang()))}${t(" / LAND ONLY")}</span></div>
 <div class="endpoints"><div><span class="eyebrow start-key"><i></i> START</span><strong>${escape(showName(start))}</strong>${kind==='capital'?`<small>${escape(countryName(byId.get(start)))}</small>`:''}</div><div class="between">${icon('arrow')}</div><div><span class="eyebrow goal-key"><i></i> ${t("GOAL")}</span><strong>${escape(showName(goal))}</strong>${kind==='capital'?`<small>${escape(countryName(byId.get(goal)))}</small>`:''}</div></div>
 <div class="figure route-figure">${svgMap({view:views,colors,aria:t("Land-border map showing start, goal, and guesses"),trace:resultPath,silhouettes:!route.borders})}<div class="map-place" ${selected?'':'hidden'}><div class="map-place-text" role="status">${info}</div><button type="button" data-action="close-map-place" aria-label="${t("Close country details")}">×</button></div></div>
 <p class="route-map-hint">${t("Drag to move. Tap a marked country for its capital.")}</p>
 ${won||route.revealed?`<div class="route-result ${won?'good':''}" role="status"><b>${won?t("Route connected!"):t("Shortest route")}</b><ol class="route-path">${pathList}</ol>${won?`<small>${guesses.length===track.best.length-2?t("Perfect. "):''}${de() ? `${guesses.length} ${guesses.length===1?'Tipp':'Tipps'} · ${track.path.length-2} auf deiner Route · mindestens ${track.best.length-2}` : `${guesses.length} ${guesses.length===1?'guess':'guesses'} · ${track.path.length-2} on your path · ${track.best.length-2} minimum`}</small>`:''}<button class="primary" data-action="start-route" data-mode="${kind}">${t("New route ")}${icon('arrow')}</button></div>`:
 `<div class="route-meta"><span><b>${track.best.length-2}</b> ${de()?'Länder dazwischen (Minimum)':'minimum countries between'}</span><span><b>${guesses.length}</b> ${de()?(guesses.length===1?'Tipp':'Tipps'):(guesses.length===1?'guess':'guesses')}</span></div>${answerForm(kind,kind==='capital'?t("Type a capital"):t("Type a country"),t("Guess"))}<div class="under-answer"><small>${t("Enter guesses in any order.")}</small>${route.confirm?`<div class="confirm-line"><button class="text-button" data-action="reveal-now">${t("Yes, reveal")}</button><button class="text-button" data-action="cancel-reveal">${t("Cancel")}</button></div>`:`<button class="text-button" data-action="reveal-route">${t("Reveal route")}</button>`}</div><div class="route-message" id="route-message" role="status">${routeMessage()}</div>`}
  <div class="map-toolbar"><div class="legend"><span><i class="start"></i>Start</span><span><i class="goal"></i>${t("Goal")}</span>${resultPath.length?`<span><i class="path"></i>${t("On route")}</span>`:''}${won?`<span><i class="detour"></i>${t("Detour")}</span>`:''}<span><i class="off"></i>${t("Not connected")}</span></div><div class="route-camera" aria-label="${t("Map controls")}"><button class="map-toggle zoom" data-action="route-zoom" data-mode="in" aria-label="${t("Zoom in")}" ${route.zoom<=ZOOM_MIN?'disabled':''}>+</button><button class="map-toggle zoom" data-action="route-zoom" data-mode="out" aria-label="${t("Zoom out")}" ${route.zoom>=ZOOM_MAX?'disabled':''}>−</button><button class="map-toggle" data-action="route-camera" data-mode="world" aria-pressed="${route.camera==='world'}">${t("World")}</button><button class="map-toggle" data-action="route-borders" aria-pressed="${route.borders}">${t("Borders")}</button></div></div>
 ${guesses.length?`<div class="guesses"><h2>${t("Your guesses")}</h2><div>${[...guesses].reverse().map(id=>{const status=colors[id];return `<span class="guess ${status}"><i></i>${escape(showName(id))}${kind==='capital'?` <small>· ${escape(countryName(byId.get(id)))}</small>`:''}<span class="screen-reader">, ${t(routeGuessLabels[status])}</span></span>`;}).join('')}</div></div>`:''}</section></div>`;
}
function percentage(cell){const v=score(cell);return v===null?`<span class="no-attempts">${t("Not tried")}</span>`:`<span class="pct ${v>=75?'good':v>=50?'fair':'bad'}">${v}%</span><span class="sample">${cell.right}/${cell.total}</span>`;}
function statRows(){
 const query=key(filter);
 const data=countries.filter(c=>!query||c.countryAnswers.some(alias=>key(alias).includes(query))).map(c=>({c,cells:stats.quizzes[c.id]||{},all:tally(Object.values(stats.quizzes[c.id]||{}))}));
 data.sort((a,b)=>sort==='weak'?(score(a.all)??101)-(score(b.all)??101)||b.all.total-a.all.total||countryName(a.c).localeCompare(countryName(b.c),lang()):sort==='recent'?b.all.total-a.all.total||countryName(a.c).localeCompare(countryName(b.c),lang()):countryName(a.c).localeCompare(countryName(b.c),lang()));
 return `<span class="stat-count" role="status">${number(data.length)} ${data.length===1?t("country"):t("countries")}</span><div class="country-rows">${data.slice(0,pageLimit).map(({c,cells,all})=>`<div class="country-stat"><button class="country-line" data-action="stat-details" data-mode="${c.id}" aria-expanded="${openCard===c.id}" aria-controls="stat-${c.id}"><span class="country-id">${escape(countryName(c))}</span><span class="rating">${percentage(all)}</span><span class="chev" aria-hidden="true">${openCard===c.id?'−':'+'}</span></button><div id="stat-${c.id}" class="stat-detail" ${openCard!==c.id?'hidden':''}>${openCard===c.id?MODES.map(m=>`<div><span>${t(m.title)}</span><span>${percentage(cells[m.id])}</span></div>`).join(''):''}</div></div>`).join('')||`<div class="stats-empty">${t("No countries match. Try another name.")}</div>`}</div>${data.length>pageLimit?`<button class="secondary more" data-action="show-more">${t("Show more countries")}</button>`:''}`;
}
function medals(){
 const values=Object.values(stats.quizzes), global=tally(values.flatMap(c=>Object.values(c))), touched=values.length;
 const wins=stats.routes.country.won+stats.routes.capital.won;
 return `<div class="medals"><div><span>${t("ACCURACY")}</span><strong>${score(global)===null?'—':`${score(global)}%`}</strong><small>${global.total?`${de() ? `${number(global.right)} von ${number(global.total)} richtig` : `${number(global.right)} of ${number(global.total)} answers right`}`:t("No answers yet")}</small></div><div><span>${t("COUNTRIES TRIED")}</span><strong>${number(touched)}<sup> / 195</sup></strong><small>${de() ? `${number(stats.runs)} ${stats.runs===1?'abgeschlossene Übungsrunde':'abgeschlossene Übungsrunden'}` : `${number(stats.runs)} completed quiz ${stats.runs===1?'round':'rounds'}`}</small></div><div><span>${t("ROUTES SOLVED")}</span><strong>${number(wins)}</strong><small>${stats.routes.country.won} ${de()?'Länder':'country'} · ${stats.routes.capital.won} ${de()?'Hauptstädte':'capital'}</small></div></div>
 `;}
function statsUI(){
 return `${heading(t("Your atlas"),t("03 / PROGRESS"),t("See which places you know and what to practice next."))}
 ${medals()}<section class="panel sync-panel" aria-labelledby="sync-title"><h2 id="sync-title">${t("Cloud sync")}</h2><div id="sync-box"></div><p id="sync-status" role="status"></p></section>
 <section class="panel stat-panel"><div class="section-head"><div><p class="eyebrow">${t("COUNTRY BY COUNTRY")}</p><h2>${t("What you know")}</h2></div></div><p class="stats-note">${t("Percentages are your observed hit rates, not predicted odds. Open a country to see flags, maps, and capitals by question type.")}</p><div class="stats-controls"><label class="select-label"><span>${t("Find a country")}</span><input id="stats-filter" aria-label="${t("Find a country")}" type="search" placeholder="${t("Country name")}" autocomplete="off" value="${escape(filter)}"></label><label class="select-label">${t("Sort ")}<select id="stats-sort"><option value="name" ${sort==='name'?'selected':''}>${t("A to Z")}</option><option value="weak" ${sort==='weak'?'selected':''}>${t("Lowest accuracy")}</option><option value="recent" ${sort==='recent'?'selected':''}>${t("Most attempted")}</option></select></label></div><div id="stats-list">${statRows()}</div></section><p class="storage-note">${statusLocal()}${t(" Skipped questions count as misses.")}</p>`;
}
function about(){if(de())return germanAbout(heading,statusLocal);return `${heading(t("Data &amp; rules"),t("FIELD NOTES"),t("What the atlas covers and how it scores your play."))}
 <div class="panel info"><h2>${t("Practice rounds")}</h2><p>Country choice adapts to your record in the current question type: most of a round is the countries you almost know, plus a couple you have not tried, two you usually get right, and now and then one you usually get wrong. Each round has 10 different countries. Type a full country or capital name and press Enter or Check. Enter on an empty field skips the question, and Enter after an answer moves on. Accents, punctuation and spacing do not matter. Common English and German country names are accepted, plus common variants of capital names. Where a country has more than one recognized capital, Vorld lists the accepted answers after the question.</p><h2>Border routes</h2><p>Inspired by <a href="https://travle.earth/">Travle</a>. Type guesses in any order. While you play, pink guesses connect to the start and teal guesses connect to the goal, either directly or through other guesses. Gray means neither end is connected yet. Once the route is complete, green marks the route and amber marks detours. All valid guesses stay on the map. The route map starts as silhouettes, and you can toggle the background outlines with Borders. You can win with a longer path. In a regional puzzle, the whole route must stay in the chosen region. Capital mode uses the same country borders; type capitals, not countries.</p><h2>Country coverage</h2><p>The quiz set uses the 193 UN members plus the Holy See and the State of Palestine, a study convention, not a claim about disputed status. Routes use selected land borders within that set, with no bridges or ferries across seas and no routes through separately listed dependencies. Integral French Guiana is counted as France. The map is simplified for play; its boundaries and the game's links are not travel or legal advice.</p><h2>Data credits</h2><ul><li>Names, capitals and the base border graph: <a href="https://github.com/mledoze/countries">mledoze/countries</a>, adapted under <a href="DATA-LICENSE.md">ODbL 1.0</a>. <a href="countries.json">Download Vorld's country data</a>. German country names: <a href="https://cldr.unicode.org/">Unicode CLDR</a>, with adaptations (<a href="UNICODE-LICENSE.txt">Unicode license</a>).</li><li>Map geometry: <a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>, public domain, simplified for display.</li><li>Flag graphics: <a href="https://github.com/lipis/flag-icons">flag-icons</a>, <a href="FLAG-LICENSE.txt">MIT</a>.</li><li>Country-set reference: UN <a href="https://www.un.org/en/about-us/member-states">member states</a> and <a href="https://www.un.org/en/about-us/non-member-states">non-member observer states</a>.</li></ul><h2>Stats</h2><p>${statusLocal()} A percentage is correct answers divided by attempts for a country and a question type. "Not tried" means there is no sample. Route wins have their own separate count.</p><p style="font-size:11px;opacity:.7;margin-top:8px">Your data may be used for training purposes.</p></div>`;}
function locationType(){const k=location.hash.slice(1);return k.startsWith('quiz-')&&modeOf(k.slice(5))?'quiz':allRoutes.includes(k)?k:'practice';}
function paint(){
 const view=locationType();
 const active=view==='quiz'?'practice':view;
 tabs.innerHTML=sections.map(([id,title,i])=>`<a class="tab ${id===active?'active':''}" href="#${id}" ${id===active?'aria-current="page"':''}>${icon(i)}<span>${t(title)}</span></a>`).join('');
 if(view==='quiz'){
  const id=location.hash.slice(6);
  if(!quiz||quiz.mode!==id)beginQuiz(id,false);
 }
 main.innerHTML=view==='quiz'?quizUI():view==='routes'?routeUI():view==='stats'?statsUI():view==='about'?about():home();
 if(view==='routes'&&route)bindRouteMap();
 if(view==='stats')updateSyncUI();
}
function beginQuiz(id, navigate=true){quiz={mode:id,ids:quizSet(countries,settings.region,prevQuestions,Math.random,{stats,mode:id}),answers:[],feedback:false,world:false};prevQuestions=quiz.ids;if(navigate){const hash='#quiz-'+id;if(location.hash===hash){paint();scrollTo(0,0);focusPrimary();}else location.hash=hash;}}
function focusPrimary(){if(matchMedia('(pointer:fine)').matches)document.querySelector('#answer')?.focus({preventScroll:true});}
function answerQuiz(text){if(!quiz||quiz.feedback||quiz.answers.length>=10)return;const m=modeOf(quiz.mode),id=quiz.ids[quiz.answers.length];const correct=!!text&&isCorrect(byId.get(id),m,text);quiz.answers.push({id,correct,t:text});quiz.feedback=true;record(stats,id,m.id,correct);if(quiz.answers.length===10)stats.runs++;save();paint();document.querySelector('[data-action="next-question"]')?.focus({preventScroll:true});}
function startRoute(kind){
 const chosenRegion=settings.routeRegion, subset=chosenRegion==='World'?undefined:new Set(countries.filter(c=>c.region===chosenRegion).map(c=>c.id));
 const demo=chosenRegion==='World'&&settings.gap==='standard'&&!demoUsed.has(kind);
 const pair=demo?(kind==='capital'?['NOR','ITA']:['PRT','DEU']):routePuzzle(countries,graph,chosenRegion,settings.gap,lastPair,kind==='capital');
 if(!pair)return;
 if(demo)demoUsed.add(kind);lastPair=[...pair].sort().join('|');
 route={kind,start:pair[0],goal:pair[1],guesses:[],camera:'guesses',zoom:1,pan:[0,0],selected:null,borders:false,message:'',revealed:false,confirm:false,chosenRegion,subset};paint();scrollTo(0,0);focusPrimary();
}
function routeAnswer(text){
 if(!route||route.revealed)return;
 const showError=error=>{route.message={error};document.querySelector('#route-message').textContent=t(error);};
 const candidates=searches[route.kind].get(key(text));
 if(!candidates){showError(route.kind==='capital'?"That capital is not in Vorld's atlas. Check the full name.":"That country is not in Vorld's atlas. Check the full name.");return;}
 if(candidates.size>1){showError('That name matches more than one place. Try a more specific full name.');return;}
 const id=[...candidates][0];
 if(id===route.start||id===route.goal){showError('That place is already a route endpoint.');return;}
 if(route.guesses.includes(id)){showError('Already marked on the map.');return;}
 route.guesses.push(id);route.camera='guesses';resetRouteView();route.confirm=false;
 const state=routeState(graph,route.start,route.goal,route.guesses,route.subset);
 route.message={id,status:state.status.get(id)};
 if(state.path.length){const s=stats.routes[route.kind];s.won++;if(route.guesses.length===state.best.length-2)s.perfect++;save();}
 paint();if(state.path.length)document.querySelector('.route-result button')?.focus({preventScroll:true});else document.querySelector('#answer')?.focus({preventScroll:true});
}
const ADMIN_NAMES=['valentin'];
const ADMIN_URL='https://vale-ntins-tag.github.io/valentyping/admin.html';
const syncMessages={waiting:'Looking for your cloud stats…',connecting:'Connecting…',synced:'Up to date.',pending:'Saved here. Syncing in the background…',offline:'Cloud sync is unavailable right now. Stats stay on this device.',credentials:'That name and passphrase do not match.',name:'Use 2–30 letters A–Z, numbers, dashes or underscores.',passphrase:'Use a passphrase between 8 and 128 characters.'};
function updateSyncUI(){
 const adminLink=document.getElementById('adminLink');if(adminLink){const n=sync.name||'';adminLink.hidden=!(n&&ADMIN_NAMES.includes(n));}
 const box=document.querySelector('#sync-box');if(!box)return;
 const who=sync.name||'';
 if(box.dataset.profile!==who){
  box.dataset.profile=who;
  box.innerHTML=who?`<p>${t("Connected as")} <strong>${escape(who)}</strong></p>${ADMIN_NAMES.includes(who)?`<p><a class="secondary" href="${ADMIN_URL}">${t("Admin: everyone's stats")}</a></p>`:''}<div class="sync-buttons"><button class="secondary" type="button" id="sync-now">${t("Sync now")}</button><button class="text-button" type="button" id="sync-disconnect">${t("Disconnect")}</button></div>`:
  `<p>${t("Use the same Vorld name and passphrase on each device. A new name starts with this browser's stats.")}</p><form id="sync-form" class="sync-form"><label>${t("Profile name")}<input name="profile" required minlength="2" maxlength="30" autocomplete="username" autocapitalize="none" spellcheck="false"></label><label>${t("Passphrase")}<input name="passphrase" type="password" required minlength="8" maxlength="128" autocomplete="current-password"></label><button class="primary" type="submit">${t("Connect and sync")}</button></form>`;
 }
 const button=box.querySelector('button[type=submit]');if(button)button.disabled=sync.connecting;
 const statusNode=document.querySelector('#sync-status');const message=syncMessages[sync.status];
 const copy=message?t(message):'';if(statusNode.textContent!==copy)statusNode.textContent=copy;
 if((sync.status==='synced'||sync.status==='pending')&&!storageAvailable)statusNode.textContent+=' '+t("This browser cannot remember your sign-in.");
}
function paintStatsValues(){document.querySelector('.medals').outerHTML=medals();updateStatsList();document.querySelector('.storage-note').textContent=statusLocal()+t(" Skipped questions count as misses.");}
function updateStatsList(){document.querySelector('#stats-list').innerHTML=statRows();}
main.addEventListener('click',e=>{
 if(e.target.closest('#sync-now')){sync.refresh();return;}
 if(e.target.closest('#sync-disconnect')){sync.disconnect();main.querySelector('[name=profile]')?.focus();return;}
 const b=e.target.closest('button[data-action]');if(!b)return;
 const m=b.dataset.mode;
 switch(b.dataset.action){
 case 'start-quiz':beginQuiz(m);break;
 case 'skip-question':answerQuiz('');break;
 case 'next-question':quiz.feedback=false;quiz.world=false;paint();focusPrimary();if(quiz.answers.length===10){scrollTo(0,0);document.querySelector('.results h1')?.focus({preventScroll:true});}break;
 case 'quiz-map':quiz.world=!quiz.world;paint();document.querySelector('[data-action="quiz-map"]')?.focus({preventScroll:true});break;
 case 'start-route':startRoute(m);break;
 case 'route-menu':route=null;paint();scrollTo(0,0);break;
 case 'route-camera':route.camera=route.camera===m?'guesses':m;resetRouteView();paint();document.querySelector(`[data-action="route-camera"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'route-borders':route.borders=!route.borders;paint();document.querySelector('[data-action="route-borders"]')?.focus({preventScroll:true});break;
 case 'route-zoom':route.zoom=clamp(route.zoom*(m==='in'?.8:1.25),ZOOM_MIN,ZOOM_MAX);paint();document.querySelector(`[data-action="route-zoom"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'close-map-place':selectMapPlace(null);break;
 case 'reveal-route':route.confirm=true;paint();document.querySelector('[data-action="reveal-now"]')?.focus({preventScroll:true});break;
 case 'cancel-reveal':route.confirm=false;paint();document.querySelector('[data-action="reveal-route"]')?.focus({preventScroll:true});break;
 case 'reveal-now':route.revealed=true;route.camera='guesses';resetRouteView();paint();document.querySelector('.route-result button')?.focus({preventScroll:true});break;
 case 'stat-details':openCard=openCard===m?null:m;updateStatsList();document.querySelector(`[data-action="stat-details"][data-mode="${m}"]`)?.focus({preventScroll:true});break;
 case 'show-more':{const oldLimit=pageLimit;pageLimit+=30;updateStatsList();document.querySelectorAll('.country-line')[oldLimit]?.focus({preventScroll:true});break;}
 }
});
main.addEventListener('submit',e=>{if(e.target.id==='sync-form'){e.preventDefault();const f=new FormData(e.target);sync.connect(f.get('profile'),f.get('passphrase'));return;}if(e.target.id!=='answer-form')return;e.preventDefault();const input=document.querySelector('#answer');const text=input.value.trim();if(!text)return;if(locationType()==='quiz')answerQuiz(text);else if(locationType()==='routes')routeAnswer(text);});
main.addEventListener('change',e=>{
 const target=e.target;
 if(target.id==='region')settings.region=target.value;
 if(target.id==='route-region')settings.routeRegion=target.value;
 if(target.id==='route-gap')settings.gap=target.value;
 if(target.id==='stats-sort'){sort=target.value;pageLimit=24;updateStatsList();}
});
main.addEventListener('input',e=>{if(e.target.id==='stats-filter'){filter=e.target.value;pageLimit=24;updateStatsList();}});
// Enter alone moves the flow on when nothing else has focus: next question, new round, new route, reveal confirmation.
function enterAdvance(){
 const click=selector=>{const button=main.querySelector(selector);if(!button)return false;button.click();return true;};
 const view=locationType();
 if(view==='quiz'&&quiz){
  if(quiz.feedback&&click('[data-action="next-question"]'))return true;
  if(!quiz.feedback&&quiz.answers.length>=10&&click('[data-action="start-quiz"]'))return true;
 }
 if(view==='routes'&&route){
  if(click('.route-result [data-action="start-route"]'))return true;
  if(route.confirm&&click('[data-action="reveal-now"]'))return true;
 }
 const field=document.querySelector('#answer');
 if(field){if(field.value.trim())field.form.requestSubmit();else field.focus({preventScroll:true});return true;}
 return false;
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
 const target=e.target instanceof Element?e.target:null;
 if(target&&target.id==='answer'){
  // Empty field: Enter does what the Skip button does. With text the form submits as before.
  if(!target.value.trim()&&locationType()==='quiz'){e.preventDefault();answerQuiz('');}
  return;
 }
 if(target&&target.closest('button,a,select,textarea,input,summary,[contenteditable="true"],[role="button"]'))return;
 if(enterAdvance())e.preventDefault();
});
document.querySelector('.skip').addEventListener('click',e=>{e.preventDefault();main.focus();main.scrollIntoView();});
repaint=paint;
window.addEventListener('hashchange',()=>{paint();scrollTo(0,0);if(locationType()==='quiz')focusPrimary();else main.focus({preventScroll:true});});
paint();
sync.start();
updateSyncUI();
