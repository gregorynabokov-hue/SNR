// Cloudflare Worker: прокси между приложением СНР OS и OpenAI.
// Ключ хранится в секрете OPENAI_API_KEY и никогда не попадает в браузер.
const MAX_BODY = 12000;
const BLOCKED = /диагноз|лечени|лечит|вылеч|излеч|лекарств|таблетк|препарат/i;
const SYSTEM = 'Ты составляешь короткое вступление к 3-минутной сессии тренировки спокойствия. ' +
  'Верни только JSON вида {"title": "...", "intro": ["...", "..."]}. Заголовок до 60 символов, ' +
  'от 2 до 4 коротких фраз на русском, спокойный тон. Не ставь диагнозов, не упоминай болезни, ' +
  'лекарства и лечение, не обещай результатов.';
const PROTOS = ['shield', 'booster', 'peak', 'reset'];
const BASES = [...PROTOS, 'custom'];
const ADVISE_SYSTEM = 'Ты анализируешь результаты коротких сессий тренировки спокойствия по данным пульса и дискомфорта. ' +
  'Верни только JSON: {"significant_change": true|false, "summary": "...", "next_protocol": "shield|booster|peak|reset", ' +
  '"reason": "...", "schedule": [{"protocol": "...", "note": "..."}]}. В schedule не более 5 элементов. ' +
  'Решай только по данным пульса и дискомфорта. Если данных мало, скажи об этом в summary. ' +
  'Не ставь диагнозов, не давай медицинских советов, не упоминай болезни, лекарства и лечение.';
const sStr = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
const FILE_ID = /^[a-z0-9-]{8,40}$/;

// Протокол из библиотеки, опубликованный администратором.
function libProtoClean(x) {
  if (!x || typeof x.id !== 'string' || !/^c_[a-z0-9]{3,20}$/.test(x.id) || !BASES.includes(x.base)) return null;
  const out = {
    id: x.id, name: sStr(x.name, 60), base: x.base, description: sStr(x.description, 300),
    steps: Array.isArray(x.steps) ? x.steps.slice(0, 6).map(v => sStr(v, 120)).filter(Boolean) : [],
    sound: (Array.isArray(x.sound) ? x.sound : []).filter(v => SOUNDS.includes(v)),
    visual: (Array.isArray(x.visual) ? x.visual : []).filter(v => VISUALS.includes(v)),
    duration_s: Number.isFinite(x.duration_s) ? Math.min(300, Math.max(60, Math.round(x.duration_s))) : 180,
    stop_if_discomfort: Number.isFinite(x.stop_if_discomfort) ? Math.min(10, Math.max(3, Math.round(x.stop_if_discomfort))) : 6,
    sound_file: typeof x.sound_file === 'string' && FILE_ID.test(x.sound_file) ? x.sound_file : null,
    timeline: normTimeline(x.timeline),
  };
  if (!out.name || BLOCKED.test(out.name + out.description + out.steps.join(' '))) return null;
  return out;
}

// Библиотека и файлы в Workers KV (привязка namespace с именем LIB в настройках воркера).
async function libraryRoute(req, env, url, cors) {
  const origin = env.ALLOWED_ORIGIN || '';
  if (!env.LIB) return json({ error: 'storage' }, 503, cors);
  const isAdminReq = () => req.headers.get('Origin') === origin && env.ADMIN_PASSWORD &&
    req.headers.get('X-Admin-Password') === env.ADMIN_PASSWORD;
  if (url.pathname === '/library' && req.method === 'GET') {
    const txt = await env.LIB.get('library.json', 'text');
    if (!txt) return json({ protocols: [], files: [] }, 200, cors);
    return new Response(txt, { headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  if (url.pathname === '/library' && req.method === 'PUT') {
    if (!isAdminReq()) return json({ error: 'forbidden' }, 403, cors);
    const raw = await req.text();
    if (raw.length > 200000) return json({ error: 'too large' }, 413, cors);
    let j;
    try { j = JSON.parse(raw); } catch { return json({ error: 'json' }, 400, cors); }
    const protocols = (Array.isArray(j.protocols) ? j.protocols : []).slice(0, 50).map(libProtoClean).filter(Boolean);
    const files = (Array.isArray(j.files) ? j.files : []).slice(0, 200)
      .filter(f => f && typeof f.id === 'string' && FILE_ID.test(f.id))
      .map(f => ({ id: f.id, name: sStr(f.name, 120), type: sStr(f.type, 60),
        kind: f.kind === 'sound' ? 'sound' : 'media', size: Number.isFinite(f.size) ? f.size : 0 }));
    await env.LIB.put('library.json', JSON.stringify({ protocols, files, updated: new Date().toISOString() }));
    return json({ ok: true, protocols: protocols.length, files: files.length }, 200, cors);
  }
  const m = url.pathname.match(/^\/files\/([a-z0-9-]{8,40})$/);
  if (m) {
    const key = 'files/' + m[1];
    if (req.method === 'GET') {
      const { value, metadata } = await env.LIB.getWithMetadata(key, 'arrayBuffer');
      if (!value) return json({ error: 'notfound' }, 404, cors);
      return new Response(value, { headers: { ...cors, 'Content-Type': metadata?.contentType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=86400' } });
    }
    if (req.method === 'PUT') {
      if (!isAdminReq()) return json({ error: 'forbidden' }, 403, cors);
      const len = Number(req.headers.get('content-length') || 0);
      if (!len || len > 8 * 1024 * 1024) return json({ error: 'size' }, 413, cors);
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 8 * 1024 * 1024) return json({ error: 'size' }, 413, cors);
      await env.LIB.put(key, buf, { metadata: { contentType: req.headers.get('Content-Type') || 'application/octet-stream' } });
      return json({ ok: true }, 200, cors);
    }
  }
  return json({ error: 'method' }, 405, cors);
}
const SOUNDS = ['гул', 'тиканье', 'тишина', 'шелест', 'дыхание'];
const VISUALS = ['мягкое свечение', 'тишина', 'спокойный фон'];
const CHAT_SYSTEM = 'Ты соавтор сценариев для приложения СНР OS (тренировка спокойствия). Предлагай вымышленные протоколы, ' +
  'Если для протокола нужен звук или картинка, которых нет, в конце ответа добавь блок ```assets с JSON-массивом до 3 элементов: ' +
  '[{"kind":"sound или media","label":"например: звук прибоя моря","purpose":"зачем это нужно в протоколе"}]. ' +
  'обсуждай их с администратором и учитывай замечания. Когда предлагаешь протокол, в конце ответа добавь блок ```json с полями: ' +
  'name (до 60 символов), base (shield|booster|peak|reset — если протокол близок к базовому, или custom — если это новый протокол, собранный из слоёв), description (до 300), ' +
  'steps (до 6 коротких шагов), sound (из: гул, тиканье, тишина, шелест, дыхание), visual (из: мягкое свечение, тишина, спокойный фон), ' +
  'duration_s (60–300), stop_if_discomfort (3–10). Мерцание не быстрее 1 Гц. Не пиши код. Не ставь диагнозов и не обещай медицинского эффекта.';
const CREATE_SYSTEM = CHAT_SYSTEM + ' Для направляемых протоколов (например, короткой практики с голосом) добавь в JSON поле timeline: [{"t": секунда от начала 0–55, "text": "надпись, которая появится на экране под аудио"}]. Надписи идут по порядку времени и укладываются в одну минуту. Не проводи практику текстом в чате: протокол запускается в приложении кнопкой «Тест». ' +
  'Когда просят идеи протокола, предложи 3–5 коротких идей в блоке ```ideas: JSON-массив [{"name":"...","mechanic":"что происходит, 1–2 фразы","sound":"звук","visual":"визуал"}]. Например: треугольники разных размеров передвигаются под весёлую музыку. Ты можешь придумывать совершенно новые протоколы, не похожие на четыре базовых (base: custom). Когда администратор просит создать протокол, сразу верни полный протокол в блоке ```json (name, base, description, steps, sound, visual, duration_s, stop_if_discomfort, timeline). Если протоколу нужен звук, запроси его в блоке ```assets. Не отвечай текстом вместо протокола. ' +
  'Протокол собирается из шагов и слоёв: звук (гул, тиканье, тишина, шелест, дыхание) и визуал (мягкое свечение, тишина, спокойный фон). ' +
  'Сначала предложи конкретную вымышленную ситуацию или идею, затем уточняй её по замечаниям. ' +
  'конкретную вымышленную ситуацию (что происходит, какие звуки и образы), затем уточняй по замечаниям. ' +
  'Когда просят ситуации, отвечай списком «Пульс повысился, когда …» с кратким описанием того, что происходит. Не используй медицинских слов. ' +
  'Когда администратор просит оформить протокол, верни блок ```json.';
const SCHEDULE_SYSTEM = 'Распредели протоколы из библиотеки по урокам (lesson от 1 до days). Учитывай главный спектр из сводки, реакцию на прошлые уроки ' +
  'и разнообразие. Используй только id из библиотеки. Верни только JSON: {"schedule": [{"lesson": число, "id": "...", "note": "..."}]}. ' +
  'Не давай медицинских советов.';

async function llmText(env, messages, maxTokens, asJson) {
  const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const up = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: env.LLM_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini',
      ...(asJson ? { response_format: { type: 'json_object' } } : {}),
      temperature: 0.7, max_tokens: maxTokens, messages }),
  });
  if (!up.ok) return null;
  const data = await up.json();
  return { text: data.choices[0].message.content, finish: data.choices[0].finish_reason };
}

// Протокол из студии: проверяется так же строго, как всё остальное.
function normTimeline(a) {
  if (!Array.isArray(a)) return [];
  return a.slice(0, 8).filter(x => x && Number.isFinite(x.t) && typeof x.text === 'string')
    .map(x => ({ t: Math.min(55, Math.max(0, Math.round(x.t))), text: sStr(x.text, 140) }))
    .filter(x => x.text).sort((p, q) => p.t - q.t);
}
function protoClean(o) {
  if (!o || typeof o.name !== 'string' || !BASES.includes(o.base)) return null;
  const steps = Array.isArray(o.steps) ? o.steps.slice(0, 6).map(x => sStr(x, 120)).filter(Boolean) : [];
  const out = {
    name: sStr(o.name, 60), base: o.base, description: sStr(o.description, 300), steps,
    sound: (Array.isArray(o.sound) ? o.sound : []).filter(x => SOUNDS.includes(x)),
    visual: (Array.isArray(o.visual) ? o.visual : []).filter(x => VISUALS.includes(x)),
    duration_s: Number.isFinite(o.duration_s) ? Math.min(300, Math.max(60, Math.round(o.duration_s))) : 180,
    stop_if_discomfort: Number.isFinite(o.stop_if_discomfort) ? Math.min(10, Math.max(3, Math.round(o.stop_if_discomfort))) : 6,
    timeline: normTimeline(o.timeline),
  };
  if (!out.name || BLOCKED.test(out.name + out.description + steps.join(' '))) return null;
  return out;
}

// Сводка для советника: пульсовой ряд ограничен по длине, имени и идентификаторов нет.
function adviseSanitize(m) {
  if (!m || !Array.isArray(m.sessions) || m.sessions.length > 10) return null;
  if (!Array.isArray(m.vuln) || m.vuln.length !== 3 || !m.vuln.every(v => Number.isFinite(v) && v >= 0 && v <= 100)) return null;
  const sessions = m.sessions.map(x => ({
    proto: PROTOS.includes(x?.proto) ? x.proto : null,
    delta: Number.isFinite(x?.delta) ? Math.round(x.delta) : null,
    disc: Number.isFinite(x?.disc) ? x.disc : null,
    lvl: Number.isFinite(x?.lvl) ? x.lvl : null,
    series: Array.isArray(x?.series) ? x.series.filter(v => Number.isFinite(v)).slice(0, 30).map(Math.round) : [],
  }));
  return { vuln: m.vuln.map(Math.round), base: Number.isFinite(m.base) ? Math.round(m.base) : null, sessions };
}

function adviseClean(o) {
  if (!o || typeof o.significant_change !== 'boolean' || !PROTOS.includes(o.next_protocol)) return null;
  const schedule = Array.isArray(o.schedule) ? o.schedule.slice(0, 5).filter(x => PROTOS.includes(x?.protocol))
    .map(x => ({ protocol: x.protocol, note: sStr(x.note, 120) })) : [];
  const out = { significant_change: o.significant_change, summary: sStr(o.summary, 300), next_protocol: o.next_protocol,
    reason: sStr(o.reason, 300), schedule };
  if (BLOCKED.test(out.summary + out.reason + schedule.map(x => x.note).join(' '))) return null;
  return out;
}

const json = (obj, status, cors) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Оставляем только поля, нужные для промпта. Сырых пульсовых рядов и идентификаторов здесь нет.
function sanitize(p) {
  if (!p || !PROTOS.includes(p.protocol)) return null;
  if (!Number.isInteger(p.day) || p.day < 1 || p.day > 10000) return null;
  if (!Array.isArray(p.vuln) || p.vuln.length !== 3 || !p.vuln.every(v => Number.isFinite(v) && v >= 0 && v <= 100)) return null;
  const recent = Array.isArray(p.recent) ? p.recent.slice(-5).map(r => ({
    proto: PROTOS.includes(r?.proto) ? r.proto : null,
    delta: Number.isFinite(r?.delta) ? Math.round(r.delta) : null,
    disc: Number.isFinite(r?.disc) ? r.disc : null,
  })) : [];
  return { protocol: p.protocol, day: p.day, vuln: p.vuln.map(Math.round), recent };
}

// Проверяем ответ модели: строки короткие, без медицинских формулировок.
function clean(out) {
  if (!out || typeof out.title !== 'string' || !Array.isArray(out.intro)) return null;
  const title = out.title.slice(0, 60);
  const intro = out.intro.filter(x => typeof x === 'string').slice(0, 4).map(x => x.slice(0, 200));
  if (!intro.length || BLOCKED.test(title + intro.join(' '))) return null;
  return { title, intro };
}

export default {
  async fetch(req, env) {
    const origin = env.ALLOWED_ORIGIN || '';
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password',
      'Vary': 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const reqUrl = new URL(req.url);
    if (reqUrl.pathname === '/library' || reqUrl.pathname.startsWith('/files/')) return libraryRoute(req, env, reqUrl, cors);
    if (req.method !== 'POST') return json({ error: 'method' }, 405, cors);
    if (req.headers.get('Origin') !== origin) return json({ error: 'origin' }, 403, cors);

    const raw = await req.text();
    if (raw.length > (raw.includes('"action":"transcribe"') ? 9000000 : MAX_BODY)) return json({ error: 'too large' }, 413, cors);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: 'json' }, 400, cors); }
    // Действия администратора: пароль проверяется здесь, на сервере.
    if (body && body.action) {
      const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      if (!env.ADMIN_PASSWORD || body.password !== env.ADMIN_PASSWORD) return json({ error: 'forbidden' }, 403, cors);
      if (body.action === 'admin-check') return json({ ok: true }, 200, cors);
      if (body.action === 'transcribe') {
        if (typeof body.audio !== 'string' || body.audio.length > 8000000) return json({ error: 'size' }, 413, cors);
        const bin = Uint8Array.from(atob(body.audio), c => c.charCodeAt(0));
        const fd = new FormData();
        fd.append('file', new Blob([bin], { type: sStr(body.mime, 40) || 'audio/mpeg' }), sStr(body.name, 80) || 'audio.mp3');
        fd.append('model', env.LLM_TRANSCRIBE_MODEL || 'whisper-1');
        fd.append('response_format', 'verbose_json');
        const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
        const tr = await fetch(base + '/audio/transcriptions', { method: 'POST', headers: { 'Authorization': 'Bearer ' + env.OPENAI_API_KEY }, body: fd });
        if (!tr.ok) return json({ error: 'upstream' }, 502, cors);
        const jt = await tr.json();
        const segments = (Array.isArray(jt.segments) ? jt.segments : []).slice(0, 60)
          .map(x => ({ start: Math.round(Number(x.start) || 0), text: sStr(String(x.text || '').trim(), 140) }))
          .filter(x => x.text);
        return json({ segments }, 200, cors);
      }
      if (body.action === 'chat') {
        const msgs = Array.isArray(body.messages)
          ? body.messages.slice(-20).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
              .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }))
          : [];
        if (!msgs.length) return json({ error: 'messages' }, 400, cors);
        const sys = body.mode === 'create' ? CREATE_SYSTEM : CHAT_SYSTEM;
        const extra = [];
        if (Array.isArray(body.files) && body.files.length) extra.push('Звуки в библиотеке (id — название): ' + body.files.slice(0, 20).map(f => sStr(f.id, 40) + ' — ' + sStr(f.name, 60)).join('; ') + '.');
        if (Array.isArray(body.protocols) && body.protocols.length) extra.push('Протоколы (id — название): ' + body.protocols.slice(0, 20).map(p => sStr(p.id, 40) + ' — ' + sStr(p.name, 60)).join('; ') + '.');
        extra.push('Чтобы прикрепить звук к протоколу, добавь блок ```attach с JSON {"file": "id звука", "protocol": "id протокола"}.');
        const sysFull = sys + '\n' + extra.join('\n');
        const rr = await llmText(env, [{ role: 'system', content: sysFull }, ...msgs], 2500, false);
        if (rr == null) return json({ error: 'upstream' }, 502, cors);
        let txt = rr.text;
        const truncated = rr.finish === 'length';
        const m = txt.match(/```json\s*([\s\S]*?)```/);
        const atm = txt.match(/```attach\s*([\s\S]*?)```/);
        let attach = null;
        if (atm) { try { const a = JSON.parse(atm[1]); if (typeof a.file === 'string' && typeof a.protocol === 'string') attach = { file: sStr(a.file, 40), protocol: sStr(a.protocol, 40) }; } catch (e) { attach = null; } }
        const im = txt.match(/```ideas\s*([\s\S]*?)```/);
        let ideas = null;
        if (im) {
          try {
            const arr = JSON.parse(im[1]);
            ideas = (Array.isArray(arr) ? arr : []).slice(0, 5).filter(d => d && typeof d.name === 'string')
              .map(d => ({ name: sStr(d.name, 60), mechanic: sStr(d.mechanic, 200), sound: sStr(d.sound, 60), visual: sStr(d.visual, 60) }));
            if (!ideas.length) ideas = null;
          } catch (e) { ideas = null; }
        }
        const am = txt.match(/```assets\s*([\s\S]*?)```/);
        let assets = null;
        if (am) {
          try {
            const arr = JSON.parse(am[1]);
            assets = (Array.isArray(arr) ? arr : []).slice(0, 3)
              .filter(a => a && (a.kind === 'sound' || a.kind === 'media') && typeof a.label === 'string')
              .map(a => ({ kind: a.kind, label: sStr(a.label, 80), purpose: sStr(a.purpose, 160) }));
            if (!assets.length) assets = null;
          } catch (e) { assets = null; }
        }
        let proposal = null;
        if (m) { try { proposal = protoClean(JSON.parse(m[1])); } catch (e) {} }
        const reply0 = txt.replace(/```json[\s\S]*?```/g, '').replace(/```assets[\s\S]*?```/g, '').replace(/```ideas[\s\S]*?```/g, '').replace(/```attach[\s\S]*?```/g, '').trim().slice(0, 4000);
        const reply = reply0 + (truncated ? '\n\n(ответ обрезан по длине — напишите «продолжи»)' : '');
        const safeReply = BLOCKED.test(reply) ? 'Я не могу давать медицинских обещаний. Переформулируйте задачу без них.' : reply;
        return json({ reply: safeReply, proposal, assets, ideas, attach }, 200, cors);
      }
      if (body.action === 'schedule') {
        const lib = Array.isArray(body.library)
          ? body.library.slice(0, 30).filter(x => x && typeof x.id === 'string' && PROTOS.includes(x.base))
              .map(x => ({ id: sStr(x.id, 40), name: sStr(x.name, 60), base: x.base, description: sStr(x.description, 200) }))
          : [];
        const sum = adviseSanitize(body.summary);
        const days = Number.isInteger(body.days) ? Math.min(60, Math.max(1, body.days)) : 14;
        if (!lib.length || !sum) return json({ error: 'input' }, 400, cors);
        const ids = new Set(lib.map(x => x.id));
        const rs = await llmText(env, [{ role: 'system', content: SCHEDULE_SYSTEM },
          { role: 'user', content: JSON.stringify({ library: lib, days, summary: sum }) }], 800, true);
        if (rs == null) return json({ error: 'upstream' }, 502, cors);
        const txt = rs.text;
        let o;
        try { o = JSON.parse(txt); } catch { return json({ error: 'model output' }, 502, cors); }
        const schedule = (Array.isArray(o.schedule) ? o.schedule : [])
          .filter(x => Number.isInteger(x?.lesson) && x.lesson >= 1 && x.lesson <= days && ids.has(x.id))
          .slice(0, days).map(x => ({ lesson: x.lesson, id: x.id, note: sStr(x.note, 120) }));
        if (!schedule.length) return json({ error: 'invalid' }, 502, cors);
        return json({ schedule }, 200, cors);
      }
      if (body.action !== 'advise') return json({ error: 'action' }, 400, cors);
      const sum = adviseSanitize(body.summary);
      if (!sum) return json({ error: 'summary' }, 400, cors);
      const up2 = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: env.LLM_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini',
          response_format: { type: 'json_object' }, temperature: 0.3, max_tokens: 600,
          messages: [{ role: 'system', content: ADVISE_SYSTEM }, { role: 'user', content: JSON.stringify(sum) }],
        }),
      });
      if (!up2.ok) return json({ error: 'upstream' }, 502, cors);
      let adv;
      try { adv = adviseClean(JSON.parse((await up2.json()).choices[0].message.content)); }
      catch { return json({ error: 'model output' }, 502, cors); }
      return adv ? json(adv, 200, cors) : json({ error: 'invalid' }, 502, cors);
    }
    const prof = sanitize(body);
    if (!prof) return json({ error: 'profile' }, 400, cors);

    const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const up = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.LLM_MODEL || env.OPENAI_MODEL || 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        temperature: 0.7,
        max_tokens: 300,
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: JSON.stringify(prof) }],
      }),
    });
    if (!up.ok) return json({ error: 'upstream' }, 502, cors);

    let out;
    try { out = JSON.parse((await up.json()).choices[0].message.content); }
    catch { return json({ error: 'model output' }, 502, cors); }
    const safe = clean(out);
    if (!safe) return json({ error: 'invalid' }, 502, cors);
    return json(safe, 200, cors);
  },
};
