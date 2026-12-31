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
function identityFields({name='',address='',voice}){
 return `<label>Ваше имя<input type="text" autocomplete="given-name" id="personName" maxlength="60" required value="${esc(name)}"></label>
 <label>Как вы хотите, чтобы Сенс к вам обращался?<input type="text" autocomplete="off" id="address" maxlength="60" placeholder="По умолчанию — по имени" value="${esc(address)}"></label>
 <label class="m"><input type="checkbox" id="voice" ${voice?'checked':''}> Озвучивать приветствие при входе голосом устройства</label>`;
}
function identityValues(){
 const name=$('#personName').value.trim();
 return name?{name,address:$('#address').value.trim(),voice:$('#voice').checked}:null;
}
const Sens=(()=>{
 const avatar=`<svg class="sens" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#bca5ff"/><path d="M10 35Q10 18 32 18T54 35Q54 49 32 49T10 35" fill="#292344"/><path d="M32 18V10" stroke="#292344" stroke-width="3"/><circle cx="32" cy="10" r="4" fill="#c1ffed"/><g fill="#a8fbe2" class="eyes"><rect x="20" y="27" width="6" height="10" rx="3"/><rect x="38" y="27" width="6" height="10" rx="3"/></g><path d="M28 39q4 5 8 0" stroke="#fff" fill="none" stroke-width="2" stroke-linecap="round"/></svg>`;
 function hello(){const who=S.set.address||S.set.name;return who?`Здравствуйте, ${who}!`:'Здравствуйте!'}
 const synth=window.speechSynthesis;
 let pending;
 function stop(){pending?.();synth?.cancel()}
 window.addEventListener('pagehide',stop);
 function greet(status,manual=false){
  stop();if(!manual&&!S.set.voice)return;
  const note=text=>{if(status?.isConnected)status.textContent=text};
  const local=()=>synth?.getVoices().find(v=>v.localService&&/^ru(-|_|$)/i.test(v.lang));
  function speak(){
   pending?.();const voice=local();
   if(!voice){note('Для озвучки нужен локальный русский голос устройства.');return}
   const line=new SpeechSynthesisUtterance(hello());line.voice=voice;line.lang=voice.lang;
   line.onerror=e=>{if(!['canceled','interrupted'].includes(e.error))note(manual?'Не удалось воспроизвести голос устройства.':'Откройте Сенса и нажмите «Послушать».')};
   synth.speak(line);
  }
  if(!synth||local())return speak();
  const ready=()=>{if(local())speak()},timer=setTimeout(speak,1800);
  synth.addEventListener('voiceschanged',ready);
  pending=()=>{clearTimeout(timer);synth.removeEventListener('voiceschanged',ready);pending=null};
 }
 const topics=[
  ['С чего начать?',/нач|урок|скан|занят|тренир|курс/,()=>S.vuln?`Следующий урок — «${metaOf(nextLesson().proto).n}». На главной нажмите «Начать урок».`:'Начните со сканирования на главной. Понадобятся наушники и примерно шесть минут. Пульс можно вводить вручную.', 'Как проходит курс',tour],
  ['Датчик пульса',/датчик|пульс|esp|snr-hr|bluetooth|блют|подключ/,()=>HRM.connected()?HRM.status():'Выберите SNR-HR в списке Chrome и нажмите «Подключить». Если плата занята, закройте другие вкладки и приложения, которые её используют.', 'Открыть датчик',()=>$('#sensor').click()],
  ['Имя и голос',/имя|зовут|обращ|голос|звук|назыв|имен/,()=> 'В разделе «Профиль и Сенс» можно изменить обращение и включить приветствие вслух. Для него нужен локальный русский голос.', 'Открыть профиль',()=>{settings();$('#personName').focus()}],
  ['Перенос аккаунта',/копи|парол|перен|аккаунт|сохран|другом устройстве/,()=> 'В настройках нажмите «Сохранить копию». На другом устройстве выберите «Восстановить из файла». Понадобится пароль от аккаунта.', 'К настройкам',()=>settings()],
  ['Мои результаты',/результат|истори|статист|аналит|прогресс/,()=> 'В аналитике можно посмотреть историю занятий и изменения пульса.', 'К аналитике',()=>stats()]
 ];
 function open(){
  const box=$('#guide');
  box.innerHTML=`<div class="section-title">${avatar}<h2 id="guideTitle">Сенс</h2><button class="plain" id="closeSens" aria-label="Закрыть">${icon('close')}</button></div>
   <p class="m">${esc(hello())} Я помогу разобраться в приложении. Вопросы обрабатываются на устройстве.</p>
   <button class="plain" id="sayHello">Послушать</button><div class="topics">${topics.map(([title])=>`<button class="ghost">${title}</button>`).join('')}</div>
   <form id="askSens"><input type="text" maxlength="180" required autocomplete="off" aria-label="Вопрос Сенсу" placeholder="Как подключить датчик?"><button>Спросить</button></form>
   <p id="reply" role="status"></p><button id="sensAction" hidden></button>`;
  const reply=$('#reply'),action=$('#sensAction');
  function answer(topic){
   reply.textContent=topic?topic[2]():'Пока я знаю только темы на кнопках выше. Выберите одну из них.';
   action.hidden=!topic;
   if(topic){action.textContent=topic[3];action.onclick=()=>{box.close();topic[4]()}}
  }
  box.querySelectorAll('.topics button').forEach((b,i)=>b.onclick=()=>answer(topics[i]));
  $('#askSens').onsubmit=e=>{e.preventDefault();answer(topics.find(t=>t[1].test(e.target.elements[0].value.toLowerCase())))};
  $('#sayHello').onclick=()=>greet(reply,true);$('#closeSens').onclick=()=>box.close();box.showModal();
 }
 const waving=avatar.replace('</svg>',`<g class="hand" stroke="#292344" stroke-width="1.5" fill="#bca5ff">
  <path d="M53 48Q67 59 72 39" fill="none" stroke="#bca5ff" stroke-width="7" stroke-linecap="round"/>
  <path d="M65 40l-5-8q-1-4 3-3l3 3-2-11q0-4 4-2l2 9V16q2-4 4 0v12l3-10q3-3 4 1l-3 12 4-6q4-1 3 3l-5 12q-7 8-15 0Z"/></g></svg>`);
 function dock(){
  const button=document.createElement('button');button.id='ask';button.className='plain';
  button.setAttribute('aria-label','Спросить Сенса');button.setAttribute('aria-haspopup','dialog');
  button.title='Спросить Сенса · перетащите, чтобы переместить';button.innerHTML=avatar;
  document.body.append(button);
  let drag,moved=false;
  function place(x,y){
   button.style.left=clamp(x,6,innerWidth-62)+'px';
   button.style.top=clamp(y,6,innerHeight-(innerWidth<=800?145:62))+'px';
  }
  button.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   const rect=button.getBoundingClientRect();moved=false;
   drag={x:e.clientX,y:e.clientY,left:rect.left,top:rect.top};button.setPointerCapture(e.pointerId);
  };
  button.onpointermove=e=>{
   if(!drag||!e.isPrimary)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!moved&&Math.hypot(dx,dy)<6)return;
   moved=true;place(drag.left+dx,drag.top+dy);
  };
  button.onlostpointercapture=()=>{drag=null};
  button.onclick=e=>{if(!moved||!e.detail)open();moved=false};
  window.addEventListener('resize',()=>{if(button.style.left)place(button.offsetLeft,button.offsetTop)});
  return button;
 }
 function arrive(){
  const box=$('#guide'),button=dock();button.hidden=true;
  box.classList.add('welcome');
  box.innerHTML=`<button class="plain" id="welcomeSens">${waving}<strong id="guideTitle">${esc(hello())}</strong><span id="voiceStatus">Я Сенс, ваш помощник</span><small>Продолжить ${icon('right')}</small></button>`;
  box.showModal();greet($('#voiceStatus'));
  const timer=setTimeout(land,2600);
  function land(){
   clearTimeout(timer);box.oncancel=null;
   const from=box.querySelector('.sens').getBoundingClientRect();
   box.close();box.classList.remove('welcome');box.replaceChildren();button.hidden=false;
   const to=button.getBoundingClientRect();
   const dx=from.left+from.width/2-to.left-to.width/2,dy=from.top+from.height/2-to.top-to.height/2;
   const first=!S.set.intro?.done;
   if(first)document.body.inert=true;
   const next=()=>{if(first){document.body.inert=false;setup()}};
   if(REDUCE||!button.animate)return next();
   const flight=button.animate([{transform:`translate(${dx}px,${dy}px) scale(${from.width/to.width})`},{transform:'none'}],{duration:520,easing:'cubic-bezier(.4,0,.2,1)'});
   flight.onfinish=flight.oncancel=next;
  }
  box.oncancel=e=>{e.preventDefault();land()};$('#welcomeSens').onclick=land;
 }
 function setup(){
  const box=$('#guide'),answers={};
  function finish(skip=false){
   box.oncancel=null;box.close();box.replaceChildren();
   S.set.intro={...answers,done:true};save();if(!skip)tour();
  }
  function step(n,title,options,choose,description=''){
   box.innerHTML=`<div class="section-title">${avatar}<span>Знакомство · ${n} из 3</span></div>
    <h2 id="guideTitle" tabindex="-1">${title}</h2><p class="m">${description}</p>
    <div class="introChoices">${options.map(label=>`<button class="ghost">${label}</button>`).join('')}</div>
    <button class="plain" id="skipIntro">Пропустить вопросы и тур</button>`;
   box.querySelectorAll('.introChoices button').forEach((b,i)=>b.onclick=()=>choose(options[i],i));
   $('#skipIntro').onclick=()=>finish(true);
   if(!box.open)box.showModal();$('#guideTitle').focus();
  }
  function bluetooth(){
   step(3,'Можете ли вы подключить измеритель по Bluetooth?',['Да, подключить сейчас','Нет, введу вручную','Настрою позже'],async (answer,i)=>{
    answers.bluetooth=answer;if(i)return finish();
    const panel=box.querySelector('.introChoices');
    panel.innerHTML='<p id="introSensor" role="status"></p><button id="retrySensor">Повторить попытку</button><button id="continueTour" class="ghost">Продолжить без датчика</button>';
    $('#continueTour').onclick=()=>{answers.bluetooth=HRM.connected()?'Подключён':'Без подключения';finish()};
    $('#retrySensor').onclick=()=>HRM.connect();
    await HRM.connect();
   },'Подойдут датчики с сервисом Heart Rate, например SNR-HR. Если часы не передают пульс, просто введите показание с экрана.');
   if(HRM.connected()||!navigator.bluetooth){
    const panel=box.querySelector('.introChoices');
    panel.innerHTML='<p id="introSensor"></p><button id="continueTour"></button>';
    $('#continueTour').onclick=()=>{answers.bluetooth=HRM.connected()?'Подключён':'Без подключения';finish()};HRM.render();
   }
  }
  function device(){
   step(2,'Как вы можете измерять пульс?',['Фитнес-браслет','Часы','Пульсометр или ESP32','Посчитаю вручную','Пока не знаю'],(answer,i)=>{
    answers.device=answer;
    if(i<3)return bluetooth();
    step(3,'Как посчитать пульс без датчика?',['Понятно, перейти к туру','Попробовать Bluetooth'],(_,index)=>index?bluetooth():finish(),
     'Положите два пальца на запястье со стороны большого пальца. Посчитайте удары за 30 секунд и умножьте на два. Перед уроком также можно включить камеру.');
   });
  }
  box.oncancel=e=>{e.preventDefault();finish(true)};
  step(1,'Как вы узнали о СНР?',['От знакомых','От специалиста','В социальных сетях','Через поиск','Другое','Не хочу отвечать'],answer=>{answers.source=answer;device()},'Ответы останутся только в вашем профиле.');
 }
 return {greet,open,stop,arrive,setup};
})();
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
