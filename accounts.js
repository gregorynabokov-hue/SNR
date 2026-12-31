'use strict';

// Один зашифрованный профиль на ID. Пароль и ключ существуют только в открытой вкладке.
const Account=(()=>{
 const legacyKey='snr_os_v1',format='snr-account-1';
 const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
 const random=n=>crypto.getRandomValues(new Uint8Array(n));
 const idPattern=/^(?:SNR(-[0-9A-HJKMNP-TV-Z]{4}){4}|[0-9][0-9A-HJKMNP-TV-Z]{10})$/;
 const newId=()=>String(random(1)[0]%10)+Array.from(random(10),n=>alphabet[n&31]).join('');
 const validLogin=name=>/^[\p{L}][\p{L}\p{N}_.-]{2,29}$/u.test(name)&&!idPattern.test(name.toUpperCase());
 const loginKey=async name=>base64(await crypto.subtle.digest('SHA-256',encode.encode(name.normalize('NFC').toLowerCase())));
 async function lookup(name){
  if(idPattern.test(name.toUpperCase()))return name.toUpperCase();
  const key=await loginKey(name);
  return read('accounts',s=>s.index('login').getKey(key));
 }
 const encode=new TextEncoder(),decode=new TextDecoder();
 function bytes(s){
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
  const text=atob(s),out=new Uint8Array(text.length);
  for(let i=0;i<text.length;i++)out[i]=text.charCodeAt(i);
  return out;
 }
 function base64(data){
  const b=new Uint8Array(data);let text='';
  if(b.toBase64)return b.toBase64();
  for(let i=0;i<b.length;i+=32768)text+=String.fromCharCode(...b.subarray(i,i+32768));
  return btoa(text);
 }
 let db,session,ids=[],legacy=false,pending=0,failed=false,tail=Promise.resolve();
 function openDB(){
  return new Promise((resolve,reject)=>{
   const r=indexedDB.open('snr-lib',3);
   r.onupgradeneeded=()=>{
    const db=r.result;
    if(!db.objectStoreNames.contains('files'))db.createObjectStore('files',{keyPath:'id'});
    const accounts=db.objectStoreNames.contains('accounts')?r.transaction.objectStore('accounts'):db.createObjectStore('accounts',{keyPath:'id'});
    accounts.createIndex('login','login',{unique:true});
    if(!db.objectStoreNames.contains('media'))db.createObjectStore('media',{keyPath:['owner','id']});
   };
   r.onblocked=()=>storageNotice('Закройте другие вкладки СНР OS, чтобы завершить обновление.');
   r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)};
   r.onerror=()=>reject(r.error);
  });
 }
 function read(store,action){
  return new Promise((resolve,reject)=>{
   const req=action(db.transaction(store).objectStore(store));
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }
 function write(stores,action){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(stores,'readwrite');
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Данные изменились в другой вкладке. Откройте аккаунт заново.'));
   try{action(tx)}catch(error){tx.abort();reject(error)}
  });
 }
 async function unlock(id,salt,password){
  const material=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:600000},material,
   {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return {id,salt,key};
 }
 const params=(user,field,iv)=>({name:'AES-GCM',iv,additionalData:encode.encode(`${format}:${user.id}:${field}`)});
 async function seal(user,field,data){
  const iv=random(12);
  return {iv:base64(iv),data:await crypto.subtle.encrypt(params(user,field,iv),user.key,data)};
 }
 const unseal=(user,field,box)=>crypto.subtle.decrypt(params(user,field,bytes(box.iv)),user.key,box.data);
 // В копии список файлов и версии их содержимого привязаны к зашифрованному профилю.
 const archiveField=rows=>'backup:'+JSON.stringify(rows.map(r=>[r.id,r.meta.iv,r.body.iv]));
 async function profile(user,state,field='profile'){
  const {admin,preview,...data}=state;
  const username=state.set.username;
  const box=await seal(user,field,encode.encode(JSON.stringify(data)));
  const record={format,id:user.id,salt:user.salt,iv:box.iv,data:base64(box.data)};
  if(field==='profile'&&username)record.login=await loginKey(username);
  return record;
 }
 async function unpack(user,box,field='profile'){
  const plain=await unseal(user,field,{iv:box.iv,data:bytes(box.data)});
  return restoreState(JSON.parse(decode.decode(plain)));
 }
 // Защищаем содержимое медиа и имена файлов, сохраняя связи со старыми протоколами.
 const range=id=>IDBKeyRange.bound([id],[id,[]]);
 async function packFile(user,{id,blob,...info}){
  const meta=await seal(user,'meta:'+id,encode.encode(JSON.stringify(info)));
  const body=await seal(user,'file:'+id,await blob.arrayBuffer());
  return {owner:user.id,id,meta,body};
 }
 async function unpackFile(row,user=session){
  if(!row)return;
  const info=JSON.parse(decode.decode(await unseal(user,'meta:'+row.id,row.meta)));
  const body=await unseal(user,'file:'+row.id,row.body);
  return {...info,id:row.id,blob:new Blob([body],{type:info.type})};
 }
 async function files(kind){
  const rows=await read('media',s=>s.getAll(range(session.id)));
  return (await Promise.all(rows.map(row=>unpackFile(row)))).filter(f=>f.kind===kind);
 }
 async function file(id){return unpackFile(await read('media',s=>s.get([session.id,id])))}
 function putFile(rec){return save(S,{put:rec})}
 function removeFile(id){return save(S,{remove:id})}
 async function create(user,state,media=[],legacyRaw=undefined){
  const record=await profile(user,state);
  const migrate=legacyRaw!==undefined;
  const oldFiles=migrate?await read('files',s=>s.getAll()):[];
  for(const item of oldFiles)media.push(await packFile(user,item));
  await write(['accounts','media','files'],tx=>{
   if(migrate){
    const check=tx.objectStore('files').count();
    check.onsuccess=()=>{if(check.result!==oldFiles.length||localStorage.getItem(legacyKey)!==legacyRaw)tx.abort()};
   }
   tx.objectStore('accounts').add(record);
   for(const row of media)tx.objectStore('media').add(row);
   for(const item of oldFiles)tx.objectStore('files').delete(item.id);
  });
  if(migrate&&localStorage.getItem(legacyKey)===legacyRaw)localStorage.removeItem(legacyKey);
  user.iv=record.iv;
 }
 // Сериализация записей и проверка предыдущей версии внутри транзакции защищают от запоздалой записи из другой вкладки.
 function save(state,change){
  const user=session;
  pending++;
  tail=tail.then(async()=>{
   if(session!==user)return false;
   const row=change?.put?await packFile(user,change.put):null;
   const record=await profile(user,state);
   await write(change?['accounts','media']:['accounts'],tx=>{
    const store=tx.objectStore('accounts'),r=store.get(user.id);
    r.onsuccess=()=>{
     if(r.result?.iv!==user.iv){tx.abort();return}
     store.put(record);
     if(!change)return;
     const files=tx.objectStore('media');
     if(row)files.put(row);
     else if(change.replace){
      files.delete(range(user.id));
      for(const item of change.replace)files.add(item);
     }
     else files.delete([user.id,change.remove]);
    };
   });
   user.iv=record.iv;failed=false;storageNotice('');return true;
  }).catch(err=>{
   failed=true;storageNotice('Изменения не сохранены. Скачайте резервную копию перед выходом. '+err.message);return false;
  }).finally(()=>pending--);
  return tail;
 }
 async function leave(remove=false){
  if(remove&&!confirm('Удалить аккаунт '+session.id+', историю и файлы из этого браузера?'))return;
  document.body.inert=true;
  try{
   await tail;
   if(remove){
    await write(['accounts','media'],tx=>{
     tx.objectStore('accounts').delete(session.id);tx.objectStore('media').delete(range(session.id));
    });
   }else if(failed&&!confirm('Есть несохранённые изменения. Выйти без сохранения?'))return;
   Sens.stop();session=null;S=null;ADMIN_PW='';$('#mast').hidden=true;app.replaceChildren();
   db.close();location.reload();
  }catch{alert('Не удалось завершить операцию. Проверьте доступ к хранилищу браузера.')}
  finally{document.body.inert=false}
 }
 async function backup(){
  await tail;
  const media=await read('media',s=>s.getAll(range(session.id)));
  const record=await profile(session,S,archiveField(media));
  record.media=media.map(row=>({id:row.id,
   meta:{iv:row.meta.iv,data:base64(row.meta.data)},body:{iv:row.body.iv,data:base64(row.body.data)}}));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
  a.download=session.id+'_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 async function restore(e){
  const input=e.target,f=input.files[0];if(!f)return;
  try{
   const obj=JSON.parse(await f.text());
    const {state,media}=obj.format?await readBackup(session,obj):{state:restoreState(obj.data||obj)};
    state.set.username=S.set.username;
    if(!state.set.name){const {name,address,voice}=S.set;Object.assign(state.set,{name,address,voice})}
   const question=media?'Заменить историю, настройки и файлы этого аккаунта данными из копии?':'Заменить историю и настройки этого аккаунта данными из старого JSON?';
   if(!input.isConnected||!confirm(question))return;
   document.body.inert=true;
   if(await save(state,media?{replace:media}:undefined))location.reload();
  }catch{alert('Не удалось восстановить копию. Проверьте файл и ID. Копию другого аккаунта откройте на экране входа.')}
  finally{input.value='';document.body.inert=false}
 }
 async function readBackup(user,record){
  if(record.format!==format||record.id!==user.id||record.salt!==user.salt||!Array.isArray(record.media))throw Error('backup');
  const state=await unpack(user,record,archiveField(record.media)),media=[],seen=new Set();
  for(const item of record.media){
   if(typeof item.id!=='string'||!item.id||seen.has(item.id))throw Error('media');
   seen.add(item.id);
   const row={owner:user.id,id:item.id,meta:{iv:item.meta?.iv,data:bytes(item.meta?.data)},body:{iv:item.body?.iv,data:bytes(item.body?.data)}};
   await unpackFile(row,user);media.push(row);
  }
  return {state,media};
 }
 function copy(button,id){
  button.onclick=async()=>{
   try{await navigator.clipboard.writeText(id);button.textContent='Скопировано'}
   catch{prompt('Скопируйте ID аккаунта:',id)}
  };
 }
 function bind(){
  $('#identity').onsubmit=async e=>{
   e.preventDefault();const status=$('#identityStatus'),fields=identityValues();
    if(!fields){status.textContent='Введите имя.';return}
    const username=$('#profileLogin').value.trim().normalize('NFC');
    if(username!==S.set.username){
     if(!validLogin(username)){status.textContent='Логин: 3–30 символов, начните с буквы. Допустимы буквы, цифры, точка, дефис и подчёркивание.';return}
     const owner=await lookup(username);
     if(owner&&owner!==session.id){status.textContent='Этот логин уже занят в браузере.';return}
    }
    const previous=S.set.username;S.set.username=username;
   Object.assign(S.set,fields);
   if(await save(S)){status.textContent='Профиль сохранён';Sens.greet(status)}
   else {S.set.username=previous;status.textContent='Не удалось сохранить профиль.'}
  };
  copy($('#copyId'),session.id);
  $('#logout').onclick=()=>leave();$('#wipe').onclick=()=>leave(true);
  $('#bk1').onclick=async e=>{
   const button=e.currentTarget;button.disabled=true;
   try{await backup()}catch{alert('Не удалось сохранить копию. Проверьте доступ к файлам и свободное место.')}
   finally{button.disabled=false}
  };
  $('#bk2').onclick=()=>$('#bkf').click();$('#bkf').onchange=restore;
 }
 function enter(user,state,msg){
  session=user;S=state;$('#mast').hidden=false;history.replaceState({k:'home'},'');
  initInterface();applyTheme();home(msg);Sens.arrive();
 }
 function screen(mode){
  const signup=mode==='create',importing=mode==='import';
  const title=signup?'Новый аккаунт':importing?'Восстановление':'Вход в аккаунт';
  const id=signup?newId():'';
  app.dataset.page='auth';
  html(`<div class="auth-box"><div class="auth-art"><div class="brand">${$('#brand').innerHTML}</div>
   <div class="auth-caption">Тренировки дыхания<br>и внимания</div></div>
   <div class="auth-form"><h1>${title}</h1>
    <p class="m">${signup?'Придумайте логин и пароль. ID присвоится автоматически. Восстановить пароль невозможно.':importing?'Выберите зашифрованную копию СНР OS и введите пароль от неё. ID сохранится.':'Введите логин или выберите ID из списка этого браузера.'}</p>
    <form id="authForm">
     ${signup?identityFields({voice:true}):''}
    ${importing?'<label>Файл аккаунта<input type="file" id="accountFile" accept=".json,application/json" required></label>':
     `<label>${signup?'Логин':'Логин или ID'}<input id="userId" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required ${signup?'maxlength="30" placeholder="Например, alex_77"':'list="savedIds"'}></label>
     <datalist id="savedIds">${ids.map(x=>`<option value="${x}"></option>`).join('')}</datalist>`}
    <label>Пароль<input id="password" type="password" autocomplete="${signup?'new':'current'}-password" placeholder="${signup?'Минимум 10 символов':'Введите пароль'}" required></label>
    ${signup?`<label>Повторите пароль<input id="repeat" type="password" autocomplete="new-password" required></label>
     ${legacy?'<label class="m"><input type="checkbox" id="migrate" checked> Перенести прежнюю историю, настройки и файлы в этот аккаунт. Если снять отметку, прежние данные останутся в браузере без шифрования до переноса.</label>':''}`:''}
    <p id="authError" role="alert"></p><button id="submitAuth">${signup?'Создать аккаунт':importing?'Восстановить и войти':'Войти'} ${icon('right')}</button>
   </form>
   <div class="auth-links">${!signup?'<button class="plain" data-auth="create">Создать аккаунт</button>':''}
    ${mode!=='login'&&ids.length?'<button class="plain" data-auth="login">Войти по логину или ID</button>':''}
   ${!importing?'<button class="plain" data-auth="import">Восстановить из файла</button>':''}</div>
   <p class="private-note">${icon('lock')}<span>Данные зашифрованы в этом браузере. Приложение не передаёт их в ИИ.</span></p></div></div>`);
  lake??=lakeScene();$('.auth-art').prepend(lake);
  app.querySelectorAll('[data-auth]').forEach(b=>b.onclick=()=>screen(b.dataset.auth));
  $('#authForm').onsubmit=async e=>{
    e.preventDefault();const error=$('#authError'),password=$('#password').value;
    const fields=signup?identityValues():null;
    const login=$('#userId')?.value.trim().normalize('NFC');
    if(signup&&!validLogin(login)){error.textContent='Логин: 3–30 символов, начните с буквы. Допустимы буквы, цифры, точка, дефис и подчёркивание.';return}
    if(signup&&!fields){error.textContent='Введите имя.';return}
   if(signup&&password.length<10){error.textContent='Нужно не менее 10 символов.';return}
   if(signup&&password!==$('#repeat').value){error.textContent='Пароли не совпадают.';return}
   const submit=$('#submitAuth'),caption=submit.innerHTML;
   error.textContent='';submit.textContent='Открываем…';app.inert=true;
   try{
     if(signup){
      if(await lookup(login)){error.textContent='Этот логин уже занят в браузере.';return}
     const migrate=!!$('#migrate')?.checked,raw=localStorage.getItem(legacyKey);
      const state=restoreState(!migrate||raw===null?{log:[],scans:[]}:JSON.parse(raw));
      Object.assign(state.set,fields,{username:login});
     const user=await unlock(id,base64(random(16)),password);
     await create(user,state,[],migrate?raw:undefined);
     enter(user,state,'Ваш ID: '+id+'. Скопировать его и сохранить резервную копию можно в настройках.');
    }else{
     const key=importing?null:await lookup(login);
     const record=importing?JSON.parse(await $('#accountFile').files[0].text()):key&&await read('accounts',s=>s.get(key));
     if(record?.format!==format||!idPattern.test(record.id)){
      error.textContent=importing?'Нужна зашифрованная копия аккаунта. Старый JSON можно импортировать в настройках после регистрации.':'Такого логина или ID нет в этом браузере. Для переноса выберите «Восстановить из файла».';return;
     }
     if(importing&&ids.includes(record.id)){error.textContent='Этот ID уже есть в браузере. Войдите по ID и восстановите копию в настройках.';return}
     const user=await unlock(record.id,record.salt,password);
     const {state,media}=importing?await readBackup(user,record):{state:await unpack(user,record)};
     const conflict=importing&&state.set.username&&await lookup(state.set.username);
     if(conflict)state.set.username='';
     if(importing)await create(user,state,media);else user.iv=record.iv;
     enter(user,state,conflict?`Логин занят. Вход по ID ${user.id}. Задайте другой логин в настройках.`:importing?'Аккаунт восстановлен.':'');
    }
   }catch(err){
    error.textContent=err.name==='QuotaExceededError'?'Недостаточно места в браузере. Освободите место и повторите.':signup?
     'Не удалось создать аккаунт. Проверьте хранилище или отключите перенос прежних данных.':'Неверный пароль или повреждены данные аккаунта.';
   }finally{app.inert=false;submit.innerHTML=caption}
  };
 }
 async function start(){
  if(!window.crypto?.subtle){storageNotice('Для входа с шифрованием откройте СНР OS по HTTPS или на localhost.');return}
  try{
   localStorage.removeItem('snr_scn');
   db=await openDB();
   ids=(await read('accounts',s=>s.getAllKeys())).filter(id=>idPattern.test(id));
   legacy=localStorage.getItem(legacyKey)!==null||!!(await read('files',s=>s.count()));
   storageNotice('');screen(ids.length?'login':'create');
  }catch{storageNotice('Не удалось открыть данные. Разрешите хранение данных сайта и обновите страницу.')}
 }
 return {start,save,bind,files,file,putFile,removeFile,get id(){return session?.id},get pending(){return pending>0}};
})();
