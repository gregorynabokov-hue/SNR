'use strict';

const glyphs={
 home:'M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z',
 stats:'M4 20v-6m5 6V8m5 12V4m5 16V10',
 set:'M10 2h4l.7 2.5 2.1 1.2 2.5-.6 2 3.4-1.8 2v3l1.8 2-2 3.4-2.5-.6-2.1 1.2L14 22h-4l-.7-2.5-2.1-1.2-2.5.6-2-3.4 1.8-2v-3l-1.8-2 2-3.4 2.5.6 2.1-1.2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 lib:'M4 4v16m5-16v16m5-15 5 15',
 account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
 lock:'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 sensor:'M2 12h4l3-8 5 16 3-8h5',
 time:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
 play:'M6 4.9Q6 3 7.8 4L20 11q1.6 1 0 2L7.8 20Q6 21 6 19.1Z',
 up:'M6 18 18 6M7 6h11v11',right:'M4 12h16m-6-6 6 6-6 6',
 shield:'M12 2 3.8 5.4v6.1c0 4.7 3.9 8.2 8.2 10.5 4.3-2.3 8.2-5.8 8.2-10.5V5.4Z',
 booster:'m13 2-10 12h8l-1 8 11-13h-9Z',
 peak:'m2 19 6-10 3 5 5-10 7 15Zm9-5-2 3.6',
 reset:'M20.7 14.2A9.15 9.15 0 0 1 9.8 3.3a9.15 9.15 0 1 0 10.9 10.9Z',
 spark:'M9 4c0 6-2 8-7 9 5 1 7 3 7 9 1-6 3-8 8-9-5-1-7-3-8-9Zm9-3v7m-3.5-3.5h7',
 guide:'M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2.2m0 3v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
 done:'m5 12 4 4L19 6', close:'m6 6 12 12M6 18 18 6',
 fire:'M12 22c-5 0-8-3-8-8 0-3 2-6 4-7 0 2 1 3 2 3 2-2 3-5 2-8 4 2 8 7 8 12 0 5-3 8-8 8Z',
 check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-13 0 3 3 5-6',
 calendar:'M3 6q0-2 2-2h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2ZM7 2v4m10-4v4M3 10h18',
 headphones:'M3 16v-4a9 9 0 0 1 18 0v4M3 13h4v7H5a2 2 0 0 1-2-2Zm18 0h-4v7h2a2 2 0 0 0 2-2Z'
};
function icon(name) {
 return `<svg class="glyph" width="20" height="20" viewBox="0 0 24 24" fill="${name==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
}

function initInterface(){
 document.querySelectorAll('#tabs button').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.t)));
 $('#brand').onclick=()=>home();
 $('#account').innerHTML=icon('account');
 $('#account').onclick=()=>{settings();$('#copyId').focus({preventScroll:true})};
 $('#theme').onclick=()=>{
  S.set.theme=S.set.theme==='light'?'dark':'light';save();applyTheme();
  if($('#c1')||$('#c4')||$('#c5'))stats();
  if($('#rad')) {radar($('#rad'),S.vuln);dyn($('#dyn'))}
  if($('#th1'))updateThemeButtons();
 };
 $('#sensor').onclick=()=>{
  settings();const panel=$('#bst').closest('.card');panel.open=true;
  panel.scrollIntoView({block:'center'});panel.querySelector('summary').focus({preventScroll:true});
 };
}
function updateThemeButtons(){
 for(const [id,key] of [['#th1','dark'],['#th2','light']]){
  const active=document.documentElement.dataset.theme===key;
  $(id).classList.toggle('ghost',!active);$(id).setAttribute('aria-pressed',active);
 }
}
function updateTools(){
 const light=S.set.theme==='light', connected=HRM.connected();
 $('#theme').innerHTML=icon(light?'reset':'sun');
 $('#theme').title=light?'Включить тёмную тему':'Включить светлую тему';
 $('#theme').setAttribute('aria-label',$('#theme').title);
 $('#sensor').classList.toggle('connected',connected);
 $('#sensor').title=connected?'Датчик подключён':'Подключить датчик';$('#sensor').setAttribute('aria-label',$('#sensor').title);
 $('#sensor').innerHTML=icon('sensor')+(connected?'Датчик подключён':'Подключить датчик');
}
function tour(){
 const guide=$('#guide');
 guide.innerHTML=`<div class="section-title"><h2 id="guideTitle">Как это работает</h2><button class="plain" aria-label="Закрыть">${icon('close')}</button></div>
 <ol class="steps"><li><strong>Пройдите сканирование.</strong> После отдыха и каждой из трёх проб укажите свой пульс. Можно ввести его вручную или подключить датчик.</li>
 <li><strong>Выберите длительность.</strong> Первые четыре урока подбираются по результатам скана. Затем учитываются пульс и дискомфорт после последнего занятия.</li>
 <li><strong>Начните в своём темпе.</strong> Любой из четырёх протоколов можно открыть сразу. Занятия из быстрого старта тоже учитываются в истории уроков.</li></ol>
 <p class="m">Нужны наушники. При светочувствительной эпилепсии не проходите пробу с мерцанием. Занятие можно прервать в любой момент.</p>
 <button id="dismiss">Понятно</button>`;
 guide.querySelectorAll('button').forEach(b=>b.onclick=()=>guide.close());guide.showModal();
}
const waves={
 shield:'M-10 32 C60 -17 97 96 171 41 S247 7 300 24',
 booster:'M-10 58 C32 68 85 -28 143 29 S218 73 300 4',
 peak:'M-10 58 Q57 40 77 26 T121 28 Q138 39 157 22 T191 6 Q216 34 236 37 T300 56',
 reset:'M-10 18 C55 13 65 61 139 54 S212 -10 300 34'
};
const waveEnds={
 shield:'M-10 63 C42 11 90 44 160 54 S242 25 300 23',
 booster:'M-10 22 C45 -6 108 102 166 43 S241 3 300 51',
 peak:'M-10 39 Q58 69 89 51 T129 43 Q149 44 166 49 T211 47 Q234 40 252 24 T300 26',
 reset:'M-10 46 C58 92 97 3 164 32 S237 80 300 18'
};
function wave(p){
 const end=waveEnds[p].match(/-?\d+/g).map(Number);
 const paths=Array.from({length:25},(_,i)=>{
  let j=0;
  const d=waves[p].replace(/-?\d+/g,x=>(+x+(end[j++]-x)*i/24).toFixed(1));
  return `<path opacity="${.82-i*.024}" d="${d}"/>`;
 }).join('');
 return `<svg viewBox="0 -5 280 86" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".85" aria-hidden="true" class="ribbon">${paths}</svg>`;
}
const quickText={shield:'Дыхание и звук',booster:'Внимание и реакция',peak:'Задачи на время',reset:'Спокойный ритм'};
function protocolSeconds(p){return [60,120,180,300].includes(p?.duration_s)?p.duration_s:60}
function duration(p){return !p||PR[p]?S.set.minutes:protocolSeconds(findCustom(p))/60}
function durationPicker(){
 return `<div class="segments" role="group" aria-label="Длительность базовых уроков">${[1,3,5].map(n=>`<button data-min="${n}" aria-pressed="${duration()===n}">${n} мин</button>`).join('')}</div>`;
}
function bindDuration(p){
 document.querySelectorAll('[data-min]').forEach(b=>b.onclick=()=>{
  S.set.minutes=+b.dataset.min;save();
  document.querySelectorAll('[data-min]').forEach(x=>x.setAttribute('aria-pressed',x===b));
  if($('#lessonLen'))$('#lessonLen').textContent=duration(p)+' мин';
 });
}
function activity(log){
 const dates=new Set(log.map(l=>new Date(l.t).toDateString()));
 const week=Array.from({length:7},(_,i)=>{
  const d=new Date();d.setDate(d.getDate()-6+i);
  const done=dates.has(d.toDateString());
  const label=d.toLocaleDateString('ru',{day:'numeric',month:'long'})+(done?', есть тренировка':', без тренировок');
  return `<div class="weekday ${done?'done':''} ${i===6?'today':''}" aria-label="${label}" title="${label}">${d.toLocaleDateString('ru',{weekday:'short'})}<span>${done?icon('done'):d.getDate()}</span></div>`;
 }).join('');
 const stat=(glyph,value,label)=>`<div class="stat">${icon(glyph)}<div><b>${value}</b><span>${label}</span></div></div>`;
 return `<section><div class="section-title"><h2>Активность</h2><button class="plain" id="moreStats">Аналитика ${icon('right')}</button></div>
 <div class="activity card"><div class="metrics">${stat('check',log.length,'Уроков')}${stat('calendar',dates.size,'Дней практики')}${stat('fire',streak()+' дн.','Серия')}</div><div class="week">${week}</div></div></section>`;
}
function otherLessons(){
 const list=(S.pub||[]).filter(x=>!validProto(x)&&typeof x.id==='string');
 return list.length?`<details class="card"><summary>Дополнительные протоколы · ${list.length}</summary><div class="row">${list.map(x=>`<button class="ghost" data-p="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div></details>`:'';
}
let lake;
function home(msg){
 showScreen('home');
 const has=!!S.vuln, nx=nextLesson(),p=nx.proto,log=S.log.filter(l=>l.type==='session');
 const cards=Object.keys(PR).map(id=>`<button class="protocol ${id}" data-p="${id}" title="${PR[id].n}">
  <span class="symbols"><span>${icon(id)}</span>${icon('up')}</span><b>${SHORT[id]}</b><span class="caption">${quickText[id]}</span>${wave(id)}</button>`).join('');
 html(`${S.admin&&ADMIN_PW?`<div class="adminbar"><label class="switch"><input aria-label="Предпросмотр" type="checkbox" id="pvTop" ${S.preview?'checked':''}><span></span></label>${S.preview?'Предпросмотр пользователя':'Режим администратора'}</div>`:''}
 ${msg?`<p class="toast" role="status">${esc(msg)}</p>`:''}
 <section class="banner"><div class="copy">
 <div class="eyebrow">${icon('spark')}${has?'Урок '+nx.n:'Персональный курс'}</div>
 <h1>${has?esc(metaOf(p).n):'Сенсорный лабиринт'}</h1>
 <p>${has?esc(metaOf(p).short):'Узнайте, как вы реагируете на звук, свет и давление времени. По результатам трёх проб мы подберём первый урок.'}</p>
 ${has?`<p class="reason">${esc(nx.why)}</p>`:''}
 <div class="start"><button ${has?`data-p="${esc(p)}"`:'id="scan"'}>${icon('play')}${has?'Начать урок':'Пройти сканирование'}</button><span>${icon('time')}${has?`<span id="lessonLen">${duration(p)} мин</span>`:'~6 минут'}</span></div>
 </div></section>
 <section><div class="section-title quick"><h2>Быстрый старт</h2>${durationPicker()}</div><div class="protocols">${cards}</div></section>
 <div id="other">${otherLessons()}</div>
 ${activity(log)}
 ${has?`<section><div class="section-title"><h2>Сенсорный профиль</h2><button id="scan" class="plain">Повторить сканирование</button></div>
 <div class="grid profile"><div class="card"><h3>Реакция на пробы</h3><canvas id="rad" role="img" aria-label="${S.vuln.map((v,i)=>AX[i]+' '+v+'%').join(', ')}"></canvas></div>
 <div class="card"><h3>Динамика пульса</h3><canvas id="dyn" aria-label="Пульс до и после занятий"></canvas><p class="m">Пульс в покое: ${esc(S.base??'—')} уд/мин</p></div></div></section>`:''}
 <footer><button class="plain" id="tour">${icon('guide')} Как это работает</button><span>СНР OS · Исследовательский инструмент</span></footer>`);
 app.classList.add('dashboard');lake??=lakeScene();$('.banner').prepend(lake);
 if(has){radar($('#rad'),S.vuln);dyn($('#dyn'))}
 bindDuration(p);
 function bindProtocols(root){root.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>session(b.dataset.p))}
 bindProtocols(app);
 $('#moreStats').onclick=stats;$('#scan').onclick=scan;$('#tour').onclick=tour;
 if($('#pvTop'))$('#pvTop').onchange=e=>{S.preview=+e.target.checked;save();home()};
}
