export function initializeEditor(workspace, authHeaders) {
  const el = id => workspace.querySelector('#' + id);
  let nonce, url;
  const dialog = el('editor-confirm');
  function confirmAction(trigger, title, message, action) {
    el('confirm-title').textContent = title;
    el('confirm-message').textContent = message;
    dialog.querySelector('.danger').textContent = action;
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise(resolve => dialog.addEventListener('close', () => {
      if (!workspace.hidden && trigger.isConnected) trigger.focus({preventScroll:true});
      resolve(dialog.returnValue === 'confirm');
    }, {once:true}));
  }
  window.addEventListener('hashchange', () => { if (dialog.open) dialog.close(); });
  function update() {
    const size = el('body').value.trim().length;
    const limit = el('file').files.length ? 1000 : 4000;
    el('count').textContent = size + ' / ' + limit;
    el('review').disabled = !size || size > limit;
    nonce = crypto.randomUUID();
  }
  function setPhoto(figure, source, alt) {
    figure.replaceChildren();
    if (source) {
      const image = new Image();
      image.alt = alt;
      image.src = source;
      figure.append(image);
    }
    figure.hidden = !source;
  }
  function picture() {
    const file = el('file').files[0];
    if (url) URL.revokeObjectURL(url);
    if (file && file.size > 8 * 1024 * 1024) {
      el('status').textContent = 'Оберіть файл до 8 МБ.';
      el('file').value = '';
    } else el('status').textContent = '';
    const selected = el('file').files[0];
    url = selected ? URL.createObjectURL(selected) : '';
    el('thumbWrap').hidden = el('remove').hidden = !url;
    el('fileLabel').textContent = url ? 'Замінити фото' : 'Додати фото';
    setPhoto(el('thumbWrap'), url, 'Обране фото');
    update();
  }
  el('body').oninput = update;
  el('file').onchange = picture;
  el('remove').onclick = () => { el('file').value = ''; picture(); };
  const BUILTIN = [
    ['Заміна уроків', 'Заміни уроків на завтра:\n\n#заміни'],
    ['Подія', 'Подія ліцею\n\nКоли: \nДе: \nДеталі: \n\n#події'],
    ['Нагадування', 'Нагадуємо: \n\n#нагадування']
  ];
  let saved = [];
  function drawTemplates() {
    const select = el('template');
    select.replaceChildren(new Option('Без шаблону', ''));
    BUILTIN.forEach(([name], i) => select.append(new Option(name, 'b' + i)));
    saved.forEach(item => select.append(new Option('★ ' + item.name, 's' + item.id)));
    el('template-delete').hidden = true;
  }
  async function loadTemplates() {
    try { saved = (await call({}, '/api/templates')).items; } catch { saved = []; }
    drawTemplates();
  }
  el('template').onchange = () => {
    const value = el('template').value;
    el('template-delete').hidden = !value.startsWith('s');
    if (!value) return;
    const body = value.startsWith('b') ? BUILTIN[+value.slice(1)][1] : saved.find(t => 's' + t.id === value)?.body;
    if (body === undefined) return;
    el('body').value = body;
    update();
    el('body').focus();
  };
  el('template-save').onclick = async () => {
    const text = el('body').value.trim();
    if (!text) { el('status').textContent = 'Спочатку введіть текст новини.'; return; }
    const name = (prompt('Назва шаблону (до 40 знаків):') || '').trim();
    if (!name) return;
    const data = new FormData();
    data.set('name', name); data.set('body', text);
    try {
      saved = (await call({method:'POST', body:data}, '/api/templates')).items;
      drawTemplates();
      el('template').value = 's' + saved[0].id;
      el('template-delete').hidden = false;
      el('status').textContent = 'Шаблон збережено.';
    } catch (err) { el('status').textContent = err.message; }
  };
  el('template-delete').onclick = async () => {
    const id = el('template').value.slice(1);
    if (!await confirmAction(el('template-delete'), 'Видалити шаблон?', 'Шаблон буде видалено назавжди.', 'Видалити')) return;
    try {
      await call({method:'DELETE'}, '/api/templates/' + id);
      saved = saved.filter(t => String(t.id) !== id);
      drawTemplates();
    } catch (err) { el('status').textContent = err.message; }
  };
  el('doc').onchange = () => {
    const file = el('doc').files[0];
    if (file && file.size > 8 * 1024 * 1024) { el('status').textContent = 'Оберіть файл до 8 МБ.'; el('doc').value = ''; }
    else el('status').textContent = '';
    const chosen = el('doc').files[0];
    el('docLabel').textContent = chosen ? chosen.name : 'Додати файл';
    el('doc-remove').hidden = !chosen;
    nonce = crypto.randomUUID();
  };
  el('doc-remove').onclick = () => { el('doc').value = ''; el('doc').onchange(); };
  el('schedule-on').onchange = () => {
    const on = el('schedule-on').checked;
    el('schedule-at').hidden = el('schedule-hint').hidden = !on;
    if (on && !el('schedule-at').value) {
      const t = new Date(Date.now() + 3600e3);
      t.setMinutes(0, 0, 0);
      el('schedule-at').value = new Date(t - t.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
    }
    el('publish').textContent = on ? 'Запланувати публікацію' : 'Опублікувати для підписників';
    nonce = crypto.randomUUID();
  };
  el('schedule-at').oninput = () => { nonce = crypto.randomUUID(); };
  for (const id of ['btn-text', 'btn-url', 'poll-q', 'poll-opts']) el(id).oninput = () => { nonce = crypto.randomUUID(); };
  const when = () => el('schedule-on').checked ? Math.floor(new Date(el('schedule-at').value).getTime() / 1000) : 0;
  const pollOptions = () => el('poll-opts').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  function extrasError() {
    const text = el('btn-text').value.trim(), url = el('btn-url').value.trim();
    if ((text || url) && (!text || !/^https:\/\/\S+$/.test(url))) return 'Кнопка: введіть назву та посилання, що починається з https://';
    const q = el('poll-q').value.trim(), opts = pollOptions();
    if ((q || opts.length) && (!q || opts.length < 2 || opts.length > 10 || new Set(opts.map(o => o.toLowerCase())).size !== opts.length))
      return 'Опитування: запитання та від 2 до 10 різних варіантів.';
    if (el('schedule-on').checked && !(when() > Date.now() / 1000 + 60)) return 'Оберіть майбутні дату й час публікації.';
    return '';
  }
  function fmt(ts) { return new Date(ts * 1000).toLocaleString('uk-UA', {dateStyle:'medium', timeStyle:'short'}); }
  function showPreview(show) {
    el('composer').hidden = show;
    el('confirmation').hidden = !show;
    el('title').textContent = show ? 'Попередній перегляд' : 'Нова публікація';
    el('status').textContent = '';
    window.scrollTo(0,0);
  }
  el('review').onclick = () => {
    const problem = extrasError();
    if (problem) { el('status').textContent = problem; return; }
    el('previewText').textContent = el('body').value.trim();
    const extras = el('previewExtras');
    extras.replaceChildren();
    const doc = el('doc').files[0];
    if (doc) node('li', '📎 Файл: ' + doc.name, extras);
    if (el('btn-text').value.trim()) node('li', '🔗 Кнопка «' + el('btn-text').value.trim() + '» → ' + el('btn-url').value.trim(), extras);
    if (el('poll-q').value.trim()) node('li', '📊 Опитування: ' + el('poll-q').value.trim() + ' (' + pollOptions().length + ' варіанти)', extras);
    if (el('schedule-on').checked) node('li', '🕒 Буде опубліковано: ' + fmt(when()), extras);
    el('previewWrap').hidden = !url;
    setPhoto(el('previewWrap'), url, 'Фото до публікації');
    showPreview(true);
  };
  el('edit').onclick = () => showPreview(false);
  async function call(options = {}, path = '/api/editor') {
    let r;
    try {r = await fetch(path, {...options, headers: authHeaders()});}
    catch {throw Error('Немає зв’язку із сервером. Перевірте інтернет і спробуйте ще раз.');}
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      throw Error(data.error || 'Не вдалося виконати запит. Спробуйте ще раз.');
    }
    return r.json();
  }
  el('publish').onclick = async () => {
    const data = new FormData();
    data.set('text', el('body').value.trim());
    data.set('nonce', nonce);
    if (el('file').files.length) data.set('photo', el('file').files[0]);
    if (el('doc').files.length) data.set('document', el('doc').files[0]);
    if (el('btn-url').value.trim()) { data.set('btn_text', el('btn-text').value.trim()); data.set('btn_url', el('btn-url').value.trim()); }
    if (el('poll-q').value.trim()) { data.set('poll_q', el('poll-q').value.trim()); pollOptions().forEach(o => data.append('poll_opt', o)); }
    const planned = el('schedule-on').checked;
    if (planned) data.set('when', String(when()));
    el('publish').disabled = el('edit').disabled = true;
    el('status').textContent = planned ? 'Плануємо…' : 'Публікуємо…';
    try {
      await call({method:'POST', body:data}, '/api/post');
      el('confirmation').hidden = true;
      el('title').textContent = planned ? 'Заплановано' : 'Опубліковано';
      el('status').textContent = planned
        ? 'Публікацію заплановано на ' + fmt(when()) + '. Її можна скасувати нижче.'
        : 'Новина у стрічці. Розсилку підписникам додано до черги.';
      el('next').hidden = false;
      loadScheduled();
    } catch (err) {el('status').textContent = err.message;}
    finally {el('publish').disabled = el('edit').disabled = false;}
  };
  el('next').onclick = () => {
    el('body').value = el('file').value = '';
    for (const id of ['btn-text', 'btn-url', 'poll-q', 'poll-opts']) el(id).value = '';
    el('doc').value = ''; el('doc').onchange();
    el('schedule-on').checked = false; el('schedule-on').onchange();
    el('template').value = ''; el('template-delete').hidden = true;
    picture(); el('next').hidden = true; showPreview(false); el('body').focus();
  };
  const tabs = [...workspace.querySelectorAll('[data-view]')];
  for (const tab of tabs) tab.onclick = () => {
    if (tab.getAttribute('aria-pressed') === 'true') return;
    for (const other of tabs) {
      const active = other === tab;
      el(other.dataset.view).hidden = !active;
      other.setAttribute('aria-pressed', String(active));
    }
    if (tab.dataset.view === 'pollview') loadList('polls');
    if (tab.dataset.view === 'caseview' && !pages.cases) loadList('cases');
    if (tab.dataset.view === 'ideaview' && !pages.ideas) loadList('ideas');
    if (tab.dataset.view === 'statsview') loadStats();
    if (tab.dataset.view === 'eventview') loadList('events');
  };

  async function loadStats() {
    const list = el('audience-stats'), message = el('stats-message');
    list.replaceChildren();
    message.textContent = 'Завантажуємо статистику…';
    try {
      const stats = await call({}, '/api/stats');
      const captions = {
        total: 'Усього користувачів',
        day: 'Активні за 24 години',
        week: 'Активні за 7 днів',
        starters: 'Запускали бота через /start',
        subscribers: 'Підписники'
      };
      for (const [key, label] of Object.entries(captions)) {
        const card = node('div', undefined, list);
        node('dt', label, card);
        node('dd', String(stats[key]), card);
      }
      message.textContent = '';
    } catch (error) {
      message.textContent = error.message;
    }
    loadNewsStats();
  }
  async function loadNewsStats() {
    const [box, topics, hoursBox] = ['news-stats', 'topic-stats', 'hour-stats'].map(el);
    [box, topics, hoursBox].forEach(b => b.replaceChildren());
    try {
      const data = await call({}, '/api/news-stats');
      if (!data.items.length) node('p', 'Новин поки немає.', box, 'meta');
      for (const item of data.items) {
        const row = node('article', undefined, box, 'item');
        node('h3', item.title, row);
        const reach = item.recipients ? Math.round(100 * item.views / item.recipients) + '% від розсилки · ' : '';
        node('small', (item.ts ? fmt(item.ts) + ' · ' : '') + 'Розіслано: ' + (item.recipients ?? '—') + ' · Прочитали в застосунку: ' + item.views + (reach ? ' · ' + reach.replace(' · ', '') : ''), row);
        const bar = node('meter', undefined, row);
        bar.max = Math.max(item.recipients || 0, item.views, 1); bar.value = item.views;
        bar.setAttribute('aria-label', 'Перегляди: ' + item.title);
      }
      if (!data.topics.length) node('p', 'Додайте до новин хештеги (напр. #події), і тут з’являться популярні теми.', topics, 'meta');
      for (const t of data.topics) node('p', '#' + t.tag + ' — ' + t.views + ' переглядів у ' + t.posts + ' новинах', topics);
      const shift = Math.round(-new Date().getTimezoneOffset() / 60);
      const local = Array.from({length: 24}, (_, h) => data.hours_utc[((h - shift) % 24 + 24) % 24]);
      const peak = Math.max(...local);
      if (!peak) node('p', 'Даних про перегляди поки немає.', hoursBox, 'meta');
      else {
        const best = local.map((v, h) => [v, h]).sort((a, b) => b[0] - a[0]).slice(0, 3).filter(x => x[0]).map(x => x[1] + ':00');
        node('p', 'Найактивніші години: ' + best.join(', ') + '. Публікуйте трохи раніше.', hoursBox);
        local.forEach((v, h) => {
          const row = node('div', undefined, hoursBox, 'row');
          node('span', String(h).padStart(2, '0') + ':00', row);
          const m = node('meter', undefined, row); m.max = peak; m.value = v;
          m.setAttribute('aria-label', h + ':00 — ' + v);
          node('span', String(v), row, 'meta');
        });
      }
    } catch (error) { node('p', error.message, box, 'notice'); }
  }
  async function loadScheduled() {
    const box = el('scheduledBox'), list = el('scheduledList');
    try {
      const { items } = await call({}, '/api/scheduled');
      list.replaceChildren();
      box.hidden = !items.length;
      for (const item of items) {
        const row = node('article', undefined, list, 'item');
        node('h3', fmt(item.due), row);
        node('p', item.body.length > 160 ? item.body.slice(0, 160) + '…' : item.body, row);
        const flags = [item.photo && 'фото', item.document && 'файл', item.button && 'кнопка', item.poll && 'опитування'].filter(Boolean);
        if (flags.length) node('small', 'Додано: ' + flags.join(', '), row);
        const cancel = node('button', 'Скасувати публікацію', row);
        cancel.onclick = async () => {
          if (!await confirmAction(cancel, 'Скасувати публікацію?', 'Заплановану новину буде видалено.', 'Скасувати')) return;
          cancel.disabled = true;
          try { await call({method:'DELETE'}, '/api/scheduled/' + item.id); loadScheduled(); }
          catch (err) { el('status').textContent = err.message; cancel.disabled = false; }
        };
      }
    } catch { /* список необов’язковий */ }
  }
  function node(name, text, parent, klass) {
    const child = document.createElement(name);
    if (text !== undefined) child.textContent = text;
    if (klass) child.className = klass;
    parent.append(child);
    return child;
  }
  function renderPoll(item, parent) {
    const article = node('article',undefined,parent,'item');
    const total = Object.values(item.counts).reduce((a,b)=>a+b,0);
    node('h3',item.question,article);
    node('small','Усього голосів — '+total,article);
    item.options.forEach((label,i)=>{
      const count = item.counts[i] || 0;
      const row = node('div',undefined,article,'row');
      node('span',label,row); node('span',String(count),row,'meta');
      const bar = node('meter',undefined,article);
      bar.max = total || 1; bar.value = count; bar.setAttribute('aria-label',label);
    });
    const remove = node('button','Видалити опитування',article);
    remove.onclick = async () => {
      if (!await confirmAction(remove, 'Видалити опитування?', '«'+item.question+'». Усі голоси буде видалено.', 'Видалити')) return;
      remove.disabled = true;
      try {
        await call({method:'DELETE'},'/api/polls/'+item.id);
        article.remove();
        await loadList('polls');
      } catch (e) {
        el('pollsError').textContent = e.message;
        remove.disabled = false;
      }
    };
  }
  function renderIdea(item, parent) {
    const article = node('article', undefined, parent, 'item');
    node('p', item.body, article);
    node('small', '👍 ' + item.votes + ' · ' + fmt(item.created), article);
    const label = node('label', 'Статус', article);
    const select = node('select', undefined, label);
    for (const status of ['На розгляді', 'Прийнято', 'Виконано', 'Відхилено']) node('option', status, select);
    select.value = item.status;
    const note = node('p', '', article, 'notice');
    note.setAttribute('role', 'status');
    select.onchange = async () => {
      const data = new FormData();
      data.set('id', item.id); data.set('status', select.value);
      select.disabled = true;
      try { await call({method:'POST', body:data}, '/api/ideas'); note.textContent = 'Статус збережено'; }
      catch (err) { note.textContent = err.message; select.value = item.status; }
      finally { select.disabled = false; }
      item.status = select.value;
    };
    const remove = node('button', 'Видалити ідею', article);
    remove.onclick = async () => {
      if (!await confirmAction(remove, 'Видалити ідею?', 'Ідею та всі голоси буде видалено.', 'Видалити')) return;
      remove.disabled = true;
      try { await call({method:'DELETE'}, '/api/ideas/' + item.id); article.remove(); }
      catch (err) { note.textContent = err.message; remove.disabled = false; }
    };
  }
  function renderEvent(item, parent) {
    const article = node('article', undefined, parent, 'item');
    node('h3', item.title, article);
    const past = item.starts * 1000 < Date.now();
    node('small', fmt(item.starts) + (item.place ? ' · ' + item.place : '') + ' · нагадувань: ' + item.reminders +
      (past ? ' · минула' : ''), article);
    if (item.note) node('p', item.note, article);
    const remove = node('button', 'Видалити подію', article);
    remove.onclick = async () => {
      if (!await confirmAction(remove, 'Видалити подію?', '«' + item.title + '». Нагадування учням не надійдуть.', 'Видалити')) return;
      remove.disabled = true;
      try { await call({method:'DELETE'}, '/api/events/' + item.id); article.remove(); }
      catch (err) { el('eventsError').textContent = err.message; remove.disabled = false; }
    };
  }
  function renderCase(item, parent) {
    const card = node('details',undefined,parent);
    const summary = node('summary','№ '+item.id+' · '+item.body.split('\n')[0]+' — '+item.state,card);
    node('p',item.body,card,'casebody');
    const form = node('form',undefined,card);
    const select = node('select',undefined,node('label','Статус',form));
    for (const state of ['Отримано','Розглядаємо','Є відповідь']) node('option',state,select);
    select.value=item.state;
    const answer = node('textarea',undefined,node('label','Відповідь учневі',form));
    answer.value=item.answer; answer.maxLength=2000;
    const save=node('button','Зберегти',form,'primary');
    const notice=node('p','',form,'notice'); notice.setAttribute('role','status');
    form.oninput=()=>{form.dataset.dirty='true'; notice.textContent='Є незбережені зміни';};
    form.onsubmit=async ev=>{
      ev.preventDefault(); save.disabled=select.disabled=answer.disabled=true;
      form.dataset.saving='true';
      const data=new FormData();
      data.set('id',item.id); data.set('version',item.version);
      data.set('state',select.value); data.set('answer',answer.value.trim());
      try {
        await call({method:'POST',body:data},'/api/cases');
        item.version++; summary.textContent='№ '+item.id+' · '+item.body.split('\n')[0]+' — '+data.get('state');
        delete form.dataset.dirty;
        notice.textContent='Зміни збережено';
      } catch(e){notice.textContent=e.message;}
      finally{delete form.dataset.saving;save.disabled=select.disabled=answer.disabled=false;}
    };
  }
  const pages={};
  async function loadList(kind, before) {
    const list=el(kind+'List'), more=el(kind+'More');
    const error=el(kind+'Error'), refresh=workspace.querySelector('[data-refresh="'+kind+'"]');
    if (!before && list.querySelector('[data-saving]')) {
      error.textContent='Дочекайтеся завершення збереження.';
      return;
    }
    error.textContent='';
    const generation=Symbol();
    pages[kind]=generation;
    refresh.disabled=more.disabled=true;
    list.setAttribute('aria-busy','true');
    if (!before) list.inert=true;
    try {
      const result=await call({},'/api/'+kind+(before?'?before='+before:''));
      if (pages[kind]!==generation) return;
      if (!before) list.replaceChildren();
      more.hidden=true;
      const draw={polls:renderPoll,ideas:renderIdea,events:renderEvent}[kind]||renderCase;
      result.items.forEach(item=>draw(item,list));
      const empty={polls:'Опитувань поки немає',ideas:'Ідей поки немає',events:'Подій поки немає'}[kind]||'Звернень поки немає';
      if (!before && !result.items.length) node('p',empty,list,'meta');
      if (result.has_more) {more.hidden=false;more.onclick=()=>loadList(kind,result.items.at(-1).id);}
    } catch(e){if(pages[kind]===generation) error.textContent=e.message;}
    finally{
      if(pages[kind]===generation){
        refresh.disabled=more.disabled=false;
        list.setAttribute('aria-busy','false');
        list.inert=false;
      }
    }
  }
  workspace.querySelectorAll('[data-refresh]').forEach(b=>b.onclick=async()=>{
    if (b.dataset.refresh==='cases' && el('casesList').querySelector('[data-dirty]') &&
        !await confirmAction(b, 'Оновити список?', 'Незбережені зміни у зверненнях буде втрачено.', 'Оновити')) return;
    loadList(b.dataset.refresh);
  });
  let pollNonce=crypto.randomUUID();
  el('pollform').oninput=()=>{pollNonce=crypto.randomUUID();};
  el('pollform').onsubmit=async ev=>{
    ev.preventDefault();
    const form=ev.currentTarget, data=new FormData(form);
    const options=el('choices').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    options.forEach(s=>data.append('option',s));
    data.set('nonce',pollNonce);
    const controls = [...form.querySelectorAll('input,textarea,button')];
    controls.forEach(control=>control.disabled=true);
    try {
      await call({method:'POST',body:data},'/api/polls');
      form.reset();pollNonce=crypto.randomUUID();
      el('pollmsg').textContent='Опитування опубліковано';
      await loadList('polls');
    } catch(e){el('pollmsg').textContent=e.message;}
    finally{controls.forEach(control=>control.disabled=false);}
  };

  el('eventform').onsubmit = async ev => {
    ev.preventDefault();
    const form = ev.currentTarget, data = new FormData(form);
    const starts = new Date(el('event-at').value).getTime();
    if (!Number.isFinite(starts)) { el('eventmsg').textContent = 'Вкажіть дату й час події.'; return; }
    data.set('starts', String(Math.floor(starts / 1000)));
    const controls = [...form.querySelectorAll('input,textarea,button')];
    controls.forEach(control => control.disabled = true);
    try {
      await call({method:'POST', body:data}, '/api/events');
      form.reset();
      el('eventmsg').textContent = 'Подію додано в календар учнів';
      await loadList('events');
    } catch (e) { el('eventmsg').textContent = e.message; }
    finally { controls.forEach(control => control.disabled = false); }
  };

  const access = el('editor-access');
  const tabGroup = workspace.querySelector('.editor-tabs');
  const content = workspace.querySelector('.editor-content');
  return async function checkAccess() {
    el('access-retry').hidden = true;
    access.hidden = false;
    access.textContent = 'Перевіряємо доступ…';
    try {
      await call();
      tabs.forEach(tab => { tab.disabled = false; });
      el('composer').disabled = false;
      access.textContent = '';
      access.hidden = true;
      tabGroup.hidden = content.hidden = false;
      if (!nonce) update();
      loadTemplates();
      loadScheduled();
    } catch (error) {
      tabGroup.hidden = content.hidden = true;
      access.textContent = error.message;
      el('access-retry').hidden = false;
      access.hidden = false;
    }
  };
}
