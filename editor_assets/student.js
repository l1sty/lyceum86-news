const themeColors = {
  violet: ['Індиго', 242], blue: ['Синій', 216], sky: ['Блакитний', 196],
  green: ['Смарагд', 152], yellow: ['Бурштин', 38], orange: ['Корал', 16],
  red: ['Рубін', 352], pink: ['Фуксія', 318]
};

function applyTheme(key) {
  if (!Object.hasOwn(themeColors, key)) key = 'violet';
  document.documentElement.dataset.theme = key;
  document.documentElement.style.setProperty('--hue', themeColors[key][1]);
}

let initialTheme = 'violet';
try { initialTheme = localStorage.getItem('lyceum-theme') || 'violet'; } catch {}
applyTheme(initialTheme);

const paths = {
  back: 'M15 18l-6-6 6-6',
  heart: 'M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 6l-1.1-1.2a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z',
  bell: 'M5 17h14l-2-3v-4a5 5 0 0 0-10 0v4l-2 3Zm5 3q2 2 4 0',
  news: 'M5 4h15v15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8h2Zm0 0v14m4-10h7m-7 4h7m-7 4h4',
  polls: 'M4 4v16h16M8 15v-4m5 4V6m5 9V9',
  feedback: 'M21 11a9 8 0 0 1-13 7l-5 2 1-5a9 8 0 1 1 17-4Z',
  status: 'M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Z',
  home: 'M2 11l10-8 10 8M5 10v11h5v-7h4v7h5V10',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c0-8 16-8 16 0',
  users: 'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20c0-8 16-8 16 0m-1-15q5 2 2 7m0 3q3 1 3 5',
  mute: 'M3 3l18 18M7 9v5l-2 3h12m0-5v-2a5 5 0 0 0-6-5m-1 15q2 2 4 0',
  editor: 'M4 20l5-1L21 7l-4-4L5 15l-1 5Zm10-14 4 4',
  game: 'M6 7h12c4 0 6 14 1 12l-4-4H9l-4 4C0 21 2 7 6 7Zm1 3v4m-2-2h4m7-1h.1m2 2h.1',
  telegram: 'M21 4 3 11l6 2 2 6 3-4 5 4 2-15ZM9 13l9-6-6 8',
  calendar: 'M4 6h16v14H4ZM4 10h16M8 3v5m8-5v5',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5'
};

function icon(key) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[key] + '"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });

// [3dObjectKind, label, subtitle, wide?]
const actions = {
  polls: ['polls', 'Опитування', 'Голосування учнів'],
  feedback: ['feedback', 'Звернення', 'Скарги та ідеї'],
  status: ['status', 'Статус', 'Перевірити за кодом'],
  subscribe: ['bell', 'Сповіщення', 'Оголошення в чаті'],
  editor: ['editor', 'Редакція', 'Новини, опитування та звернення', true],
  ideas: ['cap', 'Ідеї', 'Пропонуйте й підтримуйте', false],
  events: ['calendar', 'Календар', 'Події ліцею'],
  mafia: ['hat', 'Мафія', 'Рольова гра для 6–12 учасників', true],
  valentines: ['heart', 'Валентинки', 'Анонімна пошта ліцею', true]
};

const params = new URLSearchParams(location.search);
let launch = params.get('launch') || '';
try {
  if (launch) sessionStorage.setItem('school-launch', launch);
  else launch = sessionStorage.getItem('school-launch') || '';
} catch {}

let staff = params.get('editor') === '1' ? ['editor'] : [];

// [title, intro, sectionTitle, tiles, header3dObject]
const pages = {
  home: ['Простір ліцею', '', 'Сервіси ліцею', ['polls', 'feedback', 'status', 'subscribe', 'events'], null],
  community: ['Спільнота', 'Голосуйте в опитуваннях і пишіть редакції.', '', ['polls', 'ideas', 'feedback', 'status'], 'community'],
  entertainment: ['Розваги', 'Ігри з однокласниками та анонімна пошта.', '', ['mafia', 'valentines'], null],
  profile: ['Мій профіль', '', '', [], null],
  news: ['Останні новини', 'Оголошення редакції ліцею.', '', [], 'news'],
  polls: ['Опитування', 'Оберіть відповідь, щоб проголосувати.', '', [], 'polls'],
  feedback: ['Скарги та пропозиції', 'Напишіть редакції ліцею.', '', [], 'feedback'],
  status: ['Статус звернення', 'Введіть код, який отримали після надсилання.', '', [], 'status'],
  ideas: ['Ідеї учнів', 'Пропонуйте зміни та підтримуйте ідеї однокласників.', '', [], 'community'],
  valentines: ['Анонімні валентинки', 'Отримувач побачить лише текст вашої валентинки.', '', [], 'heart'],
  editor: ['Редакція', '', '', [], 'editor'],
  events: ['Календар подій', 'Увімкніть нагадування — бот напише перед початком.', '', [], 'calendar']
};

const parentPages = { news: 'home', editor: 'home', events: 'home', valentines: 'entertainment', feedback: 'community', polls: 'community', status: 'community', ideas: 'community' };
const tabOrder = ['home', 'community', 'entertainment'];
const notice = document.querySelector('#notice');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const telegram = window.Telegram?.WebApp;
const backButton = telegram?.isVersionAtLeast?.('6.1') ? telegram.BackButton : null;

function haptic(kind = 'selection') {
  const hf = telegram?.HapticFeedback;
  if (!hf || !telegram?.isVersionAtLeast?.('6.1')) return;
  try {
    if (kind === 'selection') hf.selectionChanged();
    else if (kind === 'success' || kind === 'error' || kind === 'warning') hf.notificationOccurred(kind);
    else hf.impactOccurred(kind);
  } catch {}
}

/* ---------- Scheme (Auto / Dark / Light) & Telegram Chrome ---------- */
const lightMedia = matchMedia('(prefers-color-scheme: light)');
let schemePref = 'auto';
try { schemePref = localStorage.getItem('lyceum-scheme') || 'auto'; } catch {}
if (!['auto', 'dark', 'light'].includes(schemePref)) schemePref = 'auto';

function resolveScheme(pref) {
  if (pref === 'dark' || pref === 'light') return pref;
  if (telegram?.colorScheme === 'light' || telegram?.colorScheme === 'dark') return telegram.colorScheme;
  return lightMedia.matches ? 'light' : 'dark';
}

let sceneController = null;

function syncChrome() {
  const resolved = resolveScheme(schemePref);
  document.documentElement.dataset.scheme = resolved;
  const bg = resolved === 'light' ? '#eceef3' : '#000000';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = bg;
  if (telegram?.isVersionAtLeast?.('6.9')) telegram.setHeaderColor(bg);
  if (telegram?.isVersionAtLeast?.('6.1')) telegram.setBackgroundColor(bg);
  sceneController?.repaint();
}

/* ---------- 3D Engine & Lite Mode ---------- */
let sceneLoading = false;

async function ensure3D() {
  if (document.documentElement.hasAttribute('data-lite') || sceneController || sceneLoading) return;
  sceneLoading = true;
  try {
    const mod = await import('/app/assets/scene3d.js');
    if (document.documentElement.hasAttribute('data-lite')) return;
    sceneController = mod.start({
      reduced: reducedMotion.matches,
      haptic,
      onDegrade() {
        sceneController = null;
        setLite(true);
      }
    });
  } catch {
    setLite(true);
  } finally {
    sceneLoading = false;
  }
}

// Static images instead of live 3D: only automatic (weak device, slow frames, lost WebGL).
function setLite(enabled) {
  document.documentElement.toggleAttribute('data-lite', enabled);
  if (enabled) {
    sceneController?.stop();
    sceneController = null;
  } else {
    void ensure3D();
  }
}

/* ---------- Spring Motion Helpers ---------- */
const springPress = { type: 'spring', stiffness: 680, damping: 32, mass: 0.75 };
const springNav = { type: 'spring', stiffness: 460, damping: 36, mass: 0.85 };
const springPage = { duration: 0.22, easing: [0.22, 1, 0.36, 1] };

function canAnimate() {
  return !reducedMotion.matches && !document.hidden && !!window.Motion?.animate;
}

let pressedButton = null;
function releaseButton() {
  if (!pressedButton) return;
  const el = pressedButton;
  pressedButton = null;
  if (canAnimate()) window.Motion.animate(el, { scale: 1 }, springPress);
  else el.style.transform = '';
}

document.addEventListener('pointerdown', event => {
  const target = event.target.closest('button:not(:disabled):not(.switch), .avatar, .feature-card');
  if (!target || !canAnimate()) return;
  releaseButton();
  pressedButton = target;
  window.Motion.animate(target, { scale: target.classList.contains('tile') || target.classList.contains('feature-card') ? 0.975 : 0.95 }, springPress);
}, { passive: true });
window.addEventListener('pointerup', releaseButton, { passive: true });
window.addEventListener('pointercancel', releaseButton, { passive: true });
window.addEventListener('blur', releaseButton);

/* ---------- Theme Swatches ---------- */
const themeName = document.querySelector('#theme-name');
for (const [key, [name, hue]] of Object.entries(themeColors)) {
  const label = document.createElement('label');
  label.title = name;
  label.style.setProperty('--sample', hue);
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'theme';
  radio.value = key;
  radio.setAttribute('aria-label', name);
  radio.checked = key === document.documentElement.dataset.theme;
  if (radio.checked) themeName.textContent = name;
  radio.onchange = () => {
    applyTheme(key);
    themeName.textContent = name;
    haptic('selection');
    try { localStorage.setItem('lyceum-theme', key); } catch {}
  };
  const swatch = document.createElement('span');
  swatch.setAttribute('aria-hidden', 'true');
  label.append(radio, swatch);
  document.querySelector('.swatches').append(label);
}

/* ---------- Scheme & Lite & Fullscreen Controls ---------- */
document.querySelectorAll('#scheme-choice input').forEach(radio => {
  radio.checked = radio.value === schemePref;
  radio.onchange = () => {
    schemePref = radio.value;
    haptic('selection');
    try { localStorage.setItem('lyceum-scheme', schemePref); } catch {}
    syncChrome();
  };
});

const fsSetting = document.querySelector('#fullscreen-setting');
const fsSwitch = document.querySelector('#fullscreen-switch');
function syncFullscreen() {
  if (!telegram?.requestFullscreen || !fsSetting || !fsSwitch) return;
  fsSetting.hidden = false;
  fsSwitch.setAttribute('aria-checked', String(!!telegram.isFullscreen));
}
if (fsSwitch) {
  fsSwitch.onclick = () => {
    haptic('light');
    try {
      if (telegram?.isFullscreen) telegram.exitFullscreen?.();
      else telegram?.requestFullscreen?.();
    } catch {}
  };
}

/* ---------- Auth & API ---------- */
function authHeaders() {
  return {
    'X-Student-Launch': launch,
    'X-Telegram-Init-Data': window.Telegram?.WebApp?.initData || ''
  };
}

function retryState(view, message, retry) {
  const description = document.createElement('p');
  description.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.textContent = 'Повторити';
  button.onclick = retry;
  view.replaceChildren(description, button);
}

function studentRequest(path, options = {}) {
  return fetch('/app/api/' + path, { ...options, headers: authHeaders() });
}

async function requestData(path, fields) {
  const options = fields ? { method: 'POST', body: new URLSearchParams(fields) } : {};
  let response, data;
  try { response = await studentRequest(path, options); data = await response.json(); }
  catch { throw new Error('Не вдалося з’єднатися із сервером. Перевірте інтернет і спробуйте ще раз.'); }
  if (!response.ok) throw new Error(data.error || 'Дія тимчасово недоступна.');
  return data;
}

/* ---------- Editor Loader ---------- */
const editorWorkspace = document.querySelector('#editor-workspace');
let editorAccess, editorLoading = false;
async function openEditor() {
  if (editorLoading) return;
  editorLoading = true;
  try {
    if (!editorAccess) {
      const { initializeEditor } = await import('/app/assets/editor.js');
      editorAccess = initializeEditor(editorWorkspace, authHeaders);
    }
    await editorAccess();
  } catch {
    editorWorkspace.querySelector('#access-retry').hidden = false;
    editorWorkspace.querySelector('#editor-access').textContent = 'Не вдалося завантажити редакцію. Відкрийте її ще раз.';
  } finally {
    editorLoading = false;
  }
}
editorWorkspace.querySelector('#access-retry').onclick = openEditor;

/* ---------- Feedback Form ---------- */
const form = document.querySelector('#case-form');
const receipt = document.querySelector('.receipt');
function privacyNote() {
  const kind = form.elements.kind.value;
  document.querySelector('#privacy-note').textContent = kind === 'anonymous'
    ? 'Редактори отримають лише текст. Для анонімності не вказуйте свої контакти.'
    : 'Редактори отримають текст і ваш Telegram ID.';
}
form.addEventListener('change', privacyNote);
privacyNote();

let nonce;
form.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = form.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  const data = new FormData(form);
  nonce = nonce || crypto.randomUUID();
  data.set('nonce', nonce);
  submit.disabled = true;
  notice.textContent = '';
  try {
    const response = await studentRequest('feedback', { method: 'POST', body: data });
    const result = await response.json();
    if (!response.ok) { notice.textContent = result.error; haptic('error'); return; }
    receipt.querySelector('code').textContent = result.code;
    receipt.hidden = false;
    form.hidden = true;
    document.querySelector('#lookup-form').elements.code.value = result.code;
    haptic('success');
  } catch {
    notice.textContent = 'Не вдалося підтвердити надсилання. Спробуйте ще раз.';
    haptic('error');
  } finally {
    submit.disabled = false;
  }
});

document.querySelector('#new-case').onclick = () => {
  nonce = null;
  form.reset();
  privacyNote();
  receipt.hidden = true;
  form.hidden = false;
};

document.querySelector('#copy-code').onclick = async () => {
  const code = receipt.querySelector('code').textContent;
  try {
    await navigator.clipboard.writeText(code);
    notice.textContent = 'Код скопійовано.';
    haptic('success');
  } catch {
    notice.textContent = 'Скопіюйте код вручну: ' + code;
  }
};

/* ---------- Status Lookup ---------- */
document.querySelector('#lookup-form').onsubmit = async event => {
  event.preventDefault();
  const lookupForm = event.currentTarget;
  const submit = lookupForm.querySelector('button');
  if (submit.disabled) return;
  submit.disabled = true;
  const result = document.querySelector('#case-result');
  result.hidden = false;
  result.textContent = 'Перевіряємо статус…';
  try {
    const { state, answer } = await requestData('status', { code: lookupForm.elements.code.value });
    result.textContent = answer ? state + '\n\n' + answer : state;
    haptic('success');
  } catch (error) {
    result.textContent = error.message;
    haptic('error');
  } finally {
    submit.disabled = false;
  }
};

/* ---------- Polls ---------- */
let pollLoad = 0;
async function loadPolls() {
  const generation = ++pollLoad;
  const view = document.querySelector('#poll-view');
  view.textContent = 'Завантажуємо опитування…';
  try {
    const { items } = await requestData('polls');
    if (generation !== pollLoad) return;
    view.textContent = items.length ? '' : 'Активних опитувань поки немає.';
    for (const poll of items) {
      const card = document.createElement('article');
      card.className = 'post';
      const heading = document.createElement('h2');
      heading.textContent = poll.question;
      card.append(heading);
      poll.options.forEach((option, choice) => {
        const button = document.createElement('button');
        button.className = 'poll-option';
        button.textContent = option;
        button.setAttribute('aria-pressed', choice === poll.choice);
        button.onclick = async () => {
          const buttons = card.querySelectorAll('button');
          buttons.forEach(item => { item.disabled = true; });
          try {
            const { message } = await requestData('polls', { poll: poll.id, choice });
            buttons.forEach(item => item.setAttribute('aria-pressed', item === button));
            if (!view.hidden && generation === pollLoad) notice.textContent = message;
            haptic('success');
          } catch (error) {
            if (!view.hidden && generation === pollLoad) notice.textContent = error.message;
            haptic('error');
          } finally {
            buttons.forEach(item => { item.disabled = false; });
          }
        };
        card.append(button);
      });
      view.append(card);
    }
  } catch (error) {
    if (generation === pollLoad) retryState(view, error.message, loadPolls);
  }
}

/* ---------- Ideas ---------- */
let ideaLoad = 0;
function drawIdeas(items) {
  const list = document.querySelector('#ideas-list');
  list.replaceChildren();
  if (!items.length) list.textContent = 'Ідей поки немає. Станьте першим!';
  for (const idea of items) {
    const card = document.createElement('article');
    card.className = 'post idea';
    const text = document.createElement('p');
    text.textContent = idea.body;
    const meta = document.createElement('div');
    meta.className = 'idea-meta';
    const vote = document.createElement('button');
    vote.type = 'button';
    vote.className = 'idea-vote';
    const label = () => (idea.voted ? '👍 Підтримано · ' : '👍 Підтримати · ') + idea.votes;
    vote.textContent = label();
    vote.setAttribute('aria-pressed', idea.voted);
    vote.onclick = async () => {
      vote.disabled = true;
      try {
        const result = await requestData('ideas/' + idea.id + '/vote', { on: idea.voted ? '0' : '1' });
        idea.votes = result.votes;
        idea.voted = result.voted;
        vote.textContent = label();
        vote.setAttribute('aria-pressed', idea.voted);
        haptic('success');
      } catch (error) {
        notice.textContent = error.message;
        haptic('error');
      } finally {
        vote.disabled = false;
      }
    };
    meta.append(vote);
    if (idea.status !== 'На розгляді' || idea.own) {
      const badge = document.createElement('span');
      badge.className = 'idea-status';
      badge.dataset.status = idea.status;
      badge.textContent = (idea.own ? 'Ваша ідея · ' : '') + idea.status;
      meta.append(badge);
    }
    card.append(text, meta);
    list.append(card);
  }
}

async function loadIdeas() {
  const generation = ++ideaLoad;
  const list = document.querySelector('#ideas-list');
  list.textContent = 'Завантажуємо ідеї…';
  try {
    const { items } = await requestData('ideas');
    if (generation === ideaLoad) drawIdeas(items);
  } catch (error) {
    if (generation === ideaLoad) retryState(list, error.message, loadIdeas);
  }
}

const ideaForm = document.querySelector('#idea-form');
const ideaText = ideaForm.elements.text;
ideaText.addEventListener('input', () => {
  document.querySelector('#idea-count').textContent = ideaText.value.length + ' / 500 · до 3 ідей на добу';
});
ideaForm.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = ideaForm.querySelector('button[type="submit"]');
  if (submit.disabled) return;
  submit.disabled = true;
  notice.textContent = '';
  try {
    const { items } = await requestData('ideas', { text: ideaText.value.trim() });
    ideaForm.reset();
    ideaText.dispatchEvent(new Event('input'));
    ++ideaLoad;
    drawIdeas(items);
    notice.textContent = 'Дякуємо! Ідею опубліковано.';
    haptic('success');
  } catch (error) {
    notice.textContent = error.message;
    haptic('error');
  } finally {
    submit.disabled = false;
  }
});

/* ---------- News Feed ---------- */
let feedRequest;
let photos = [];
async function loadPhoto(figure, id, signal) {
  try {
    const response = await studentRequest('news/' + id + '/photo', { signal });
    if (!response.ok) throw new Error();
    const blob = await response.blob();
    if (signal.aborted) return;
    const url = URL.createObjectURL(blob);
    photos.push(url);
    const img = new Image();
    img.alt = 'Фото до оголошення';
    img.decoding = 'async';
    img.src = url;
    figure.replaceChildren(img);
  } catch {
    if (!signal.aborted) figure.textContent = 'Фото тимчасово недоступне.';
  } finally {
    figure.removeAttribute('aria-busy');
  }
}

async function downloadFile(item, button) {
  button.disabled = true;
  try {
    const response = await studentRequest('news/' + item.id + '/file');
    if (!response.ok) throw new Error();
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = item.file;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch {
    notice.textContent = 'Не вдалося завантажити файл. Спробуйте ще раз.';
  } finally {
    button.disabled = false;
  }
}

/* ---------- News feed: pages of 10, pull to refresh, reactions ---------- */
let feedCursor = null, feedLoading = false;
let reactionChoices = ['👍', '❤️', '🔥', '😂'];

function newsArticle(item, signal) {
  const article = document.createElement('article');
  article.className = 'post';
  if (item.ts) {
    const stamp = document.createElement('time');
    stamp.className = 'post-date';
    stamp.dateTime = new Date(item.ts * 1000).toISOString();
    stamp.textContent = new Date(item.ts * 1000).toLocaleString('uk-UA', { dateStyle: 'long', timeStyle: 'short' });
    article.append(stamp, document.createElement('br'));
  }
  article.append(item.body);
  if (item.button || item.file) {
    const actionsRow = document.createElement('div');
    actionsRow.className = 'news-actions';
    if (item.button) {
      const link = document.createElement('a');
      link.className = 'action';
      link.textContent = item.button.text;
      link.href = item.button.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.onclick = event => {
        if (telegram?.openLink) { event.preventDefault(); telegram.openLink(item.button.url); }
      };
      actionsRow.append(link);
    }
    if (item.file) {
      const file = document.createElement('button');
      file.type = 'button';
      file.className = 'secondary';
      file.textContent = '📎 ' + item.file;
      file.onclick = () => downloadFile(item, file);
      actionsRow.append(file);
    }
    article.append(actionsRow);
  }
  if (item.photo) {
    const figure = document.createElement('figure');
    figure.className = 'news-photo';
    figure.textContent = 'Завантажуємо фото…';
    figure.setAttribute('aria-busy', 'true');
    article.append(figure);
    void loadPhoto(figure, item.id, signal);
  }
  article.append(reactionBar(item));
  return article;
}

function reactionBar(item) {
  item.reactions ||= {};
  const bar = document.createElement('div');
  bar.className = 'reactions';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Реакції');
  const buttons = reactionChoices.map(kind => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reaction';
    button.innerHTML = '<span class="reaction-emoji" aria-hidden="true"></span><span class="reaction-count"></span>';
    button.querySelector('.reaction-emoji').textContent = kind;
    button.onclick = () => react(item, kind, update, button);
    return button;
  });
  function update() {
    buttons.forEach((button, i) => {
      const kind = reactionChoices[i], count = item.reactions[kind] || 0;
      button.setAttribute('aria-pressed', String(item.reaction === kind));
      button.setAttribute('aria-label', kind + ' ' + count);
      button.querySelector('.reaction-count').textContent = count || '';
    });
  }
  update();
  bar.append(...buttons);
  return bar;
}

async function react(item, kind, update, button) {
  if (item.pending) return;
  const before = { reactions: { ...item.reactions }, reaction: item.reaction };
  const next = item.reaction === kind ? '' : kind;
  if (item.reaction) item.reactions[item.reaction] = Math.max(0, (item.reactions[item.reaction] || 1) - 1);
  if (next) item.reactions[next] = (item.reactions[next] || 0) + 1;
  item.reaction = next || null;
  item.pending = true;
  update();
  haptic('light');
  if (next && canAnimate()) {
    window.Motion.animate(button.querySelector('.reaction-emoji'), { scale: [1, 1.5, 1], rotate: [0, -12, 0] }, { duration: 0.42, ease: [0.32, 0.72, 0, 1] });
  }
  try {
    const result = await requestData('news/' + item.id + '/react', { kind: next });
    item.reactions = result.reactions;
    item.reaction = result.reaction;
  } catch (error) {
    Object.assign(item, before);
    notice.textContent = error.message;
  } finally {
    item.pending = false;
    update();
  }
}

async function loadNews({ more = false, refresh = false } = {}) {
  const feed = document.querySelector('#feed');
  const moreButton = document.querySelector('#feed-more');
  if (more && (feedLoading || !feedCursor)) return;
  let controller = feedRequest;
  if (!more) {
    feedRequest?.abort();
    controller = feedRequest = new AbortController();
    feedCursor = null;
    moreButton.hidden = true;
    if (!refresh) feed.textContent = 'Завантажуємо новини…';
  }
  feedLoading = true;
  moreButton.disabled = true;
  try {
    const response = await studentRequest('news' + (more ? '?before=' + feedCursor : ''), { signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    if (Array.isArray(data.choices)) reactionChoices = data.choices;
    const stale = more ? [] : photos.splice(0);
    const articles = data.items.map(item => newsArticle(item, controller.signal));
    if (more) feed.append(...articles);
    else {
      feed.replaceChildren(...articles);
      if (!articles.length) feed.textContent = 'Оголошень поки немає.';
      stale.forEach(url => URL.revokeObjectURL(url));
    }
    feedCursor = data.has_more && data.items.length ? data.items.at(-1).id : null;
    moreButton.hidden = !feedCursor;
  } catch (error) {
    if (controller.signal.aborted) return;
    if (more || refresh) notice.textContent = more ? 'Не вдалося завантажити раніші новини.' : 'Не вдалося оновити стрічку.';
    else retryState(feed, error.message?.startsWith('Для доступу') ? error.message : 'Не вдалося завантажити новини.', () => loadNews());
  } finally {
    if (feedRequest === controller) {
      feedLoading = false;
      moreButton.disabled = false;
    }
  }
}

document.querySelector('#feed-more').onclick = () => loadNews({ more: true });
// Older news load by themselves when the button comes close to the viewport.
new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting) && document.body.dataset.page === 'news') void loadNews({ more: true });
}, { rootMargin: '0px 0px 480px 0px' }).observe(document.querySelector('#feed-more'));

// Pull to refresh at the top of the feed (touch only; Telegram's own swipe-down is paused on this page).
const ptr = document.querySelector('.ptr');
const PULL = 64;
let pull = null, refreshing = false;
function placePtr(distance) {
  ptr.style.setProperty('--pull', distance + 'px');
  ptr.style.setProperty('--turn', distance * 4 + 'deg');
  ptr.style.opacity = String(Math.min(1, distance / 40));
}
function onPullMove(event) {
  if (!pull) return;
  const touch = event.touches[0];
  const dy = touch.clientY - pull.y, dx = touch.clientX - pull.x;
  if (!pull.active) {
    if (Math.abs(dx) > 8 && Math.abs(dx) > dy) { endPull(); return; }
    if (dy < 6) return;
    pull.active = true;
  }
  if (event.cancelable) event.preventDefault();
  pull.distance = Math.max(0, Math.min(110, dy * 0.5));
  placePtr(pull.distance);
  const armed = pull.distance >= PULL;
  if (armed !== ptr.classList.contains('is-armed')) {
    ptr.classList.toggle('is-armed', armed);
    if (armed) haptic('selection');
  }
}
async function endPull() {
  document.removeEventListener('touchmove', onPullMove);
  const done = pull;
  pull = null;
  if (!done?.active) return;
  ptr.classList.remove('is-armed');
  if (done.distance < PULL) { placePtr(0); return; }
  refreshing = true;
  ptr.classList.add('is-loading');
  placePtr(PULL);
  haptic('light');
  await loadNews({ refresh: true });
  ptr.classList.remove('is-loading');
  placePtr(0);
  refreshing = false;
}
document.addEventListener('touchstart', event => {
  if (refreshing || document.body.dataset.page !== 'news' || window.scrollY > 0 || event.touches.length !== 1) return;
  pull = { x: event.touches[0].clientX, y: event.touches[0].clientY, distance: 0, active: false };
  document.addEventListener('touchmove', onPullMove, { passive: false });
}, { passive: true });
document.addEventListener('touchend', () => { if (pull) void endPull(); }, { passive: true });
document.addEventListener('touchcancel', () => { if (pull) { pull.distance = 0; void endPull(); } }, { passive: true });

/* ---------- Events calendar ---------- */
let eventsRequest = 0;
function shortDate(ts) {
  return new Date(ts * 1000).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' });
}
function eventsHintFrom(items) {
  const next = items.find(item => item.starts * 1000 > Date.now());
  return next ? shortDate(next.starts) + ' · ' + next.title : 'Події ліцею';
}
let eventsHint = null;
function updateEventsHint(items) {
  eventsHint = eventsHintFrom(items);
  const hint = document.querySelector('.tile[data-action="events"] .tile-hint');
  if (hint) hint.textContent = eventsHint;
}

function remindLabel(item) {
  if (item.reminder) return item.starts - item.reminder >= 86400 ? 'Нагадаю за день' : 'Нагадаю за годину';
  return item.can_remind ? 'Нагадати' : 'Вже скоро';
}

function eventCard(item) {
  const card = document.createElement('article');
  card.className = 'post event';
  const date = new Date(item.starts * 1000);
  const badge = document.createElement('div');
  badge.className = 'event-date';
  badge.setAttribute('aria-hidden', 'true');
  const day = document.createElement('strong');
  day.textContent = date.getDate();
  const weekday = document.createElement('small');
  weekday.textContent = date.toLocaleDateString('uk-UA', { weekday: 'short' });
  badge.append(day, weekday);
  const body = document.createElement('div');
  body.className = 'event-body';
  const title = document.createElement('h3');
  title.textContent = item.title;
  const meta = document.createElement('p');
  meta.className = 'event-meta';
  const started = item.starts * 1000 <= Date.now();
  meta.textContent = (started ? 'Вже почалося · ' : date.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ') +
    date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) + (item.place ? ' · ' + item.place : '');
  body.append(title, meta);
  if (item.note) {
    const note = document.createElement('p');
    note.className = 'event-note';
    note.textContent = item.note;
    body.append(note);
  }
  const remind = document.createElement('button');
  remind.type = 'button';
  remind.className = 'event-remind';
  remind.innerHTML = '<i aria-hidden="true">' + icon('bell') + '</i><span></span>';
  const sync = () => {
    remind.setAttribute('aria-pressed', String(!!item.reminder));
    remind.disabled = !item.reminder && !item.can_remind;
    remind.querySelector('span').textContent = remindLabel(item);
  };
  remind.onclick = async () => {
    remind.disabled = true;
    try {
      const result = await requestData('events/' + item.id + '/remind', { on: item.reminder ? '0' : '1' });
      item.reminder = result.reminder;
      haptic(item.reminder ? 'success' : 'light');
    } catch (error) {
      notice.textContent = error.message;
      haptic('error');
    } finally {
      sync();
    }
  };
  sync();
  if (!started) body.append(remind);
  card.append(badge, body);
  return card;
}

async function loadEvents() {
  const list = document.querySelector('#events-list');
  const request = ++eventsRequest;
  list.textContent = 'Завантажуємо події…';
  try {
    const { items } = await requestData('events');
    if (request !== eventsRequest) return;
    updateEventsHint(items);
    if (!items.length) {
      list.innerHTML = '<p class="events-empty">Найближчих подій поки немає. Редакція додасть їх сюди.</p>';
      return;
    }
    const nodes = [];
    let month = '';
    for (const item of items) {
      const label = new Date(item.starts * 1000).toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' }).replace(/\s*р\.?$/, '');
      if (label !== month) {
        month = label;
        const heading = document.createElement('h2');
        heading.className = 'events-month';
        heading.textContent = label[0].toUpperCase() + label.slice(1);
        nodes.push(heading);
      }
      nodes.push(eventCard(item));
    }
    list.replaceChildren(...nodes);
  } catch (error) {
    if (request === eventsRequest) retryState(list, error.message, loadEvents);
  }
}

/* ---------- Profile & Subscription ---------- */
let subscribedState = null;

/* Telegram account: name, @username and photo. The Mini App's own launch data is used
   first; the server (Bot API getChat) fills in what it lacks, e.g. keyboard-button launches. */
let avatarRequested = false;

function showAccount({ name, username, photoUrl } = {}) {
  if (name) {
    document.querySelector('#profile-name').textContent = name;
    const initial = [...name][0].toUpperCase();
    document.querySelector('#avatar-initial').textContent = initial;
    document.querySelector('.profile-initial').textContent = initial;
  }
  if (username) {
    const handle = document.querySelector('#profile-handle');
    handle.textContent = '@' + username;
    handle.href = 'https://t.me/' + encodeURIComponent(username);
    handle.onclick = event => {
      if (!telegram?.openTelegramLink) return;
      event.preventDefault();
      telegram.openTelegramLink(handle.href);
    };
    handle.hidden = false;
  }
  if (photoUrl) {
    for (const img of document.querySelectorAll('.profile-photo img, .avatar img')) {
      img.onload = () => { img.hidden = false; img.parentElement.classList.add('has-photo'); };
      img.onerror = () => { img.hidden = true; img.parentElement.classList.remove('has-photo'); };
      img.src = photoUrl;
    }
  }
}

async function loadAvatar() {
  if (avatarRequested) return;
  avatarRequested = true;
  try {
    const response = await studentRequest('avatar');
    if (!response.ok) throw new Error();
    showAccount({ photoUrl: URL.createObjectURL(await response.blob()) });
  } catch {
    avatarRequested = false;
  }
}

/* Achievements: earned badges get a live 3D object, locked ones a grey still image. */
function displayBadges(list) {
  if (!Array.isArray(list)) return;
  const box = document.querySelector('#badges');
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem('lyceum-badges') || 'null'); } catch {}
  const done = list.filter(b => b.done).map(b => b.id);
  const fresh = Array.isArray(seen) ? done.filter(id => !seen.includes(id)) : [];
  document.querySelector('#badges-count').textContent = done.length + ' з ' + list.length;
  box.replaceChildren(...list.map(badge => {
    const item = document.createElement('div');
    item.className = 'badge' + (badge.done ? ' is-done' : '') + (fresh.includes(badge.id) ? ' is-new' : '');
    item.setAttribute('role', 'listitem');
    item.setAttribute('aria-label', badge.title + '. ' + badge.text + '. ' +
      (badge.done ? 'Отримано' : 'Прогрес ' + badge.progress + ' з ' + badge.goal));
    const visual = document.createElement('span');
    visual.className = 'badge-obj obj';
    visual.setAttribute('aria-hidden', 'true');
    if (badge.done) visual.dataset.object = badge.object;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.src = '/app/assets/objects/' + badge.object + '.webp';
    visual.append(img);
    const title = document.createElement('strong');
    title.textContent = badge.title;
    const text = document.createElement('small');
    text.textContent = badge.text;
    item.append(visual, title, text);
    if (badge.done) {
      const state = document.createElement('span');
      state.className = 'badge-state';
      state.textContent = fresh.includes(badge.id) ? 'Нове!' : 'Отримано';
      item.append(state);
    } else {
      const bar = document.createElement('span');
      bar.className = 'badge-bar';
      bar.innerHTML = '<i></i>';
      bar.firstChild.style.width = Math.round(100 * badge.progress / badge.goal) + '%';
      const count = document.createElement('span');
      count.className = 'badge-progress';
      count.textContent = badge.progress + ' / ' + badge.goal;
      item.append(bar, count);
    }
    return item;
  }));
  // Remember earned badges only once the student has actually seen them.
  if (document.body.dataset.page !== 'profile') return;
  try { localStorage.setItem('lyceum-badges', JSON.stringify(done)); } catch {}
  if (fresh.length) {
    haptic('success');
    setTimeout(() => box.querySelectorAll('.is-new .badge-obj').forEach(el => sceneController?.nudge?.(el)), 400);
  }
}

function displayProfile(profile) {
  displayBadges(profile.achievements);
  const account = profile.account;
  if (account) {
    showAccount({ name: account.name, username: account.username });
    if (account.photo && !document.querySelector('.profile-photo.has-photo')) void loadAvatar();
  }
  subscribedState = !!profile.subscribed;
  document.querySelector('#poll-count').textContent = profile.polls;
  document.querySelector('#subscription').textContent = subscribedState ? 'Активна' : 'Вимкнена';
  const id = document.querySelector('#telegram-id');
  id.textContent = 'Telegram ID ' + profile.id;
  id.hidden = false;
  document.querySelector('#stats-note').textContent = '';
  const sw = document.querySelector('[data-subscription]');
  if (sw) {
    sw.disabled = false;
    sw.setAttribute('aria-checked', String(subscribedState));
  }
  const homeSub = document.querySelector('.tile[data-action="subscribe"] .tile-hint');
  if (homeSub) homeSub.textContent = subscribedState ? 'Оголошення увімкнено' : 'Отримувати оголошення';
}

async function toggleSubscription(trigger) {
  const action = subscribedState ? 'unsubscribe' : 'subscribe';
  const controls = [...document.querySelectorAll('[data-subscription], [data-action="subscribe"]')];
  controls.forEach(c => { c.disabled = true; });
  try {
    const profile = await requestData('profile', { action });
    displayProfile(profile);
    notice.textContent = profile.subscribed ? 'Підписку увімкнено.' : 'Підписку вимкнено.';
    haptic('success');
  } catch (error) {
    notice.textContent = error.message;
    haptic('error');
  } finally {
    controls.forEach(c => { c.disabled = false; });
    if (trigger && trigger.matches('[data-subscription]')) {
      trigger.setAttribute('aria-checked', String(!!subscribedState));
    }
  }
}

const subSwitch = document.querySelector('[data-subscription]');
if (subSwitch) subSwitch.onclick = () => toggleSubscription(subSwitch);

/* ---------- Navigation & Rendering ---------- */
let openedFrom = null;
let lastTabIndex = -1;

function goBack() {
  const modal = document.querySelector('dialog[open]');
  if (modal) { modal.close(); return; }
  if (history.state?.schoolParent) { history.back(); return; }
  const parent = parentPages[document.body.dataset.page];
  if (parent) location.hash = parent;
}

backButton?.onClick(goBack);
document.querySelector('#nav-back').onclick = () => { haptic('selection'); goBack(); };

function updateNavIndicator(tabKey, animate) {
  const indicator = document.querySelector('.nav-indicator');
  const index = tabOrder.indexOf(tabKey);
  indicator?.classList.toggle('is-off', index < 0);
  if (!indicator || index < 0) return;
  const x = index * 100 + '%';
  if (animate && lastTabIndex >= 0 && lastTabIndex !== index && canAnimate()) {
    // The lens slides on a spring and stretches like a drop while it travels.
    window.Motion.animate(indicator, { x }, springNav);
    window.Motion.animate(indicator, { scaleX: [1, 1 + 0.12 * Math.min(3, Math.abs(index - lastTabIndex)), 1], scaleY: [1, 0.9, 1] },
      { duration: 0.42, ease: [0.32, 0.72, 0, 1] });
  } else {
    indicator.style.transform = `translateX(${x})`;
  }
  lastTabIndex = index;
}

function render(focus) {
  const route = location.hash.slice(1);
  const key = Object.hasOwn(pages, route) ? route : document.body.dataset.initialPage;
  const [title, intro, section, items, headObj] = pages[key];
  document.body.dataset.page = key;

  if (openedFrom) {
    history.replaceState({ ...history.state, schoolParent: openedFrom }, '');
    openedFrom = null;
  }

  const parent = history.state?.schoolParent || parentPages[key] || key;
  const isSubpage = Object.hasOwn(parentPages, key);
  if (isSubpage) backButton?.show();
  else backButton?.hide();
  document.querySelector('#nav-back').hidden = !isSubpage || !!backButton;

  document.title = title + ' — Ліцей №86';

  feedRequest?.abort();
  photos.forEach(url => URL.revokeObjectURL(url));
  photos = [];

  document.querySelector('#feed').hidden = key !== 'news';
  document.querySelector('#feed-more').hidden = true;
  document.querySelector('#events-view').hidden = key !== 'events';
  if (key === 'events') loadEvents();
  // Pull-to-refresh needs the downward swipe that Telegram otherwise uses to minimise the app.
  if (telegram?.isVersionAtLeast?.('7.7')) {
    try { key === 'news' ? telegram.disableVerticalSwipes() : telegram.enableVerticalSwipes(); } catch {}
  }
  document.querySelector('#case-view').hidden = key !== 'feedback';
  document.querySelector('#poll-view').hidden = key !== 'polls';
  document.querySelector('#val-view').hidden = key !== 'valentines';
  document.querySelector('#ideas-view').hidden = key !== 'ideas';
  if (key === 'valentines') valentinesInbox.refresh();
  document.querySelector('#lookup-view').hidden = key !== 'status';

  const enteringEditor = key === 'editor' && editorWorkspace.hidden;
  editorWorkspace.hidden = key !== 'editor';
  if (enteringEditor) openEditor();

  document.querySelector('#section-title').hidden = !section;
  document.querySelector('#section-title').textContent = section;

  if (key === 'news') loadNews();
  if (key === 'polls') loadPolls();
  if (key === 'ideas') loadIdeas();

  const heading = document.querySelector('#heading');
  heading.textContent = title;
  const subtitle = document.querySelector('.intro');
  subtitle.textContent = intro;
  subtitle.hidden = !intro;

  const headSlot = document.querySelector('.head-object');
  if (headObj) {
    headSlot.dataset.object = headObj;
    headSlot.querySelector('img').src = '/app/assets/objects/' + headObj + '.webp';
    headSlot.hidden = false;
  } else {
    delete headSlot.dataset.object;
    headSlot.hidden = true;
  }

  document.querySelector('.feature-card').hidden = key !== 'home';
  document.querySelector('#profile-stats').hidden = key !== 'profile';
  if (key === 'profile') {
    requestData('profile').then(displayProfile).catch(error => {
      retryState(document.querySelector('#stats-note'), error.message, () => render(false));
    });
  }

  notice.textContent = '';

  const visibleItems = ['home', 'community'].includes(key) ? [...items, ...staff] : items;
  const compactCount = visibleItems.filter(id => !actions[id][3]).length;
  let compactSeen = 0;
  const grid = document.querySelector('.grid');
  grid.innerHTML = visibleItems.map(id => {
    const [objKind, label, baseHint, wide] = actions[id];
    const hint = id === 'subscribe' && subscribedState !== null
      ? (subscribedState ? 'Оголошення увімкнено' : 'Отримувати оголошення')
      : id === 'events' && eventsHint ? eventsHint : baseHint;
    const isGame = key === 'entertainment' && id === 'mafia';
    if (!wide) compactSeen++;
    const isWide = wide || (compactCount % 2 === 1 && !wide && compactSeen === compactCount);
    const cls = 'tile' + (isWide ? ' tile--wide' : '') + (isGame ? ' tile--game' : '');
    return '<button class="' + cls + '" data-action="' + id + '">' +
      '<span class="tile-visual obj" data-object="' + objKind + '" aria-hidden="true">' +
      '<img alt="" src="/app/assets/objects/' + objKind + '.webp" decoding="async"></span>' +
      '<span class="tile-copy"><span class="tile-label">' + label + '</span>' +
      (hint ? '<span class="tile-hint">' + escapeHtml(hint) + '</span>' : '') +
      '</span></button>';
  }).join('');

  const tabChanged = tabOrder.indexOf(parent) !== lastTabIndex;
  const newIndex = tabOrder.indexOf(parent);
  const slide = focus && lastTabIndex >= 0 && newIndex >= 0 && tabChanged ? Math.sign(newIndex - lastTabIndex) : 0;
  document.querySelectorAll('.bottom-nav a').forEach(link => {
    const active = link.hash === '#' + parent;
    const object = link.querySelector('.nav-obj');
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    object?.toggleAttribute('data-idle', active);
    if (active && focus && tabChanged) sceneController?.nudge?.(object);
  });
  updateNavIndicator(parent, focus);
  const avatar = document.querySelector('.avatar');
  if (key === 'profile') avatar.setAttribute('aria-current', 'page');
  else avatar.removeAttribute('aria-current');

  if (focus) {
    window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
    if (canAnimate()) {
      window.Motion.animate(document.querySelector('main'),
        slide ? { opacity: [0.4, 1], x: [slide * 28, 0] } : { opacity: [0.4, 1], y: [8, 0] }, springPage);
    }
  }
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

/* ---------- Swipe between bottom tabs ---------- */
let swipe = null;
document.addEventListener('touchstart', event => {
  swipe = null;
  if (!tabOrder.includes(document.body.dataset.page) || event.touches.length !== 1) return;
  const touch = event.touches[0];
  // Leave the screen edges to the system back gesture; leave 3D objects and form controls alone.
  if (touch.clientX < 24 || touch.clientX > innerWidth - 24) return;
  if (event.target.closest('input, textarea, select, dialog, .obj[data-interactive], .segmented, .swatches')) return;
  swipe = { x: touch.clientX, y: touch.clientY, time: event.timeStamp };
}, { passive: true });
document.addEventListener('touchend', event => {
  const start = swipe;
  swipe = null;
  if (!start) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
  if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.6 || event.timeStamp - start.time > 700) return;
  const next = tabOrder[tabOrder.indexOf(document.body.dataset.page) + (dx < 0 ? 1 : -1)];
  if (!next) return;
  haptic('selection');
  location.hash = next;
}, { passive: true });
document.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

/* ---------- Init ---------- */
let valentinesInbox;
addEventListener('DOMContentLoaded', () => {
  valentinesInbox = window.initializeValentines(requestData, params.get('to'));

  const tgUser = telegram?.initDataUnsafe?.user;
  if (tgUser) {
    showAccount({
      name: [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim(),
      username: tgUser.username,
      photoUrl: /^https:\/\//.test(tgUser.photo_url || '') ? tgUser.photo_url : ''
    });
  }

  syncChrome();
  telegram?.onEvent?.('themeChanged', syncChrome);
  telegram?.onEvent?.('fullscreenChanged', syncFullscreen);
  lightMedia.addEventListener('change', syncChrome);
  reducedMotion.addEventListener('change', () => sceneController?.setReduced(reducedMotion.matches));

  telegram?.ready();
  telegram?.expand();
  syncFullscreen();

  render(false);
  if (!document.documentElement.hasAttribute('data-lite')) void ensure3D();

  if (launch || telegram?.initData) {
    requestData('events').then(({ items }) => updateEventsHint(items)).catch(() => {});
    requestData('profile').then(profile => {
      displayProfile(profile);
      if (profile.editor && !staff.length) {
        staff = ['editor'];
        if (['home', 'community'].includes(document.body.dataset.page)) render(false);
      }
    }).catch(() => {});
  }

  document.addEventListener('click', event => {
    if (event.target.closest('button:enabled, nav a, .swatches label, .segmented label, .choice')) {
      haptic('selection');
    }
  });

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (Object.hasOwn(parentPages, action)) {
      openedFrom = document.body.dataset.page;
      location.hash = action;
      return;
    }
    if (action === 'mafia') {
      if (!telegram?.initData && telegram?.platform && telegram.platform !== 'unknown') {
        telegram.sendData('mafia');
        return;
      }
      location.assign('/mafia/');
      return;
    }
    if (action === 'subscribe') {
      await toggleSubscription(button);
    }
  });
});

addEventListener('hashchange', () => render(true));
