'use strict';
/* СНР OS — Vanilla JS. Разделы: 1 хранилище · 2 аудио · 3 пульс (ввод/rPPG) · 4 сканер · 5 сессии · 6 экраны · 7 CSV */

/* ===== 1. Хранилище и утилиты ===== */
let ADMIN_PW='';
const isAdmin=()=>!!(S.admin&&ADMIN_PW&&!S.preview);
const cssv=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const APP_VER='13.2.0';const BASES=['shield','booster','peak','reset','custom'];
const baseName=b=>PR[b]?PR[b].n:'Собственный протокол';const SHARED_API='https://snr-os-scenario.gregorynabokov.workers.dev';const PROBE=30;
let S=null;
function storageNotice(text){const el=document.querySelector('#storageStatus');el.hidden=!text;el.textContent=text}
function restoreState(d){
 const list=v=>Array.isArray(v)&&v.every(x=>x&&typeof x==='object');
 const profile=v=>Array.isArray(v)&&[3,4].includes(v.length)&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=100);
 if(!d||!list(d.log)||!list(d.scans)||d.vuln!=null&&!profile(d.vuln)||d.scans.some(x=>!profile(x.vuln))||
  d.log.some(x=>x.type==='session'&&(!Number.isFinite(x.pre)||!Number.isFinite(x.post)||!Number.isFinite(x.disc)||!Number.isFinite(Date.parse(x.t))))||
  d.log.some(x=>x.hr_series!=null&&(!Array.isArray(x.hr_series)||!x.hr_series.every(row=>Array.isArray(row)&&Number.isFinite(row[1]))))||
  d.scans.some(x=>x.raw!=null&&!Array.isArray(x.raw))||
  ['courses','pub','library','pubFiles','schedule','tests'].some(k=>d[k]!=null&&!list(d[k])))throw Error('Неверный формат данных СНР OS');
 const set={vol:d.set?.vol??.8,vib:d.set?.vib??1,theme:d.set?.theme,minutes:d.set?.minutes};
 for(const key of ['name','address'])set[key]=typeof d.set?.[key]==='string'?d.set[key].trim().slice(0,60):'';
 set.voice=d.set?.voice===true;
 set.username=typeof d.set?.username==='string'?d.set.username:'';
 if(d.set?.intro?.done===true){
  set.intro={done:true};
  for(const k of ['source','device','bluetooth'])if(typeof d.set.intro[k]==='string')set.intro[k]=d.set.intro[k].slice(0,60);
 }
 if(![1,3,5].includes(set.minutes))set.minutes=1;
 if(!Number.isFinite(set.vol)||set.vol<0||set.vol>1)set.vol=.8;
 // Переносим только данные приложения: старые чаты, адреса сервисов и права администратора в профиль не попадают.
 const state={base:null,hr:[],disc:[],vuln:null,plan:null,done:{},courses:d.courses||[],set,lv:{shield:.15,booster:.3,peak:.3,...d.lv}};
 for(const key of ['base','hr','disc','vuln','plan','done','courseStart','log','scans','tests','pub','pubFiles','library','schedule']){
  if(d[key]!=null)state[key]=d[key];
 }
 const axes=v=>v?.length===4?[v[0],v[1],v[3]]:v;
 state.vuln=axes(state.vuln);
 for(const scan of [...state.scans,...state.courses])if(scan.vuln)scan.vuln=axes(scan.vuln);
 return state;
}
function save(){return Account.save(S)}
const vib=n=>S.set.vib&&navigator.vibrate?.(n);
let navSilent=false;
const TAB_ORDER=['home','stats','set','lib'];
function showScreen(n){
 if(previewTimer)stopPreview();
 closePractice();app.dataset.page=n;
 document.querySelectorAll('#tabs button').forEach(b=>{const on=b.dataset.t===n;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false')});
 applyAdmin();updateTools();
 if(!navSilent&&TAB_ORDER.includes(n)&&history.state?.k!==n){
  if(history.state?.k==='run')history.replaceState({k:n},'');else history.pushState({k:n},'');
 }
}
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=s=>document.querySelector(s),app=$('#app');
function html(h){
 app.classList.remove('dashboard','fade');app.innerHTML=h;
 window.scrollTo(0,0);app.focus({preventScroll:true});void app.offsetWidth;app.classList.add('fade');
}
let practice=null;
function beginPractice(){
 practice=new AbortController();document.body.classList.add('run');delete app.dataset.page;
 history.pushState({k:'run'},'');window.__abort=cancelPractice;
 return practice.signal;
}
function closePractice(){
 if(!practice)return;
 practice.abort();practice=null;window.__abort=null;
 A.stop();stopLayers();R.stop();document.body.classList.remove('run');
}
function cancelPractice(msg){if(practice)home(msg||'Занятие прервано. Результаты не записаны.')}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), sleep=ms=>new Promise(r=>setTimeout(r,ms)), rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));

const PR={shield:{n:'Сенсорный щит',orb:1},booster:{n:'Когнитивный бустер'},peak:{n:'Симулятор пиковых нагрузок'},reset:{n:'Экстренный сброс',orb:1}};
const AX=['Акустика','Зрение','Давление'], AXP=['shield','shield','peak'];

/* ===== 2. Аудио (Web Audio API) ===== */
const A={ctx:null,nodes:[],timers:[],alive:false,
 init(){if(!this.ctx){this.ctx=new(window.AudioContext||window.webkitAudioContext)();}this.ctx.resume();if(!this.master){this.master=this.ctx.createGain();this.master.connect(this.ctx.destination)}this.master.gain.value=S.set.vol;this.alive=true},
 gain(v){const g=this.ctx.createGain();g.gain.value=v;g.connect(this.master);this.nodes.push(g);return g},
 filt(t,f,q=1){const x=this.ctx.createBiquadFilter();x.type=t;x.frequency.value=f;x.Q.value=q;this.nodes.push(x);return x},
 bufs:{},
 noise(type){const c=this.ctx;let b=this.bufs[type];
  if(!b){b=this.bufs[type]=c.createBuffer(1,c.sampleRate*2,c.sampleRate);const d=b.getChannelData(0);let l=0; // кэш: не пересчитываем 100k сэмплов
   for(let i=0;i<d.length;i++){const w=Math.random()*2-1;if(type==='brown'){l=(l+.02*w)/1.02;d[i]=l*3.5}else d[i]=w}}
  const s=c.createBufferSource();s.buffer=b;s.loop=true;s.start();this.nodes.push(s);return s},
 crowd(){const out=this.gain(0),n=this.noise('white'),f=this.filt('bandpass',900,.6),f2=this.filt('bandpass',2400,.8),mod=this.ctx.createGain();
  mod.gain.value=.6;out.mod=mod;n.connect(f);f.connect(f2);f2.connect(mod);mod.connect(out);return out}, // гул толпы
 tone(f,d=.2,v=.1,type='sine'){const c=this.ctx,o=c.createOscillator(),g=c.createGain(),t=c.currentTime;o.type=type;o.frequency.value=f;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+Math.min(.05,d/3));g.gain.linearRampToValueAtTime(0,t+d);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+d+.05)},
 click(v){this.tone(3500+Math.random()*2500,.03,v,'square')},
 tock(v){const c=this.ctx,t=c.currentTime,len=Math.floor(c.sampleRate*.03),b=c.createBuffer(1,len,c.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/(len*.18));
  const src=c.createBufferSource();src.buffer=b;const hp=c.createBiquadFilter();hp.type='highpass';hp.frequency.value=2200;
  const g=c.createGain();g.gain.value=v;src.connect(hp);hp.connect(g);g.connect(this.master);src.start(t);this.tone(1700,.03,v*.5,'sine')}, // резкий высокочастотный импульс
 tick(hi){this.tone(hi?900:700,.04,.15)},
 every(fn,ms){this.timers.push(setInterval(fn,ms))},
 stop(){this.alive=false;if(this.master){this.master.disconnect();this.master=null}this.timers.forEach(clearInterval);this.timers=[];this.nodes.forEach(n=>{try{n.stop?.()}catch(e){}try{n.disconnect()}catch(e){}});this.nodes=[]}};

/* ===== 3. Пульс: ручной ввод + экспериментальный rPPG (зелёный канал лица) ===== */
const R={buf:[],generation:0,
 async start(){if(this.v)return;const generation=++this.generation,stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:160,height:120}});
  if(this.generation!==generation){stream.getTracks().forEach(t=>t.stop());return}
  this.st=stream;
  const v=this.v=document.createElement('video');v.srcObject=this.st;v.muted=true;v.playsInline=true;await v.play();
  if(this.v!==v)return;
  this.c=document.createElement('canvas');this.c.width=40;this.c.height=30;this.x=this.c.getContext('2d',{willReadFrequently:true});this.buf=[];
  const samp=()=>{if(this.v!==v)return;this.x.drawImage(v,0,0,40,30);const d=this.x.getImageData(10,5,20,12).data;let g=0;for(let i=1;i<d.length;i+=4)g+=d[i];
   const n=performance.now();this.buf.push([n,g/(d.length/4)]);while(this.buf[0][0]<n-20000)this.buf.shift();
   v.requestVideoFrameCallback?v.requestVideoFrameCallback(samp):this.iv=setTimeout(samp,33)}; // по кадрам камеры, без дублей
  samp()},
 bpm(){const b=this.buf;if(b.length<150||b.at(-1)[0]-b[0][0]<10000)return null;
  const sm=(a,w)=>a.map((_,i)=>{let s=0,n=0;for(let j=Math.max(0,i-w);j<=Math.min(a.length-1,i+w);j++){s+=a[j];n++}return s/n});
  const v=b.map(p=>p[1]),t=b.map(p=>p[0]),f=sm(v,2),bs=sm(v,15),y=f.map((x,i)=>x-bs[i]),th=Math.sqrt(y.reduce((s,x)=>s+x*x,0)/y.length)*.3,pk=[];
  for(let i=1;i<y.length-1;i++)if(y[i]>th&&y[i]>y[i-1]&&y[i]>=y[i+1]&&(!pk.length||t[i]-pk.at(-1)>350))pk.push(t[i]);
  if(pk.length<6)return null;const iv=pk.slice(1).map((p,i)=>p-pk[i]).sort((a,b)=>a-b),r=Math.round(60000/iv[iv.length>>1]);return r>45&&r<150?r:null},
 stop(){this.generation++;clearTimeout(this.iv);this.st?.getTracks().forEach(t=>t.stop());this.st=null;this.v=null;this.buf=[]},
 async measure(sec,tick){const pending=this.start(),generation=this.generation;await pending;const t0=Date.now();
  while(generation===this.generation&&Date.now()-t0<sec*1000){tick(Math.ceil(sec-(Date.now()-t0)/1000));await sleep(250)}
  if(generation!==this.generation)return null;const r=this.bpm();this.stop();return r}};

/* Bluetooth LE: стандартный сервис Heart Rate (0x180D / 0x2A37). Chrome на Android и ПК. */
const HRM={dev:null,last:null,busy:false,ready:false,message:'Не подключён',
 render(){
  if($('#introSensor')){
   $('#introSensor').textContent=navigator.bluetooth?this.status():'В этом браузере Bluetooth недоступен. Вводите пульс вручную или откройте сайт в Chrome на ПК или Android.';
   if($('#retrySensor'))$('#retrySensor').hidden=this.busy||this.connected();
   $('#continueTour').disabled=this.busy;
   $('#continueTour').textContent=this.connected()?'Перейти к туру':'Продолжить без датчика';
  }
  const control=$('#bc');if(!control)return;
  control.disabled=this.busy||!navigator.bluetooth;
  control.textContent=this.busy?'Подключение…':this.connected()?'Отключить':'Подключить датчик';
  control.classList.toggle('ghost',this.connected());
  $('#bst').textContent=navigator.bluetooth?this.status():'Bluetooth недоступен в этом браузере. Пульс можно вводить вручную.';
 },
 release(){
  this.events?.abort();clearTimeout(this.watch);this.last=null;this.ready=false;
  if(this.dev?.gatt?.connected)this.dev.gatt.disconnect();
  this.dev=null;
 },
 async connect(){
  if(this.busy)return;
  this.busy=true;this.message='Выберите строку SNR-HR, затем нажмите «Подключить».';this.render();
  let stage='Выбор устройства';
  try{
   const dev=await navigator.bluetooth.requestDevice({filters:[{services:[0x180d]},{namePrefix:'SNR'}],optionalServices:[0x180d]});
   const step=text=>{stage=text;this.message=`${dev.name||'Датчик'} · ${text}…`;this.render()};
   for(let attempt=0;attempt<2;attempt++){
    this.dev=dev;this.events=new AbortController();const {signal}=this.events;
    try{
     step('Соединение GATT');
     const server=dev.gatt.connected?dev.gatt:await dev.gatt.connect();
     step('Сервис пульса 0x180D');const service=await server.getPrimaryService(0x180d);
     step('Измерения 0x2A37');const ch=await service.getCharacteristic(0x2a37);
     step('Подписка на уведомления 0x2902');
     ch.addEventListener('characteristicvaluechanged',e=>{
      const bpm=this.parse(e.target.value);
      this.last=bpm>=40&&bpm<=200?{bpm,t:Date.now()}:null;
      this.render();clearTimeout(this.watch);this.watch=setTimeout(()=>this.render(),5100);
     },{signal});
     await ch.startNotifications();
     if(!server.connected)throw new DOMException('Соединение потеряно','NetworkError');
     this.ready=true;
     dev.addEventListener('gattserverdisconnected',()=>{
      if(dev.gatt.connected)return;
      this.release();this.message='Связь потеряна. Подключите датчик снова.';this.render();updateTools();
      window.__abort?.('Датчик отключился. Занятие остановлено.');
     },{signal});
     break;
    }catch(e){
     this.release();
     if(attempt||!['NetworkError','InvalidStateError','NotFoundError'].includes(e.name))throw e;
     this.message='Повторное соединение…';this.render();await new Promise(r=>setTimeout(r,900));
    }
   }
  }catch(e){
   this.message=stage==='Выбор устройства'&&e.name==='NotFoundError'?'Выбор отменён или датчик не найден.':
    `${stage} · ${e.name}: ${e.message} `+(stage==='Соединение GATT'?'Закройте другие подключения и перезапустите плату.':
     stage==='Выбор устройства'?'Проверьте разрешение Bluetooth.':'Проверьте прошивку ESP32 и повторно сопрягите устройство в Windows.');
  }finally{this.busy=false;this.render();updateTools()}
 },
 parse(dv){if(!dv||dv.byteLength<2)return null;return dv.getUint8(0)&1?(dv.byteLength>=3?dv.getUint16(1,true):null):dv.getUint8(1)},
 fresh(){return this.connected()&&this.last&&Date.now()-this.last.t<5000?this.last.bpm:null},
 status(){if(!this.connected())return this.message;const bpm=this.fresh();return (this.dev.name||'Датчик')+' подключён · '+(bpm?bpm+' уд/мин':'нет свежего пульса. Приложите палец и подождите несколько секунд. Для ESP32 проверьте bpm в мониторе порта (115200).')},
 connected(){return this.ready&&!!this.dev?.gatt?.connected},
};
// При обновлении или закрытии страницы отпускаем датчик, иначе плата остаётся подключённой и не видна для нового подключения.
window.addEventListener('pagehide',()=>{if(previewTimer)stopPreview();closePractice();try{if(HRM.connected())HRM.dev.gatt.disconnect()}catch(e){}});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
function discomfort(){return '<label for="ds">Дискомфорт: <b id="dv">0</b> из 10</label><input id="ds" type="range" min="0" max="10" value="0"><div class="scale"><span>Комфортно</span><span>Очень неприятно</span></div>'}
function pulseForm(title,withDisc,cb,pre){
 html(`<h2>${esc(title)}</h2><form class="card measure" novalidate>
 <p class="m">${pre?'Проверьте значение с датчика (медиана).':'Введите показание часов или посчитайте удары за 30 секунд и умножьте на два.'}</p>
 <label for="hr">Пульс, уд/мин</label><input id="hr" type="number" inputmode="numeric" placeholder="Например, 72" min="40" max="200" required value="${pre??''}" aria-describedby="st">
  ${HRM.connected()?'<button type="button" id="bl" class="ghost">Взять с датчика</button>':''}${practice?.camera?'<button type="button" id="cam" class="ghost">Измерить камерой (15 с)</button>':''}
 ${withDisc?discomfort():''}<p id="st" role="status" class="m"></p><button id="ok">Дальше</button></form><button id="leave" class="ghost">Прервать</button>`);
 $('#leave').onclick=()=>cancelPractice();

 if(withDisc)$('#ds').oninput=e=>$('#dv').textContent=e.target.value;
 const bl=$('#bl');if(bl)bl.onclick=()=>{const v=HRM.fresh();if(v){$('#hr').value=v;$('#st').textContent='Пульс с датчика: '+v}else $('#st').textContent='Датчик не передаёт данные. Проверьте контакт.'};
 const camBtn=$('#cam');if(camBtn)camBtn.onclick=async()=>{
  camBtn.disabled=true;const st=$('#st');st.textContent='Ожидаем доступ к камере…';
  try{const b=await R.measure(15,s=>st.textContent='Смотрите в камеру… '+s);
   if(!camBtn.isConnected)return;
   st.textContent=b?'Пульс по камере: '+b:'Сигнал слабый. Добавьте света или введите пульс вручную.';if(b)$('#hr').value=b}
  catch{if(camBtn.isConnected){R.stop();st.textContent='Нет доступа к камере. Введите пульс вручную.'}}
  finally{camBtn.disabled=false}
 };
 $('.measure').onsubmit=e=>{e.preventDefault();const hr=+$('#hr').value;
  if(!Number.isInteger(hr)||hr<40||hr>200){$('#st').textContent='Введите целое число от 40 до 200.';$('#hr').focus();return}
  R.stop();cb(hr,withDisc?+$('#ds').value:0)};
}

/* ===== 4. Сенсорный лабиринт ===== */
const PB=[{n:'Акустический спектр',d:'Шум толпы постепенно станет громче. Наденьте наушники и выберите комфортную громкость.'},
 {n:'Визуально-ритмический спектр',d:'Мягкое пульсирующее свечение по краям экрана, около одного раза в секунду. Смотрите в центр, глаза не напрягайте.'},
 {n:'Когнитивно-социальный прессинг',d:'Часы тикают всё быстрее. Время давит.'}];
const SETUP=[
 len=>{const g=A.crowd(),t=A.ctx.currentTime;g.gain.setValueAtTime(.05,t);g.gain.linearRampToValueAtTime(.7,t+len);
  A.every(()=>{if(g.mod)g.mod.gain.setTargetAtTime(.25+Math.random()*.75,A.ctx.currentTime,.09)},170)},
 ()=>{},
 len=>{
  const start=A.ctx.currentTime;let high=false;
  function clock(){
   if(!A.alive)return;
   const elapsed=A.ctx.currentTime-start;if(elapsed>=len)return;
   high=!high;
   A.tock(high?.22:.16);
   A.tone(high?1250:830,.065,.09,'triangle');
   A.timers.push(setTimeout(clock,1000/(1+2*elapsed/len)));
  }
  clock();
 }];

async function runVisualProbe(len,signal){
 A.init();
 html(`<div class="vis glow" id="glow"></div><h2>${PB[1].n}</h2><p class="m" id="vst">Свечение по краям станет ярче и чаще. Нажмите «Здесь неприятно», как только станет некомфортно.</p><div class="bar"><i id="pg"></i></div><button id="vmark">Здесь неприятно</button><button id="stop" class="ghost">Прервать</button>`);
 const g=$('#glow'),pg=$('#pg');let mark=null,lvl=0,fq=.5,elapsed=0;
 $('#stop').onclick=()=>cancelPractice();
 $('#vmark').onclick=()=>{if(mark!==null)return;mark={t:Math.round(elapsed/1000),level:+lvl.toFixed(2),freq:+fq.toFixed(2)};
  $('#vst').textContent='Отмечено. Можно продолжить или прервать.';$('#vmark').disabled=true};
 const t0=performance.now();
 while(!signal.aborted&&elapsed<len*1000){
  elapsed=performance.now()-t0;const k=elapsed/(len*1000);
  lvl=Math.min(.5,.08+.42*k);fq=Math.min(1.4,.5+.9*k);
  const ph=Math.sin(2*Math.PI*(.5+.45*k)*elapsed/1000)*.5+.5;
  if(g)g.style.opacity=(lvl*ph).toFixed(3);
  if(pg)pg.style.width=(k*100)+'%';
  await sleep(33)}
 return mark}
async function runProbe(i,len,signal){
 if(i===1)return runVisualProbe(len,signal);
 A.init();html(`<h2>${i<0?len===20?'Отдых':'Базовый покой':PB[i].n}</h2><div id="cd" class="cd"></div><div class="bar"><i id="pg"></i></div><button id="stop" class="ghost">Прервать</button>`);
 if(i>=0)SETUP[i](len);$('#stop').onclick=()=>cancelPractice();const t0=Date.now();
 const pg=$('#pg'),cd=$('#cd');
 while(!signal.aborted&&Date.now()-t0<len*1000){const t=(Date.now()-t0)/1000;cd.textContent=Math.ceil(len-t);pg.style.width=100*t/len+'%';await sleep(100)}
}

const med=a=>{if(!a.length)return null;const x=[...a].sort((p,q)=>p-q);return x[x.length>>1]};
function sensorSample(){const arr=[];const iv=setInterval(()=>{const v=HRM.fresh();if(v)arr.push(v)},1000);return()=>{clearInterval(iv);return arr}};
async function scan(){if(S.vuln&&!confirm('Новый скан заново задаст начальные уроки. История уроков сохранится. Продолжить?'))return home();
 const signal=beginPractice(),hr=[],disc=[],raw=[];let visThr=null,base,rec;
 const stages=[{n:'Перед началом',d:`Сядьте удобно, наденьте наушники и выберите комфортную громкость. Начнём с 30 секунд покоя. После каждого этапа ${HRM.connected()?'проверьте показание датчика':'введите пульс'}.`},...PB,{n:'Отдых',d:'20 секунд тишины. Сидите спокойно, затем ещё раз измерьте пульс.'}];
 for(const [step,stage] of stages.entries()){
  const probe=step>0&&step<=PB.length,seconds=step===stages.length-1?20:PROBE;
  html(`<p class="m">Сканирование · Этап ${step+1} из ${stages.length}</p><div class="bar"><i style="width:${100*step/stages.length}%"></i></div>
   <h2>${stage.n}</h2><div class="card"><p>${stage.d}</p>${step===0?'<p class="m">Это исследовательский инструмент, а не медицинское изделие. Во второй пробе пульсирует свет. Не проходите её при светочувствительной эпилепсии. При дискомфорте остановитесь.</p>':''}</div>
   <button id="go">${step===0?'Начать сканирование':'Начать'} (${seconds} с)</button><button id="no" class="ghost">${step===0?'Назад':'Прервать'}</button>`);
  $('#no').onclick=()=>home();
  await new Promise(resolve=>{$('#go').onclick=resolve});if(signal.aborted)return;
  const stop=sensorSample();signal.addEventListener('abort',stop,{once:true});
  let samples;
  try{const mark=await runProbe(probe?step-1:-1,seconds,signal);if(step===2)visThr=mark}
  catch{if(!signal.aborted)cancelPractice('Не удалось запустить пробу. Проверьте доступ к звуку.');return}
  finally{samples=stop();signal.removeEventListener('abort',stop);if(!signal.aborted)A.stop()}
  if(signal.aborted)return;
  const title=probe?stage.n+': пульс и дискомфорт':step===0?'Пульс в покое':'Пульс после отдыха';
  const [h,d]=await new Promise(resolve=>pulseForm(title,probe,(h,d)=>resolve([h,d]),med(samples)));
  if(signal.aborted)return;
  if(probe){hr.push(h);disc.push(d);raw.push(samples)}else if(step===0)base=h;else rec=h;
 }
 if(S.plan)S.courses.push({endedAt:new Date().toISOString(),plan:S.plan,done:S.done,vuln:S.vuln});

 S.base=base;S.hr=hr;S.disc=disc;S.vuln=hr.map((h,i)=>clamp(Math.round(Math.max(0,(h-base)/base*100)*3.5+disc[i]*4.5),0,100));
 const o=S.vuln.map((v,i)=>[v,i]).sort((a,b)=>b[0]-a[0]),p1=AXP[o[0][1]],p2=AXP[o.find(x=>AXP[x[1]]!==p1)[1]];
 S.courseStart=lessonCount();S.plan={};for(let d=1;d<=14;d++)S.plan[d]=d%7===0?'reset':d%2?p1:p2;S.done={};
 S.scans.push({v:APP_VER,t:new Date().toISOString(),base,rec,hr,disc,vuln:S.vuln,visThr,raw:raw.map(a=>a.map(Math.round))});
 S.log=S.log.filter(l=>l.type!=='scan');S.log.push(...hr.map((h,i)=>({type:'scan',t:new Date().toISOString(),proto:AX[i],pre:base,post:h,disc:disc[i],lvl:S.vuln[i]})));
 save();home('Профиль построен. Начинаем с уроков из скана, дальше курс подстроится под вашу реакцию.')}

/* ===== 5. Тренировочные протоколы ===== */
async function breathe(c,onCycle){const orb=$('#orb'),lb=$('#lbl'),ph=[['Вдох',4,1,60],['Пауза',2,1,0],['Выдох',6,.45,20]];
 while(c.alive){for(const[n,s,sc,v]of ph){if(!c.alive)return;lb.textContent=n;orb.style.transition=REDUCE?'none':`transform ${s}s ease-in-out`;orb.style.transform=`scale(${sc})`;
  for(let i=0;i<s&&c.alive;i++){if(v)vib(v);if(n==='Вдох')A.tone(300+i*60,.9,.03);if(n==='Выдох')A.tone(420-i*45,.9,.03);await sleep(1000)}}if(c.alive)onCycle?.()}}
async function reaction(c){const f=$('#task');f.innerHTML='<div class="field" id="fld"></div>';const fl=$('#fld'),rts=[];let miss=0;
 while(c.alive){await sleep(500+Math.random()*1200);if(!c.alive)break;const b=document.createElement('button');b.className='tgt';b.style.left=Math.random()*80+'%';b.style.top=Math.random()*80+'%';fl.append(b);
  b.setAttribute('aria-label','Цель');const t0=performance.now(),ok=await new Promise(r=>{const timer=setTimeout(()=>r(false),1500/(1+c.lvl));b.onclick=()=>{clearTimeout(timer);r(true)}});
  b.remove();if(!c.alive)return;ok?rts.push(performance.now()-t0):miss++;
  c.res={n:rts.length+miss,miss,rt:rts.length?Math.round(mean(rts)):''}
 }}

async function math(c){const box=$('#task');let ok=0,bad=0;
 while(c.alive){const a=rnd(10,40+Math.round(c.lvl*50)),b=rnd(3,9+Math.round(c.lvl*10)),x=rnd(2,9),ans=a+b*x,o=new Set([ans]);
  while(o.size<4)o.add(ans+rnd(1,9)*(Math.random()<.5?-1:1));const lim=Math.max(4,10-c.lvl*5)*1000;
  box.innerHTML=`<p class="q">${a} + ${b} × ${x}</p><div class="opts">${[...o].sort(()=>Math.random()-.5).map(v=>`<button data-v="${v}">${v}</button>`).join('')}</div><div class="bar"><i id="tm" style="width:100%"></i></div>`;
  const r=await new Promise(res=>{const t0=Date.now(),done=v=>{clearInterval(iv);res(v)};box.onclick=e=>e.target.dataset.v&&done(+e.target.dataset.v===ans);
   const iv=setInterval(()=>{if(!c.alive)return done(false);const f=(Date.now()-t0)/lim;$('#tm').style.width=(100-f*100)+'%';if(f>=1)done(false)},100)});
  if(!c.alive)return;r?ok++:bad++;c.lvl=clamp(c.lvl+(r?.03:-.03),.1,1);c.res={n:ok+bad,miss:bad,ok}
 }}

const SET={
 shield(c){const g=A.crowd();c.apply=()=>g.gain.setTargetAtTime(c.lvl*.7,A.ctx.currentTime,.4);c.apply();
  A.every(()=>{if(Math.random()<c.lvl+.2)A.click(c.lvl*.3)},1300);breathe(c,()=>{c.lvl=Math.min(1,c.lvl+.03);c.apply()})},
 booster(c){const n=A.noise('white'),f=A.filt('bandpass',1600,.6),g=A.gain(.08);n.connect(f);f.connect(g);
  const ch=[[220,261.6,329.6],[174.6,220,261.6],[196,261.6,329.6],[196,246.9,293.7]];let k=0;const cd=()=>ch[k++%4].forEach(fr=>A.tone(fr,6,.035));cd();A.every(cd,6000);
  A.every(()=>A.tone(2000+Math.random()*1500,.1,.03),2500);reaction(c)},
  peak(c){const g=A.crowd();g.gain.value=.25+c.lvl*.4;A.every(()=>A.click(.06),2000);let h=false;A.every(()=>{h=!h;A.tock(h?.22:.14)},1000);math(c)},
 async reset(c){const orb=$('#orb'),lb=$('#lbl'),st=Math.max(66,c.pre),x=A.ctx,mk=(f,pan)=>{const o=x.createOscillator(),p=x.createStereoPanner(),g=A.gain(.05);o.frequency.value=f;p.pan.value=pan;o.connect(p);p.connect(g);o.start();A.nodes.push(o);return o};
  mk(200,-1);const rr=mk(212,1),n=A.noise('brown');n.connect(A.gain(.05));const t0=Date.now(); // бинауральный бит 12→6 Гц (наушники)
  while(c.alive){const e=Math.min(1,(Date.now()-t0)/(c.length*1000)),bpm=st+(60-st)*e,p=60/bpm;rr.frequency.setTargetAtTime(206+6*(1-e),x.currentTime,.1);
   lb.textContent=Math.round(bpm)+' уд/мин · ритм упражнения';A.tone(55,.25,.25);vib(30);
   orb.style.transition=`transform ${p*.35}s ease-out`;orb.style.transform='scale(1)';await sleep(p*350);
   orb.style.transition=`transform ${p*.6}s ease-in`;orb.style.transform='scale(.6)';await sleep(p*650)}}};

const SHORT={shield:'Щит',booster:'Бустер',peak:'Пик',reset:'Сброс'};
const BRIEF={
 shield:{short:'Дыхание 4-2-6 и мягкий звук. Нагрузка подстраивается под вас.',steps:['Наденьте наушники и сядьте прямо, плечи расслаблены.','Следите за кругом: вдох — круг растёт (4 секунды), пауза (2 секунды), выдох — круг сжимается (6 секунд).','Звук будет нарастать. Если он мешает, нажмите «Мне некомфортно»: громкость и нагрузка снизятся.','Не нужно дышать «правильно». Просто возвращайтесь к кругу, когда отвлеклись.']},
 booster:{short:'Фон кофейни и быстрые задачи на внимание.',steps:['Включите наушники или колонки на тихой громкости.','Фон помогает сосредоточиться. Не выключайте его до конца сессии.','Нажимайте на появляющиеся персиковые круги как можно быстрее.','Промахи не страшны: сложность подстроится сама.']},
 peak:{short:'Арифметика на время под шум аудитории и тиканье часов.',steps:['Выбирайте ответ до того, как полоска времени закончится.','Шум и тиканье — это тренировка концентрации. Не отвлекайтесь на них, возвращайтесь к примеру.','Ошибка не отменяет сессию. Продолжайте.','Если становится тревожно, нажмите «Мне некомфортно».']},
 reset:{short:'Спокойный ритм без задач. Слушайте и дышите в удобном темпе.',steps:['Наденьте наушники и выберите комфортную громкость.','Круг показывает замедляющийся ритм упражнения, а не измеренный пульс.','Дышите свободно. Если хотите остановиться раньше, нажмите «Завершить».']}
};
function session(p,test){brief(p,test)}
function testSession(p){session(p,true)}
function localIntro(){const v=S.vuln,last=S.log.filter(l=>l.type==='session').at(-1);
 return {title:'Перед началом',intro:[v&&Math.max(...v)>0?`Самая заметная реакция в последнем скане — «${AX[v.indexOf(Math.max(...v))]}».`:'Устройтесь удобно и проверьте громкость в наушниках.',
  last?.disc>=6?'В прошлый раз было некомфортно. Снизьте нагрузку или остановитесь, если нужно.':'До и после занятия измерьте пульс. Можно ввести его вручную.']}}

SET.custom=()=>{};
function brief(p,test){showScreen('home');const b=metaOf(p);
 const intro=localIntro();
 html(`${test?'<p class="toast">Тестовый запуск: не учитывается в статистике, уроках и расписании.</p>':''}<div class="run-head">${ICON[b.base]||''}<button id="back" class="plain">На главную ${icon('right')}</button></div>
 <h2>${esc(b.n)}</h2><p class="m">${esc(b.short||'')}</p>
 <div class="section-title"><h3>Длительность</h3>${PR[p]?durationPicker():duration(p)+' мин'}</div>
 <section class="card"><h3>Использовать камеру для измерения пульса?</h3>
 <label class="row"><span class="switch"><input type="checkbox" id="lessonCamera" ${HRM.connected()?'disabled':''}><span></span></span> Включить на этот урок</label>
 <p class="m">${HRM.connected()?'Подключён Bluetooth-датчик. Камера не нужна.':'По умолчанию — ручной ввод. Камера оценивает пульс по лицу, результат может быть неточным. Видео обрабатывается на устройстве и не сохраняется.'}</p></section>
 <div class="card hero"><h3>${intro.title}</h3>${intro.intro.map(x=>`<p>${esc(x)}</p>`).join('')}</div>
 <div class="card"><h2>Как проходить</h2><ol class="steps">${b.steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>
 <button id="go">Начать</button>`);
 bindDuration(p);

  $('#back').onclick=()=>home();$('#go').onclick=()=>sessionRun(p,test,$('#lessonCamera').checked);
}
function withPre(p,cb){
 if(!HRM.connected())return pulseForm(metaOf(p).n+': пульс до',false,cb);
 html(`<h2>${esc(metaOf(p).n)}</h2><p class="m">Измеряем пульс в покое. Сидите спокойно.</p><div id="cd" class="cd">10</div><button id="leave" class="ghost">Прервать</button>`);
 $('#leave').onclick=()=>cancelPractice();const stop=sensorSample(),cd=$('#cd');let k=10;
 const iv=setInterval(()=>{cd.textContent=--k;if(k>0)return;clearInterval(iv);const v=med(stop())||HRM.fresh();
  if(v)cb(v);else pulseForm('Датчик не передал пульс покоя. Введите значение вручную.',false,cb)},1000);
 practice.signal.addEventListener('abort',()=>{clearInterval(iv);stop()},{once:true})}

function discForm(post,cb){
 html(`<h2>Как вы себя чувствуете?</h2><p class="m">Пульс после сессии записан с датчика: ${post} уд/мин.</p>${discomfort()}<button id="ok">Дальше</button><button id="leave" class="ghost">Прервать</button>`);
 $('#leave').onclick=()=>cancelPractice();
 $('#ds').oninput=e=>$('#dv').textContent=e.target.value;$('#ok').onclick=()=>cb(post,+$('#ds').value)}
function sessionRun(p,test,camera=false){const signal=beginPractice(),base=metaOf(p).base,cust=PR[p]?null:findCustom(p);
 const useCamera=practice.camera=camera&&!HRM.connected();
 try{A.init()}catch{return cancelPractice('Звук недоступен. Проверьте настройки браузера.')}
 withPre(p,pre=>{if(signal.aborted)return;const LEN=duration(p)*60;const orbOn=PR[base]?PR[base].orb:!!(cust&&(cust.sound||[]).includes('дыхание'));
  const c={p:base,length:LEN,pid:p,test:!!test,custom:cust?cust.id:null,pre,alive:true,lvl:S.lv[base]??.2,eases:0,auto:0,res:{}};
  html(`<div class="run-head"><h2>${esc(metaOf(p).n)}</h2><span class="timer" id="remaining" role="timer"></span></div><p id="tl" class="lbl" style="text-align:center;min-height:3.2em;padding:0 12px"></p><div class="stage ${orbOn?'':'hide'}"><div class="orb" id="orb" role="img" aria-label="Дыхательный круг: вдох растёт, выдох сжимается"></div><div class="lbl" id="lbl" aria-live="polite"></div></div><div id="task"></div>
  <div class="session-foot"><p class="m" id="hrl" aria-live="polite" style="text-align:center"></p><canvas id="ecg" height="90" style="width:100%;display:block"></canvas><p class="m" id="ecgh" style="text-align:center"></p><div class="bar"><i id="pg"></i></div><div class="row"><button id="ease" class="ghost">Мне некомфортно</button><button id="end">Завершить</button></div></div>`);
  const t0=Date.now();let iv;navigator.wakeLock?.request('screen').then(w=>{if(c.alive)c.wl=w;else w.release()}).catch(()=>{});
  const cleanup=()=>{c.alive=false;clearInterval(iv);clearInterval(c.samp);clearInterval(c.tlTimer);c.wl?.release()};
  signal.addEventListener('abort',cleanup,{once:true});
  const end=()=>{if(!c.alive)return;signal.removeEventListener('abort',cleanup);cleanup();A.stop();stopLayers();R.stop();c.duration_s=Math.min(LEN,Math.round((Date.now()-t0)/1000));finish(c)};
  $('#end').onclick=end;$('#ease').onclick=()=>{c.eases++;c.lvl*=.7;c.apply?.();A.master.gain.value*=.7;if(CUST_AUDIO)CUST_AUDIO.volume*=.7;$('#ease').textContent='Нагрузка снижена · '+c.eases};

  c.hrs=[];c.gaps=0;
  const hrl=$('#hrl');
   const tick=()=>{if(!c.alive)return;const sec=Math.round((Date.now()-t0)/1000),ble=HRM.fresh(),b=ble??(useCamera&&!HRM.connected()?R.bpm():null),src=ble?'ble':'cam';ecgPush(c,b);
    if(b)c.lastOk=Date.now();else if(Date.now()-(c.lastOk||t0)>20000){window.__abort&&window.__abort('Урок остановлен: датчик не передаёт пульс. Проверьте контакт и начните заново.');return}
   if(b){c.hrs.push([sec,b,src]);hrl.textContent='Пульс: '+b+' уд/мин'+(ble?' (датчик)':'');
    if(S.base&&b>S.base*1.15&&base!=='reset'&&c.hrs.length>3){c.lvl*=.85;c.auto++;c.apply?.()}}
   else{c.gaps++;hrl.textContent='Пульс: нет сигнала'+(HRM.connected()?' от датчика':', смотрите в камеру')}};
  const start=()=>{c.samp=setInterval(tick,1500)}; // запись каждые 1,5 с
  if(HRM.connected()){hrl.textContent='Пульс: датчик подключён';start()}
   else if(useCamera)R.start().then(()=>{if(!c.alive)return;hrl.textContent='Пульс: сбор данных…';start()}).catch(()=>{if(!c.alive)return;R.stop();hrl.textContent='Камера недоступна. Введите пульс после занятия вручную.'});
  else{hrl.textContent='Пульс до занятия: '+pre+' уд/мин';$('#ecg').hidden=true}

  setTimeout(()=>{if(c.alive){(SET[base]||SET.custom)(c);if(cust)startLayers(cust)}},50); // orb: старт с scale(.45) из CSS
  const pg=$('#pg'),remaining=$('#remaining');
  const clock=()=>{const elapsed=(Date.now()-t0)/1000,left=Math.max(0,Math.ceil(LEN-elapsed));
   pg.style.width=100*Math.min(elapsed/LEN,1)+'%';remaining.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');if(!left)end()};
  iv=setInterval(clock,250);clock();startTimeline(c,cust,t0)})}

let CUST_AUDIO=null,layerVersion=0,previewTimer=null;
function stopPreview(){clearTimeout(previewTimer);previewTimer=null;A.stop();stopLayers()}
function previewLayers(protocol){
 stopPreview();A.init();startLayers(protocol);
 previewTimer=setTimeout(()=>{stopPreview();const status=$('#edSt');if(status)status.textContent=''},12000);
}
function startLayers(cust){
 const snd=cust.sound||[],vis=cust.visual||[];
 if(snd.includes('гул')){const g=A.crowd();g.gain.value=.35;A.every(()=>{if(g.mod)g.mod.gain.setTargetAtTime(.25+Math.random()*.75,A.ctx.currentTime,.09)},170)}
 if(snd.includes('тиканье'))A.every(()=>A.tock(.18),1000);
 if(snd.includes('шелест'))A.every(()=>{const n=A.noise('white'),f=A.filt('bandpass',4500,.9),g=A.gain(0);n.connect(f);f.connect(g);
  const t=A.ctx.currentTime;g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.0001,t+.15);setTimeout(()=>{try{n.stop()}catch(e){}},200)},600);
 if(snd.includes('дыхание'))A.every(()=>A.tone(220,1.2,.03),3000);
 if(vis.includes('мягкое свечение'))document.body.insertAdjacentHTML('beforeend','<div class="vis v1 custom-glow"></div>');
 if(cust.sound_file)playLinkedFile(cust.sound_file)}
async function playLinkedFile(id){
 const version=layerVersion;
 try{const rec=await Account.file(id);
  if(!A.alive||version!==layerVersion)return;
  if(!rec&&(!/^[a-zA-Z0-9_-]+$/.test(id)||!S.pubFiles?.some(f=>f.id===id)))return;
  const url=rec?URL.createObjectURL(rec.blob):SHARED_API+'/files/'+id;
  CUST_AUDIO=new Audio(url);CUST_AUDIO.loop=true;CUST_AUDIO.volume=S.set.vol*.5;CUST_AUDIO.play().catch(()=>{})}catch(e){}}
function stopLayers(){
 layerVersion++;
 document.querySelectorAll('.custom-glow').forEach(e=>e.remove());
 if(CUST_AUDIO){CUST_AUDIO.pause();if(CUST_AUDIO.src.startsWith('blob:'))URL.revokeObjectURL(CUST_AUDIO.src);CUST_AUDIO=null}}
function startTimeline(c,cust,t0){
 if(!cust||!cust.timeline||!cust.timeline.length)return;
 c.tlTimer=setInterval(()=>{
  const e=(CUST_AUDIO&&!CUST_AUDIO.paused)?CUST_AUDIO.currentTime:(Date.now()-t0)/1000;let cur=null;
  for(const it of cust.timeline) if(it.t<=e) cur=it;
  if(cur&&cur!==c.tlCur){c.tlCur=cur;const el=$('#tl');if(el)el.textContent=cur.text}
 },250)}
function ecgPush(c,b){
 c.ecg=c.ecg||[];
 const recent=c.ecg.filter(v=>v!=null).slice(-5);
 const med=recent.length?[...recent].sort((x,y)=>x-y)[recent.length>>1]:null;
 const ok=(b!=null)&&(med==null||Math.abs(b-med)<=15);
 c.ecg.push(ok?b:null); if(c.ecg.length>60)c.ecg.shift();
 ecgDraw(c);
 const last=c.ecg.slice(-6);const valid=last.filter(v=>v!=null);
 let hint='';
 if(last.slice(-3).every(v=>v==null)) hint=HRM.connected()?'Датчик молчит: прижмите его к пальцу посильнее.':'Нет сигнала: посмотрите в камеру и не двигайтесь.';
 else if(valid.length>=4){const mean=valid.reduce((a,v)=>a+v,0)/valid.length;const sd=Math.sqrt(valid.reduce((a,v)=>a+(v-mean)**2,0)/valid.length);
  if(sd>6) hint='Не шевелите палец: сигнал прыгает.';}
 const el=$('#ecgh'); if(el) el.textContent=hint;
}
function ecgDraw(c){
 const cv=$('#ecg'); if(!cv||!c.ecg)return;
 const dpr=devicePixelRatio||1,W=cv.clientWidth||340,H=90;cv.width=W*dpr;cv.height=H*dpr;
 const x=cv.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);
 x.strokeStyle=cssv('--ln');x.lineWidth=1;[50,100,150].forEach(v=>{const y=H-((v-40)/160)*H;x.beginPath();x.moveTo(0,y);x.lineTo(W,y);x.stroke()});
 x.strokeStyle=cssv('--ac');x.lineWidth=2;x.beginPath();let pen=false;
 c.ecg.forEach((v,i)=>{if(v==null){pen=false;return}const px=i*(W/60),py=H-((v-40)/160)*H;pen?x.lineTo(px,py):x.moveTo(px,py);pen=true});
 x.stroke();
}
function finishTest(c,post,disc){
 S.tests=S.tests||[];S.tests.push({t:new Date().toISOString(),pid:c.pid,pre:c.pre,post,disc,v:APP_VER});save();
 showScreen('lib');
 html(`<h2>Тест завершён</h2><div class="card"><p>Протокол: ${esc(metaOf(c.pid).n)}</p><p class="m">Пульс: ${c.pre} → ${post} уд/мин, дискомфорт ${disc}/10.</p>
  <p class="m">Тестовый запуск не учитывается в статистике, уроках и расписании.</p></div>
  <div class="row"><button id="tAgain">Ещё раз</button><button id="tLib" class="ghost">В библиотеку</button></div>`);
 $('#tAgain').onclick=()=>testSession(c.pid);$('#tLib').onclick=()=>lib('proto')}
function finish(c){const afterForm=cb=>{const post=HRM.connected()&&(med(c.hrs.filter(x=>x[0]>=c.duration_s-15).map(x=>x[1]))||HRM.fresh());if(post)discForm(post,cb);else pulseForm('Пульс после занятия',true,cb)};
afterForm((post,disc)=>{
 if(c.test){finishTest(c,post,disc);return}
 const good=disc<=4&&c.eases<=1;S.lv[c.p]=clamp(c.lvl+(good?.05:-.08),.1,1);
 S.log.push({type:'session',duration_s:c.duration_s,v:APP_VER,t:new Date().toISOString(),day:curDay(),lesson:curDay(),planned:(S.plan&&(curDay()-(S.courseStart||0))<=14)?S.plan[curDay()-(S.courseStart||0)]:null,proto:c.p,custom:c.custom||null,pre:c.pre,post,disc,lvl:+c.lvl.toFixed(2),eases:c.eases+c.auto,hr_series:c.hrs||[],hr_gaps:c.gaps||0,n:c.res.n??'',miss:c.res.miss??'',rt:c.res.rt??'',ok:c.res.ok??''});
 save();summary(S.log.at(-1))})}

/* ===== 6. Экраны, графики ===== */
const lessonCount=()=>S.log.filter(l=>l.type==='session').length;
const curDay=()=>lessonCount()+1;
// Первые 4 урока — из скана. Дальше протокол подстраивается под реакцию на прошлый урок.
const PROTOS_OK=['shield','booster','peak','reset'];
function nextLesson(){
 const n=curDay(),k=n-(S.courseStart||0);
 const sc=(S.schedule||[]).find(x=>x.lesson===n-(S.courseStart||0));
 if(sc){const pid=(PR[sc.id]||findCustom(sc.id))?sc.id:'shield';return {n,proto:pid,why:'Расписание: '+metaOf(pid).n+(sc.note?' — '+sc.note:'')}};
 if(!S.vuln)return {n,proto:null,why:'Сначала пройдите сенсорный лабиринт.'};
 const rank=S.vuln.map((_,i)=>i).sort((a,b)=>S.vuln[b]-S.vuln[a]);
 if(k<=4||!lessonCount())return {n,proto:PROTOS_OK.includes(S.plan?.[k])?S.plan[k]:AXP[rank[0]],why:`По результатам сканирования: ${AX[rank[0]].toLowerCase()} — ${S.vuln[rank[0]]}%.`};
 const last=S.log.filter(l=>l.type==='session').at(-1),d=last.post-last.pre;
 if(last.disc>=6||d>=5)return {n,proto:last.proto==='reset'?'shield':'reset',why:'В прошлый раз пульс вырос или было неприятно, поэтому урок спокойнее.'};
 const harder=last.disc<=3&&d<=0;
 const order=harder?['booster','peak'].concat(rank.map(i=>AXP[i])):rank.map(i=>AXP[i]).concat(['shield','booster','peak']);
 return {n,proto:order.find(x=>x!==last.proto)||'shield',
  why:harder?'Пульс не вырос, дискомфорт был низким. Попробуем чуть сложнее.':'Продолжаем по главному спектру, протоколы чередуются.'}}
function radar(cv,v,v0){const n=v.length,x=cv.getContext('2d'),W=cv.width=400,H=cv.height=340,cx=200,cy=170,R0=72;
 const pt=(i,k)=>{const t=i*2*Math.PI/n;return [cx+Math.sin(t)*R0*k,cy-Math.cos(t)*R0*k]};
 x.clearRect(0,0,W,H);x.strokeStyle=cssv('--ln');x.fillStyle=cssv('--mu');x.font='12px system-ui';x.textAlign='center';
 for(const k of[.25,.5,.75,1]){x.beginPath();for(let i=0;i<n;i++){const[a,b]=pt(i,k);i?x.lineTo(a,b):x.moveTo(a,b)}x.closePath();x.stroke()}
 for(let i=0;i<n;i++){const[a,b]=pt(i,1),[lx,ly]=pt(i,1.2);x.beginPath();x.moveTo(cx,cy);x.lineTo(a,b);x.stroke();
  const sx=Math.sin(i*2*Math.PI/n);x.textAlign=Math.abs(sx)<.2?'center':sx>0?'left':'right';x.fillText(`${AX[i]} ${v[i]}%`,lx,ly+4)}
 if(v0){x.beginPath();v0.forEach((s,i)=>{const[a,b]=pt(i,s/100);i?x.lineTo(a,b):x.moveTo(a,b)});x.closePath();x.setLineDash([5,4]);x.strokeStyle=cssv('--wr');x.lineWidth=2;x.stroke();x.setLineDash([])}
 x.beginPath();v.forEach((s,i)=>{const[a,b]=pt(i,s/100);i?x.lineTo(a,b):x.moveTo(a,b)});x.closePath();x.fillStyle=cssv('--ac')+'44';x.fill();x.strokeStyle=cssv('--ac');x.lineWidth=2;x.stroke()}
function dyn(cv){const x=cv.getContext('2d'),W=cv.width=340,H=cv.height=160,L=S.log.filter(l=>l.type==='session');x.clearRect(0,0,W,H);x.fillStyle=cssv('--mu');x.font='13px system-ui';
 if(L.length<2){x.textAlign='center';x.fillText('График появится после двух тренировок',W/2,H/2);return}
 const all=L.flatMap(l=>[l.pre,l.post]),lo=Math.min(...all)-5,hi=Math.max(...all)+5,X=i=>20+i*(W-40)/(L.length-1),Y=v=>H-20-(v-lo)/(hi-lo)*(H-40);
 [['pre',cssv('--mu')],['post',cssv('--ac')]].forEach(([k,col])=>{x.beginPath();x.strokeStyle=col;x.lineWidth=2;L.forEach((l,i)=>i?x.lineTo(X(i),Y(l[k])):x.moveTo(X(i),Y(l[k])));x.stroke()});
 x.textAlign='left';x.fillText('серый — до, голубой — после (уд/мин)',8,14)}
const ICON={shield:'<svg class="pico" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l16 6v12c0 10-7 18-16 22C15 40 8 32 8 22V10z" fill="none" style="stroke:var(--ac)" stroke-width="2.4"/></svg>',
 booster:'<svg class="pico" viewBox="0 0 48 48" aria-hidden="true"><path d="M4 30c5-8 9-8 14 0s9 8 14 0 8-6 12 0" fill="none" style="stroke:var(--mint)" stroke-width="2.4" stroke-linecap="round"/></svg>',
 peak:'<svg class="pico" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="none" style="stroke:var(--wr)" stroke-width="2.4"/><path d="M24 12v12l8 5" fill="none" style="stroke:var(--wr)" stroke-width="2.4" stroke-linecap="round"/></svg>',
 reset:'<svg class="pico" viewBox="0 0 48 48" aria-hidden="true"><path d="M30 6a18 18 0 1 0 12 26A14 14 0 0 1 30 6z" fill="none" style="stroke:var(--lav)" stroke-width="2.4"/></svg>'};

/* ===== 7. Экспорт CSV ===== */
function csv(){const H='type,time,day,protocol,hr_pre,hr_post,hr_delta,discomfort,level,eases,trials,errors,mean_rt_ms,correct,duration_s\n';
 const rows=S.log.map(l=>[l.type,l.t,l.day??'',l.proto,l.pre,l.post,l.post-l.pre,l.disc,l.lvl,l.eases??'',l.n??'',l.miss??'',l.rt??'',l.ok??'',l.duration_s??''].join(',')).join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+H+rows],{type:'text/csv'}));a.download='snr_os_'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}

/* ===== 8. Аналитика ===== */
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN,
 sd=a=>{if(a.length<2)return NaN;const m=mean(a);return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1))},
 slope=a=>{const n=a.length;if(n<3)return NaN;const mx=(n-1)/2,my=mean(a);let u=0,d=0;a.forEach((y,i)=>{u+=(i-mx)*(y-my);d+=(i-mx)**2});return u/d}, // МНК-наклон на сессию
 f1=(x,d=1)=>Number.isFinite(x)?(+x.toFixed(d)).toString().replace('.',','):'—';
function lines(cv,ser,o={}){const dpr=devicePixelRatio||1,W=340,H=170;cv.width=W*dpr;cv.height=H*dpr;const x=cv.getContext('2d');x.scale(dpr,dpr);x.font='11px system-ui';
 const all=ser.flatMap(s=>s.v).filter(Number.isFinite);if(!all.length){x.fillStyle=cssv('--mu');x.textAlign='center';x.fillText('Недостаточно данных',W/2,H/2);return}
 const lo=o.lo??Math.min(...all)-1,hi=o.hi??Math.max(...all)+1,N=Math.max(...ser.map(s=>s.v.length)),X=i=>32+i*(W-44)/Math.max(1,N-1),Y=v=>H-22-(v-lo)/((hi-lo)||1)*(H-44);
 x.strokeStyle=cssv('--ln');x.fillStyle=cssv('--mu');x.textAlign='right';[lo,(lo+hi)/2,hi].forEach(g=>{x.beginPath();x.moveTo(34,Y(g));x.lineTo(W-6,Y(g));x.stroke();x.fillText(f1(g,0),30,Y(g)+4)});
 ser.forEach((q,k)=>{x.strokeStyle=x.fillStyle=q.c;x.lineWidth=2;x.beginPath();let st=0;q.v.forEach((y,i)=>{if(Number.isFinite(y)){st?x.lineTo(X(i),Y(y)):x.moveTo(X(i),Y(y));st=1}});x.stroke();q.v.forEach((y,i)=>{if(Number.isFinite(y)){x.beginPath();x.arc(X(i),Y(y),4,0,7);x.fill()}});x.textAlign='left';x.fillText(q.n,20+ser.slice(0,k).reduce((a,t)=>a+x.measureText(t.n).width+12,0),12)})}
const COL={shield:cssv('--ac'),booster:cssv('--mint'),peak:cssv('--wr'),reset:cssv('--lav')};
function stats(){showScreen('stats');const lastHR=[...S.log].reverse().find(l=>l.type==='session'&&l.hr_series?.length)?.hr_series;
 const L=S.log.filter(l=>l.type==='session'),D=L.map(l=>l.post-l.pre),dz=mean(D)/sd(D);
 const P=[...Object.keys(PR),'custom'];
 const rows=P.map(p=>{const q=L.filter(l=>l.proto===p);if(!q.length)return'';const d=q.map(l=>l.post-l.pre);
  return `<tr><td>${SHORT[p]||'Другие'}</td><td>${q.length}</td><td>${f1(mean(d))}${Number.isFinite(sd(d))?'±'+f1(sd(d)):''}</td><td>${f1(mean(q.map(l=>l.disc)))}</td><td>${f1(q[0].lvl*100,0)}→${f1(q.at(-1).lvl*100,0)}</td></tr>`}).join('');
 const m=(k,v)=>`<div><span class="m">${k}</span><b>${v}</b></div>`;
 const nM=L.reduce((a,l)=>a+(l.hr_series?.length||0),0)+S.scans.reduce((a,x)=>a+(x.raw?.flat().length||0),0);
 const nD=new Set(L.map(l=>new Date(l.t).toDateString())).size;

 const calendarDay=stamp=>{const d=new Date(stamp);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000};
 const wt0=L.length?calendarDay(L[0].t):0;const wk={};L.forEach(l=>{const w=Math.floor((calendarDay(l.t)-wt0)/7)+1;(wk[w]??=[]).push(l)});
 const weeksCard=`<div class="card"><h2>По неделям</h2>${L.length?`<div class="sc"><table><tr><th>Неделя</th><th>Сессий</th><th>Δ пульса</th><th>Диском.</th></tr>${Object.keys(wk).map(w=>{const q=wk[w];return `<tr><td>${w}</td><td>${q.length}</td><td>${f1(mean(q.map(l=>l.post-l.pre)))}</td><td>${f1(mean(q.map(l=>l.disc)))}</td></tr>`}).join('')}</table></div>`:'<p class="m">Пока нет сессий.</p>'}<p class="m">Это просто записи по неделям, без выводов о причинах.</p></div>`;
 const historyRows=L.slice().reverse().map((l,i)=>`<tr><td>${L.length-i}</td><td>${new Date(l.t).toLocaleString('ru',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</td><td>${esc(l.custom?protoName(l.custom):SHORT[l.proto]||l.proto)}</td><td>${f1(l.duration_s,0)}</td><td>${l.pre} → ${l.post}</td><td>${l.disc}/10</td></tr>`).join('');
 html(`<h2>Аналитика</h2>${L.length?`<div class="card hero"><div class="summary-grid">${m('Уроков',L.length)}${m('Дней практики',nD)}${m('Δ пульса, уд/мин',f1(mean(D)))}${m('Дискомфорт',f1(mean(L.map(l=>l.disc)))+' / 10')}</div>
 <p class="m">Средние значения за все занятия. Минус означает, что пульс после занятия ниже.${L.length>=10&&Number.isFinite(dz)?' Эффект d: '+f1(dz,2)+'.':''}</p></div>
 <section class="card"><h2>История уроков</h2><div class="sc history"><table><thead><tr><th>№</th><th>Дата</th><th>Протокол</th><th>Секунды</th><th>Пульс</th><th>Дискомфорт</th></tr></thead><tbody>${historyRows}</tbody></table></div></section>
 ${L.length>1?`<div class="report-grid"><div class="card"><h3>Изменение пульса, уд/мин</h3><canvas id="c2"></canvas></div><div class="card"><h3>Нагрузка, %</h3><canvas id="c1"></canvas></div><div class="card"><h3>Дискомфорт, 0–10</h3><canvas id="c3"></canvas></div></div>`:'<p class="m">Графики появятся после второго занятия.</p>'}
 <div class="report-grid">${weeksCard}<section class="card"><h2>По протоколам</h2><div class="sc"><table><tr><th>Режим</th><th>N</th><th>Δ пульса</th><th>Диском.</th><th>Нагрузка, %</th></tr>${rows}</table></div></section></div>`:
 `<section class="card empty">${icon('stats')}<h2>Ваши первые результаты</h2><p class="m">Завершите один урок, чтобы увидеть изменения пульса, уровень нагрузки и историю занятий.</p><button id="bk">Выбрать тренировку</button></section>`}
 ${S.scans.length>1?'<div class="card"><h2>Первый и последний сканы</h2><p class="m">Пунктир — первый скан.</p><canvas id="c4"></canvas></div>':''}
 ${lastHR?'<div class="card"><h2>Последняя запись пульса</h2><p class="m">Измерения во время занятия, уд/мин</p><canvas id="c5"></canvas></div>':''}
 <details class="card"><summary>Выгрузка CSV</summary><p class="m">Замеров в записях и пробах: ${nM}. Предыдущих курсов: ${S.courses.length}.</p><div class="row"><button class="ghost" id="csv">Сессии и пробы</button><button class="ghost" id="csv2">По урокам</button><button class="ghost" id="csv3">Пульс по секундам</button></div></details>`);
 $('#csv').onclick=csv;$('#csv2').onclick=csvDaily;$('#csv3').onclick=csvHR;
 const ser=f=>P.map(p=>({n:SHORT[p]||'Другие',c:COL[p]||cssv('--mu'),v:L.map(l=>l.proto===p?f(l):null)})).filter(q=>q.v.some(Number.isFinite));
 if(L.length>1){

 lines($('#c1'),ser(l=>l.lvl*100),{lo:0,hi:100});lines($('#c2'),[{n:'Δ',c:cssv('--ac'),v:D}]);lines($('#c3'),ser(l=>l.disc),{lo:0,hi:10});
 }
 if(S.scans.length>1)radar($('#c4'),S.scans.at(-1).vuln,S.scans[0].vuln);if(lastHR)lines($('#c5'),[{n:'уд/мин',c:cssv('--wr'),v:lastHR.map(x=>x[1])}]);
 if($('#bk'))$('#bk').onclick=()=>home()}
function csvDaily(){const g={};S.log.filter(l=>l.type==='session').forEach(l=>(g[l.day+'|'+l.proto]??=[]).push(l));
 const n=x=>Number.isFinite(x)?+x.toFixed(2):'',H='lesson,protocol,sessions,hr_pre_mean,hr_post_mean,hr_delta_mean,discomfort_mean,level_end,mean_rt_ms\n';
 const rows=Object.entries(g).sort((a,b)=>parseInt(a[0])-parseInt(b[0])).map(([k,q])=>{const[d,p]=k.split('|'),pre=mean(q.map(l=>l.pre)),post=mean(q.map(l=>l.post));
  return [d,p,q.length,n(pre),n(post),n(post-pre),n(mean(q.map(l=>l.disc))),q.at(-1).lvl,n(mean(q.map(l=>l.rt).filter(Number.isFinite)))].join(',')}).join('\n');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+H+rows],{type:'text/csv'}));a.download='snr_os_daily_'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}

/* ===== 9. Онбординг, главный экран, итог сессии, настройки ===== */

const streak=()=>{const f=d=>d.toLocaleDateString('sv'),s=new Set(S.log.filter(l=>l.type==='session').map(l=>f(new Date(l.t))));let n=0,d=new Date();if(!s.has(f(d)))d.setDate(d.getDate()-1);while(s.has(f(d))){n++;d.setDate(d.getDate()-1)}return n};

const kv=(k,v)=>`<div><span class="m">${k}</span><b>${v}</b></div>`;
function summary(l){showScreen('home');const d=l.post-l.pre,t=d<0?'Пульс после занятия ниже.':d>0?'Пульс после занятия выше.':'Пульс не изменился.';

 html(`<h2>Урок ${l.lesson} завершён</h2><div class="card hero"><span class="m">${esc(metaOf(l.custom||l.proto).n)} · ${l.duration_s} с</span><div class="big">${d>0?'+':''}${d}</div><p class="m">уд/мин (${l.pre} → ${l.post})</p><p>${t}</p><div class="row kv">${kv('Дискомфорт',l.disc+'/10')}${l.hr_series?.length?kv('Средний в сессии',Math.round(mean(l.hr_series.map(x=>x[1])))+' уд/мин'):''}${kv('Нагрузка',Math.round(l.lvl*100)+'%')}${kv('Серия',streak()+' дн.')}</div>${l.n?`<p>Выполнено: ${l.n-l.miss} из ${l.n}${l.rt?' · Реакция: '+l.rt+' мс':''}</p>`:''}</div><button id="ok">Готово</button>`);
 $('#ok').onclick=()=>home(l.lesson?`Урок ${l.lesson} засчитан.`:'')}
function settings(){showScreen('set');html(`<h2>Настройки</h2>
 <section class="card account-card"><h3>${icon('account')} Локальный аккаунт</h3>
 <div class="account-id"><span>ID: <strong>${Account.id}</strong></span><button class="plain" id="copyId">Скопировать ID</button></div>
 <p class="m">Для входа на другом устройстве сохраните зашифрованную копию. Для её открытия понадобится ваш пароль.</p>
 <div class="row"><button id="bk1">Сохранить копию</button><button class="ghost" id="logout">Выйти из аккаунта</button></div></section>
 <form class="card identity" id="identity"><h3>Профиль и Сенс</h3><label>Логин<input type="text" id="profileLogin" maxlength="30" autocomplete="off" value="${esc(S.set.username)}"></label>${identityFields(S.set)}
 <div class="row"><button>Сохранить профиль</button><span role="status" id="identityStatus"></span></div></form>
 <div class="card"><h3>Длительность базовых уроков</h3>${durationPicker()}<label for="vol">Громкость: <b id="vv">${Math.round(S.set.vol*100)}</b>%</label><input id="vol" type="range" min="10" max="100" value="${S.set.vol*100}">

 <label><input type="checkbox" id="vb" ${S.set.vib?'checked':''}> Вибрация в такт дыханию (Android)</label>
 </div>
 <details class="card"><summary>Датчик пульса (Bluetooth)</summary><p class="m" id="bst"></p>
 <div class="row"><button id="bc"></button></div>
 <p class="m">В Chrome на ПК или Android выберите строку SNR-HR (ESP32) или другой датчик Heart Rate, затем нажмите «Подключить». Надпись «подключено» в окне браузера ещё не означает, что сайт получает пульс.</p></details>
  <button id="setupAgain" class="ghost">Повторить знакомство с Сенсом</button>
 <details class="card"><summary>Тема</summary><div class="row"><button id="th1" class="${S.set.theme==='light'?'ghost':''}">Тёмная</button><button id="th2" class="${S.set.theme==='light'?'':'ghost'}">Светлая</button></div></details>
 <details class="card"><summary>Восстановление данных</summary><p class="m">Зашифрованная копия включает историю, настройки, протоколы и локальные файлы библиотеки. Здесь можно восстановить копию этого аккаунта или импортировать старый JSON.</p>
 <div class="row"><button id="bk2" class="ghost">Восстановить из файла</button></div>
 <input type="file" id="bkf" accept="application/json" hidden></details>
 <details class="card"><summary>Дополнительные протоколы</summary><p class="m">Загрузите общий каталог вручную. При запуске протокола с сетевым звуком приложение запросит аудиофайл из библиотеки.</p>
 <button class="ghost" id="sync">Обновить каталог</button><p class="m" role="status" id="syncStatus"></p></details>
 ${scheduleCard()}
 <details class="card"><summary>Словарик: что означают термины</summary><dl class="gl">
 <dt>Сенсорный профиль</dt><dd>Реакция на звук, свет и давление времени. Чем дальше точка от центра, тем сильнее реакция в пробе.</dd>
 <dt>Уязвимость, %</dt><dd>Насколько сильно организм реагирует на этот тип ситуации: 0 — почти нет реакции, 100 — сильная.</dd>
 <dt>Дискомфорт, 0–10</dt><dd>Ваша оценка: 0 — всё нормально, 10 — очень неприятно.</dd>
 <dt>Нагрузка, %</dt><dd>Насколько сильный раздражитель вы выдерживаете спокойно. Растёт, если сессии проходят легко.</dd>
 <dt>Δ пульса</dt><dd>Пульс после сессии минус пульс до. Минус — пульс снизился.</dd>
 <dt>Эффект d</dt><dd>Насколько заметно изменение пульса по сравнению с разбросом. Верить ему стоит только при 10 и более сессиях.</dd>
 <dt>Протокол</dt><dd>Один тип тренировки: «Щит», «Бустер», «Пик» или «Сброс».</dd>
 <dt>Дыхание 4-2-6</dt><dd>Вдох 4 секунды, пауза 2, выдох 6. Длинный выдох помогает успокоиться.</dd>
 <dt>Габитуация</dt><dd>Привыкание: мозг перестаёт бурно реагировать на безопасный повторяющийся сигнал.</dd>
 <dt>Бинауральный бит</dt><dd>Звук, где каждое ухо слышит немного разную частоту. Работает только в наушниках.</dd>
</dl></details>
 <details class="card"><summary>Установка на экран</summary><p class="m">Установленное приложение открывается полноэкранно и работает без интернета.</p>
 <p class="m">Android: Chrome → меню ⋮ → «Установить приложение».</p>
 <p class="m">iPhone: Safari → «Поделиться» → «На экран «Домой»».</p>
 <button id="inst" class="ghost" ${deferredInstall?'':'hidden'}>Установить приложение</button></details>
 <details class="card"><summary>Администратор</summary>${(S.admin&&ADMIN_PW)?'<p class="m">Вход выполнен.</p><label class="switch"><input aria-label="Предпросмотр" type="checkbox" id="pv" '+(S.preview?'checked':'')+'><span></span></label> Предпросмотр: приложение как у пользователя<div class="row"><button id="chk" class="ghost">Проверить сервер</button><button id="alo" class="ghost">Выйти из режима администратора</button></div><p class="m" id="chkm"></p>':'<p class="m">Доступ к публикации в общей библиотеке. Здесь нужен отдельный пароль, который проверяет сервер. Не вводите пароль локального аккаунта.</p><label for="apw">Пароль администратора</label><input id="apw" type="password" autocomplete="off"><button id="ali">Войти</button><p class="m" id="alm"></p>'}</details>
 <details class="card"><summary>О приложении</summary><p class="m">СНР OS · Версия ${APP_VER}. Сенсорная нейропластическая рекалибровка. Исследовательский инструмент, не медицинское изделие.</p></details>
 <details class="card"><summary>Политика данных</summary><p class="m">ID хранится в этом браузере. История, пульс, сканы, настройки и локальная библиотека зашифрованы. Пароль аккаунта не отправляется на сервер.</p>
 <p class="m">Приложение подбирает уроки и вступления на устройстве и не отправляет данные в ИИ. Сервер библиотеки используется для загрузки каталога и общих аудиофайлов, проверки отдельного пароля администратора и публикации протоколов.</p>
 <p class="m">Для переноса аккаунта нужен пароль и зашифрованная копия. Восстановить забытый пароль нельзя. CSV выгружается без шифрования. Очистка данных сайта удалит все местные аккаунты. Кнопка ниже удалит только ваш аккаунт из этого браузера.</p>
 <button id="wipe" class="ghost">Удалить мой аккаунт с устройства</button></details>
 <button id="ob" class="ghost">Как это работает</button>`);
 bindDuration();
 Account.bind();
 $('#sync').onclick=async e=>{
  const status=$('#syncStatus'),button=e.target;button.disabled=true;status.textContent='Загрузка…';
  try{const n=await syncLibrary();status.textContent=n?'Каталог обновлён. Протоколов: '+n+'.':'В общем каталоге пока нет протоколов.'}
  catch{status.textContent='Не удалось загрузить каталог. Проверьте соединение.'}finally{button.disabled=false}
 };
 $('#vol').oninput=e=>{S.set.vol=e.target.value/100;$('#vv').textContent=e.target.value;save()};
   $('#vb').onchange=e=>{S.set.vib=+e.target.checked;save()};
  $('#setupAgain').onclick=Sens.setup;
 $('#ob').onclick=tour;
 updateThemeButtons();
 $('#th1').onclick=()=>{S.set.theme='dark';save();applyTheme();updateThemeButtons()};
 if($('#alo'))$('#alo').onclick=()=>{adminLogout();settings()};
 if($('#pv'))$('#pv').onchange=e=>{S.preview=e.target.checked?1:0;save();applyAdmin();settings()};
 if($('#chk'))$('#chk').onclick=async()=>{$('#chkm').textContent='Проверка…';
  if(!ADMIN_PW){$('#chkm').textContent='Пароль не сохранён после перезагрузки. Выйдите и войдите заново.';return}
  try{const r=await checkAdmin(ADMIN_PW);
   $('#chkm').textContent=r.ok?'Сервер отвечает, пароль принят.':r.status===403?'Сервер не принял пароль (проверьте ADMIN_PASSWORD).':'Сервер ответил кодом '+r.status+'.'}
  catch(e){$('#chkm').textContent='Нет связи: '+e.message+'. Проверьте VPN и адрес сервера.'}};
 document.querySelectorAll('[data-si]').forEach(sel=>sel.onchange=e=>{S.schedule[+sel.dataset.si].id=e.target.value;save()});
 if($('#sclr'))$('#sclr').onclick=()=>{S.schedule=[];save();settings()};
 if($('#ali'))$('#ali').onclick=async()=>{const pw=$('#apw').value;$('#alm').textContent='Проверка…';
  let ok=false;try{ok=await adminLogin(pw)}catch(e){}
  if(!$('#alm'))return;if(ok){settings();$('#alo').closest('details').open=true}else $('#alm').textContent=pw?'Неверный пароль или нет связи с сервером.':'Введите пароль.'};$('#th2').onclick=()=>{S.set.theme='light';save();applyTheme();updateThemeButtons()};
 $('#inst').onclick=async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;settings()};
 HRM.render();
 $('#bc').onclick=()=>{
  if(!HRM.connected())return HRM.connect();
  HRM.release();HRM.message='Датчик отключён';HRM.render();updateTools()};

 }
$('#tabs').onclick=e=>{const t=e.target.closest('button')?.dataset.t;if(S&&t)goTab(t)};

function csvHR(){const rows=S.log.filter(l=>l.type==='session'&&l.hr_series?.length).flatMap(l=>l.hr_series.map(([sec,b,src='cam'])=>[l.t,l.day??'',l.proto,sec,b,src].join(','))).join('\n');
 if(!rows)return alert('Пока нет записей пульса. Включите запись пульса камерой в настройках и пройдите сессию.');
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+'session_time,day,protocol,sec,bpm,source\n'+rows],{type:'text/csv'}));a.download='snr_os_hr_'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
window.addEventListener('beforeunload',e=>{if(Account.pending||document.body.classList.contains('run')){e.preventDefault();e.returnValue=''}});
let swX=0,swY=0,swT=0;
document.addEventListener('touchstart',e=>{const t=e.touches[0];swX=t.clientX;swY=t.clientY;swT=Date.now()},{passive:true});
document.addEventListener('touchend',e=>{
 if(!S||document.body.classList.contains('run'))return;
 if(e.target.closest('input,textarea,select,canvas,.switch,.sc,dialog,#ask'))return;
 const t=e.changedTouches[0],dx=t.clientX-swX,dy=t.clientY-swY;
 if(Math.abs(dx)<70||Math.abs(dy)>60||Date.now()-swT>700)return;
 const btns=[...document.querySelectorAll('#tabs button')].filter(b=>!b.hidden);
 const cur=btns.findIndex(b=>b.classList.contains('on'));
 const nxt=btns[cur+(dx<0?1:-1)];
 if(nxt)nxt.click()},{passive:true});
function goTab(k){if(k==='stats')stats();else if(k==='set')settings();else if(k==='lib'&&isAdmin())lib('proto');else home()}
window.addEventListener('popstate',e=>{
 if(!S)return;
 if(document.body.classList.contains('run')){
  if(confirm('Прервать занятие? Результаты не сохранятся.'))cancelPractice();
  else history.pushState({k:'run'},'');
  return}
 navSilent=true;try{goTab(e.state&&e.state.k?e.state.k:'home')}finally{navSilent=false}});
if(!history.state)history.replaceState({k:'home'},'');
let deferredInstall=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;const b=$('#inst');if(b)b.hidden=false});
window.addEventListener('appinstalled',()=>{deferredInstall=null});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

function applyTheme(){
 document.documentElement.dataset.theme=S.set.theme==='light'?'light':'dark';
 updateTools();const m=document.querySelector('meta[name="theme-color"]');if(m)m.content=cssv('--bg');
 COL.shield=cssv('--ac');COL.booster=cssv('--mint');COL.peak=cssv('--wr');COL.reset=cssv('--lav');
}

/* ===== 10. Администратор и библиотека ===== */
function applyAdmin(){$('[data-t=lib]').hidden=!isAdmin()}
function checkAdmin(password){return fetch(SHARED_API+'/admin-check',{method:'POST',redirect:'error',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'admin-check',password})})}
async function adminLogin(pw){
 if(!pw)return false;
 const r=await checkAdmin(pw);
 if(!r.ok)return false;ADMIN_PW=pw;S.admin=1;S.preview=0;applyAdmin();return true}
function adminLogout(){ADMIN_PW='';S.admin=0;S.preview=0;applyAdmin()}
const libAll=Account.files,libDel=Account.removeFile;
async function libAdd(kind,file,id=crypto.randomUUID()){
 await Account.putFile({id,kind,name:file.name,type:file.type,size:file.size,blob:file})}
async function libUpdate(id,file){const rec=await Account.file(id);if(rec)await libAdd(rec.kind,file,id)}
const LIB_SUBS={sound:'Звуки',media:'Картинки и видео'};
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
async function lib(sub='proto'){
 showScreen('lib');if(!isAdmin())return settings();
 const tabs=`<div class="row">${[['proto','Протоколы'],['sound','Звуки'],['media','Картинки и видео']].map(([k,v])=>`<button class="${sub===k?'':'ghost'}" data-sub="${k}">${v}</button>`).join('')}</div>`;
 if(sub==='proto'){
  const bcards=Object.keys(PR).map(p=>`<div class="card pcard"><div class="ptext"><h3>${PR[p].n}</h3><p class="m">${BRIEF[p].short}</p><p class="m">Код: ${p}</p></div>
    <div class="pbtns"><button class="icon" data-play="${p}" title="Тест (не учитывается в статистике)">▶</button><button class="icon" data-pen="${p}" title="Создать свою версию">✎</button></div></div>`).join('');
  const ccards=(S.library||[]).map(x=>`<div class="card pcard"><div class="ptext"><h3>${esc(x.name)}</h3><p class="m">${esc(x.description||'')}</p><p class="m">Основа: ${baseName(x.base)}${x.source==='base'?' · своя версия':' · из студии'}</p></div>
    <div class="pbtns"><button class="icon" data-play="${esc(x.id)}" title="Тест (не учитывается в статистике)">▶</button><button class="icon" data-pen="${esc(x.id)}" title="Редактировать">✎</button></div></div>`).join('');
   html(`<h2>Библиотека</h2>${tabs}<div class="card"><h3>Опубликовать для всех пользователей</h3><p class="m">Ваши авторские протоколы заменят общий каталог. Локальные файлы не загружаются. Другим пользователям будут доступны только звуки, которые уже есть на сервере.</p><button id="pubP">Опубликовать библиотеку</button><p class="m" id="pubPM"></p></div><div class="card"><h3>Добавить протокол из JSON</h3><p class="m">Вставьте протокол в формате JSON (name, base, steps, sound, visual, duration_s, stop_if_discomfort, timeline) и нажмите «Добавить».</p><textarea id="impJ" rows="6"></textarea><button id="impB" class="ghost">Добавить</button><p class="m" id="impM"></p></div>${bcards}${ccards}`);
 }else{
  const files=await libAll(sub);
   html(`<h2>Библиотека</h2>${tabs}<div class="card"><h3>${LIB_SUBS[sub]}</h3><p class="m">Файлы хранятся в вашем аккаунте на этом устройстве.</p>
   <input type="file" id="up" accept="${sub==='sound'?'audio/*':'image/*,video/*'}"><input type="file" id="replIn" hidden></div>
    <div class="card"><h3>Опубликовать для всех пользователей</h3><p class="m">Ваши протоколы заменят общий каталог. Файлы этого аккаунта и их имена остаются на устройстве. Для других пользователей сохраняются ссылки на уже опубликованные звуки.</p><button id="pubL">Опубликовать библиотеку</button><p class="m" id="pubM"></p></div>
   ${sub==='sound'?`<div class="card"><h3>Звук для протокола</h3><select id="lnkP">${(S.library||[]).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><select id="lnkF">${files.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select><button id="lnkB" class="ghost">Привязать</button><p class="m">Сейчас привязано: ${(S.library||[]).filter(p=>p.sound_file).map(p=>esc(p.name)+' ← '+esc((files.find(f=>f.id===p.sound_file)||{name:'файл удалён'}).name)).join('; ')||'ничего'}</p></div>`:''}`+
    (files.length?files.map(f=>`<div class="card"><b>${esc(f.name)}</b><span class="m">${(f.size/1024).toFixed(0)} КБ</span>${previewMedia(f)}<button class="ghost" data-repl="${esc(f.id)}">Заменить</button>${/^(audio|image)\//.test(f.type)?`<button class="ghost" data-trim="${esc(f.id)}">Обрезать</button>`:''}<button class="ghost" data-del="${esc(f.id)}">Удалить</button></div>`).join(''):'<p class="m">Файлов пока нет.</p>'));
  $('#up').onchange=async e=>{const f=e.target.files[0];if(!f)return;await libAdd(sub,f);lib(sub)};
  $('#pubL').onclick=async()=>{$('#pubM').textContent='Публикую…';try{await publishLibrary();$('#pubM').textContent='Опубликовано.'}catch(e){$('#pubM').textContent='Не удалось: '+e.message}};
   if($('#lnkB'))$('#lnkB').onclick=()=>{const p=(S.library||[]).find(x=>x.id===$('#lnkP').value);if(!p){$('#pubM').textContent='Сначала создайте протокол на вкладке «Протоколы».';return}if(!$('#lnkF').value){$('#pubM').textContent='Сначала загрузите звук.';return}p.sound_file=$('#lnkF').value;const fr=files.find(x=>x.id===p.sound_file);if(fr?.segments?.length)p.timeline=segsToTl(fr.segments);save();lib('sound')};
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{await libDel(b.dataset.del);lib(sub)});
  document.querySelectorAll('[data-repl]').forEach(b=>b.onclick=()=>{window.__repl=b.dataset.repl;$('#replIn').click()});
  $('#replIn').onchange=async e=>{const f=e.target.files[0];if(f&&window.__repl){await libUpdate(window.__repl,f);lib(sub)}};
  document.querySelectorAll('[data-trim]').forEach(b=>b.onclick=()=>{const f=files.find(x=>x.id===b.dataset.trim);if(f&&(f.type||'').startsWith('audio'))trimAudio(f.id);else if(f)cropImage(f.id)});
 }
 document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>lib(b.dataset.sub));
 if($('#impB'))$('#impB').onclick=()=>{let o;try{o=JSON.parse($('#impJ').value)}catch(e){$('#impM').textContent='Не похоже на JSON: '+e.message;return}
  const err=validProto(o);if(err){$('#impM').textContent=err;return}
  S.library=S.library||[];
   const duration_s=protocolSeconds(o);
   S.library.push({id:'c_'+Date.now().toString(36),name:String(o.name).slice(0,60),base:o.base,description:String(o.description||'').slice(0,300),steps:o.steps.slice(0,6).map(String),sound:Array.isArray(o.sound)?o.sound:[],visual:Array.isArray(o.visual)?o.visual:[],duration_s,stop_if_discomfort:Math.min(10,Math.max(3,+o.stop_if_discomfort||6)),timeline:(o.timeline||[]).slice(0,8).map(x=>({t:clamp(Math.round(x.t)||0,0,duration_s-1),text:String(x.text||'').slice(0,140)})).filter(x=>x.text),sound_file:null,source:'json'});
  save();lib('proto')};
  if($('#pubP'))$('#pubP').onclick=async()=>{$('#pubPM').textContent='Публикую…';try{await publishLibrary();$('#pubPM').textContent='Опубликовано. Протоколы появятся после обновления каталога в настройках.'}catch(e){$('#pubPM').textContent='Не удалось: '+e.message}};
 document.querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>testSession(b.dataset.play));
  document.querySelectorAll('[data-pen]').forEach(b=>b.onclick=()=>{const id=b.dataset.pen;editProto(PR[id]?draftFromBase(id):id)})}

async function sharedCatalogue(){
 const r=await fetch(SHARED_API+'/library',{redirect:'error',credentials:'omit',cache:'no-store'});if(!r.ok)throw Error('каталог недоступен');
 const j=await r.json();if(!Array.isArray(j.protocols)||!Array.isArray(j.files))throw Error('неверный формат каталога');
 return {protocols:j.protocols.filter(x=>!validProto(x)&&typeof x.id==='string'&&!Object.hasOwn(PR,x.id)),
  files:j.files.filter(x=>x&&typeof x.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(x.id)).map(({id,name,type,kind,size})=>({id,name,type,kind,size}))}}
async function syncLibrary(){
 const {protocols,files}=await sharedCatalogue();
 S.pub=protocols;S.pubFiles=files;
 await save();return S.pub.length}
async function publishLibrary(){
 if(!ADMIN_PW)throw new Error('нужен вход администратора');
 // Сохраняем список общих звуков сервера. Локальные имена, файлы и их ID не публикуются.
 const {files}=await sharedCatalogue();
 const protocols=(S.library||[]).map(({id,name,description,base,steps,sound,visual,duration_s,stop_if_discomfort,timeline,sound_file})=>
  ({id,name,description,base,steps,sound,visual,duration_s,stop_if_discomfort,timeline,
   sound_file:files.some(f=>f.id===sound_file)?sound_file:null}));
 const r=await fetch(SHARED_API+'/library',{method:'PUT',redirect:'error',credentials:'omit',headers:{'Content-Type':'application/json','X-Admin-Password':ADMIN_PW},
  body:JSON.stringify({protocols,files})});
 if(!r.ok)throw new Error('сервер ответил '+r.status);
 S.pub=protocols;S.pubFiles=files;await save()}
function previewMedia(f){
 if(!f.blob)return '';const u=URL.createObjectURL(f.blob);
 if((f.type||'').startsWith('image'))return `<img src="${u}" alt="" style="max-width:100%;border-radius:10px;margin-top:8px">`;
 if((f.type||'').startsWith('video'))return `<video controls src="${u}" style="max-width:100%;border-radius:10px;margin-top:8px"></video>`;
 return `<audio controls src="${u}" style="width:100%;margin-top:8px"></audio>`}
function draftFromBase(p){const m=metaOf(p);const id='c_'+Date.now().toString(36);S.library=S.library||[];
 S.library.push({id,name:m.n+' (своя версия)',base:p,description:m.short,steps:m.steps||[],sound:[],visual:[],duration_s:180,stop_if_discomfort:6,sound_file:null,source:'base'});
 save();return id}
function validProto(o){
 if(!o||typeof o.name!=='string'||!o.name.trim())return 'Нет поля name (название).';
 if(!BASES.includes(o.base))return 'Поле base: shield, booster, peak, reset или custom.';
 if(!Array.isArray(o.steps))return 'Нет поля steps (список шагов).';
 if(['sound','visual'].some(k=>o[k]!=null&&!Array.isArray(o[k])))return 'Поля sound и visual должны быть списками.';
 if(o.timeline!=null&&(!Array.isArray(o.timeline)||o.timeline.some(t=>!t||typeof t!=='object')))return 'Неверный формат timeline.';
 return null}
function editProto(id){
 const x=(S.library||[]).find(q=>q.id===id);if(!x)return;
 const sndOpts=['гул','тиканье','тишина','шелест','дыхание'],visOpts=['мягкое свечение','тишина','спокойный фон'];
 html(`<h2>Редактирование протокола</h2><div class="card">
  <label>Название</label><input id="ePn" value="${esc(x.name)}">
  <label>Описание</label><textarea id="ePd" rows="2">${esc(x.description||'')}</textarea>
  <label>Шаги (каждый с новой строки)</label><textarea id="ePs" rows="4">${esc((x.steps||[]).join('\n'))}</textarea>
  <label>Основа</label><select id="ePb">${['custom','shield','booster','peak','reset'].map(b=>`<option value="${b}" ${x.base===b?'selected':''}>${baseName(b)}</option>`).join('')}</select>
  <label>Длительность, с</label><select id="ePt">${[60,120,180,300].map(v=>`<option value="${v}" ${x.duration_s===v?'selected':''}>${v}</option>`).join('')}</select>
  <label>Остановка при дискомфорте (3–10)</label><input id="ePx" type="number" min="3" max="10" value="${x.stop_if_discomfort||6}">
  <p class="m">Звуки</p>${sndOpts.map(o=>`<label class="chk"><input type="checkbox" data-snd="${o}" ${(x.sound||[]).includes(o)?'checked':''}> ${o}</label>`).join('')}
  <p class="m">Визуал</p>${visOpts.map(o=>`<label class="chk"><input type="checkbox" data-vis="${o}" ${(x.visual||[]).includes(o)?'checked':''}> ${o}</label>`).join('')}
   <div class="row"><button id="ePsave">Сохранить</button><button id="ePcancel" class="ghost">Назад</button></div><p class="m" id="ePm"></p>
   <button id="ePdelete" class="ghost">Удалить протокол</button></div>`);
  $('#ePdelete').onclick=()=>{if(confirm('Удалить протокол из библиотеки?')){S.library=S.library.filter(q=>q.id!==id);save();lib('proto')}};
 $('#ePcancel').onclick=()=>lib('proto');
 $('#ePsave').onclick=()=>{x.name=$('#ePn').value.trim().slice(0,60)||x.name;x.description=$('#ePd').value.slice(0,300);
  x.steps=$('#ePs').value.split('\n').map(t=>t.trim()).filter(Boolean).slice(0,6);x.base=$('#ePb').value;x.duration_s=+$('#ePt').value;
  x.stop_if_discomfort=Math.min(10,Math.max(3,+$('#ePx').value||6));
  x.sound=[...document.querySelectorAll('[data-snd]:checked')].map(e=>e.dataset.snd);
  x.visual=[...document.querySelectorAll('[data-vis]:checked')].map(e=>e.dataset.vis);save();$('#ePm').textContent='Сохранено.'}}
function encodeWav(buf){
 const ch=buf.numberOfChannels,sr=buf.sampleRate,len=buf.length,data=new Int16Array(len*ch);
 for(let c=0;c<ch;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++){const v=Math.max(-1,Math.min(1,d[i]));data[i*ch+c]=v<0?v*0x8000:v*0x7fff}}
 const out=new DataView(new ArrayBuffer(44+data.length*2));const w=(o,t)=>{for(let k=0;k<t.length;k++)out.setUint8(o+k,t.charCodeAt(k))};
 w(0,'RIFF');out.setUint32(4,36+data.length*2,true);w(8,'WAVE');w(12,'fmt ');out.setUint32(16,16,true);out.setUint16(20,1,true);
 out.setUint16(22,ch,true);out.setUint32(24,sr,true);out.setUint32(28,sr*ch*2,true);out.setUint16(32,ch*2,true);out.setUint16(34,16,true);
 w(36,'data');out.setUint32(40,data.length*2,true);
 for(let i=0;i<data.length;i++)out.setInt16(44+i*2,data[i],true);
 return new Blob([out],{type:'audio/wav'})}
async function trimAudio(id){
  const rec=await Account.file(id);if(!rec)return;const url=URL.createObjectURL(rec.blob);
 html(`<h2>Обрезка звука</h2><div class="card"><p class="m">${esc(rec.name)}</p><audio controls src="${url}" style="width:100%"></audio>
  <label>Начало, с</label><input id="tS" type="number" min="0" step="0.1" value="0">
  <label>Конец, с (0 — до конца)</label><input id="tE" type="number" min="0" step="0.1" value="0">
  <div class="row"><button id="tApply">Применить</button><button id="tCancel" class="ghost">Назад</button></div><p class="m" id="tM"></p></div>`);
 $('#tCancel').onclick=()=>lib('sound');
 $('#tApply').onclick=async()=>{try{$('#tM').textContent='Обрабатываю…';
   const ctx=new (window.AudioContext||window.webkitAudioContext)();const buf=await ctx.decodeAudioData(await rec.blob.arrayBuffer());
   const st=Math.max(0,+$('#tS').value||0),en=(+$('#tE').value>0)?Math.min(buf.duration,+$('#tE').value):buf.duration;
   if(en<=st){$('#tM').textContent='Конец должен быть больше начала.';return}
   const s0=Math.floor(st*buf.sampleRate),s1=Math.floor(en*buf.sampleRate);
   const out=ctx.createBuffer(buf.numberOfChannels,s1-s0,buf.sampleRate);
   for(let c=0;c<buf.numberOfChannels;c++)out.getChannelData(c).set(buf.getChannelData(c).subarray(s0,s1));
   const wav=encodeWav(out);await libUpdate(id,new File([wav],rec.name.replace(/\.[^.]+$/,'')+'_обрезка.wav',{type:'audio/wav'}));lib('sound')}
  catch(e){$('#tM').textContent='Не удалось обрезать: '+e.message}}}
async function cropImage(id){
  const rec=await Account.file(id);if(!rec)return;const url=URL.createObjectURL(rec.blob);
 html(`<h2>Обрезка картинки</h2><div class="card"><img id="cImg" src="${url}" alt="" style="max-width:100%;border-radius:10px"><p class="m" id="cSz"></p>
  <div class="grid"><label>X<input id="cX" type="number" min="0" value="0"></label><label>Y<input id="cY" type="number" min="0" value="0"></label>
  <label>Ширина<input id="cW" type="number" min="1"></label><label>Высота<input id="cH" type="number" min="1"></label></div>
  <div class="row"><button id="cApply">Применить</button><button id="cCancel" class="ghost">Назад</button></div><p class="m" id="cM"></p></div>`);
 const img=$('#cImg');img.onload=()=>{$('#cW').value=img.naturalWidth;$('#cH').value=img.naturalHeight;$('#cSz').textContent='Размер: '+img.naturalWidth+'×'+img.naturalHeight+' px'};
 $('#cCancel').onclick=()=>lib('media');
 $('#cApply').onclick=async()=>{try{const bmp=await createImageBitmap(rec.blob);
   const x=Math.max(0,+$('#cX').value||0),y=Math.max(0,+$('#cY').value||0);
   const w=Math.min(bmp.width-x,+$('#cW').value),h=Math.min(bmp.height-y,+$('#cH').value);
   if(w<1||h<1){$('#cM').textContent='Неверная область.';return}
   const cv=document.createElement('canvas');cv.width=w;cv.height=h;cv.getContext('2d').drawImage(bmp,x,y,w,h,0,0,w,h);
   const b=await new Promise(res=>cv.toBlob(res,'image/png'));
   await libUpdate(id,new File([b],rec.name.replace(/\.[^.]+$/,'')+'_обрезка.png',{type:'image/png'}));lib('media')}
  catch(e){$('#cM').textContent='Не удалось: '+e.message}}}
function findCustom(id){return S.library?.find(x=>x.id===id)||S.pub?.find(x=>x.id===id)}
function metaOf(p){if(PR[p])return {n:PR[p].n,short:BRIEF[p].short,steps:BRIEF[p].steps,base:p};const c=findCustom(p);return c?{n:c.name,short:c.description,steps:c.steps||[],base:c.base}:{n:String(p),short:'',steps:[],base:'shield'}}
function protoName(id){return metaOf(id).n}
function protoBase(id){return metaOf(id).base}
function libProtos(){return [...Object.keys(PR).map(id=>({id,name:PR[id].n,base:id,description:BRIEF[id].short})),...(S.library||[]).map(x=>({id:x.id,name:x.name,base:x.base,description:x.description}))]}
function segsToTl(segs){return (segs||[]).slice(0,8).map(x=>({t:Math.min(55,Math.max(0,Math.round(x.start||0))),text:String(x.text||'').slice(0,140)})).filter(x=>x.text)}
function scheduleCard(){
 const L=libProtos();
 const rows=(S.schedule||[]).map((x,i)=>`<div class="row"><span>Урок ${esc(x.lesson)}</span><select data-si="${i}">${L.map(p=>`<option value="${esc(p.id)}" ${p.id===x.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div><p class="m">${esc(x.note||'')}</p>`).join('');
 return `<div class="card"><h2>Расписание</h2>${rows||'<p class="m">Расписание не задано: уроки подбираются по вашей реакции.</p>'}
  ${S.schedule&&S.schedule.length?'<button id="sclr" class="ghost">Вернуть автоматический выбор</button>':''}</div>`}

Account.start();
