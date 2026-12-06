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
  game: 'M6 7h12c4 0 6 14 1 12l-4-4H9l-4 4C0 21 2 7 6 7Zm1 3v4m-2-2h4m7-1h.1m2 2h.1'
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
  home: ['Простір ліцею', 'Новини, опитування та сервіси Одеського ліцею №86.', 'Сервіси ліцею', ['polls', 'feedback', 'status', 'subscribe'], null],
  community: ['Спільнота', 'Голосуйте в опитуваннях і пишіть редакції.', '', ['polls', 'ideas', 'feedback', 'status'], 'community'],
  entertainment: ['Розваги', 'Ігри з однокласниками та анонімна пошта.', '', ['mafia', 'valentines'], null],
  profile: ['Мій профіль', '', '', [], null],
  news: ['Останні новини', 'Оголошення редакції ліцею.', '', [], 'news'],
  polls: ['Опитування', 'Оберіть відповідь, щоб проголосувати.', '', [], 'polls'],
  feedback: ['Скарги та пропозиції', 'Напишіть редакції ліцею.', '', [], 'feedback'],
  status: ['Статус звернення', 'Введіть код, який отримали після надсилання.', '', [], 'status'],
  ideas: ['Ідеї учнів', 'Пропонуйте зміни та підтримуйте ідеї однокласників.', '', [], 'community'],
  valentines: ['Анонімні валентинки', 'Отримувач побачить лише текст вашої валентинки.', '', [], 'heart'],
  editor: ['Редакція', '', '', [], 'editor']
};

const parentPages = { news: 'home', editor: 'home', valentines: 'entertainment', feedback: 'community', polls: 'community', status: 'community', ideas: 'community' };
const tabOrder = ['home', 'community', 'entertainment', 'profile'];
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
  const bg = resolved === 'light' ? '#f4f5f9' : '#12141a';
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
        setLite(true, false);
      }
    });
  } catch {
    setLite(true, false);
  } finally {
    sceneLoading = false;
  }
}

function setLite(enabled, persist = true) {
  document.documentElement.toggleAttribute('data-lite', enabled);
  const sw = document.querySelector('#lite-switch');
  if (sw) sw.setAttribute('aria-checked', String(enabled));
  if (persist) {
    try { localStorage.setItem('lyceum-lite', enabled ? 'on' : 'off'); } catch {}
  }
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

const liteSwitch = document.querySelector('#lite-switch');
if (liteSwitch) {
  liteSwitch.setAttribute('aria-checked', String(document.documentElement.hasAttribute('data-lite')));
  liteSwitch.onclick = () => {
    haptic('light');
    setLite(!document.documentElement.hasAttribute('data-lite'), true);
  };
}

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

async function loadNews() {
  const feed = document.querySelector('#feed');
  const controller = feedRequest = new AbortController();
  const options = { signal: controller.signal };
  feed.textContent = 'Завантажуємо новини…';
  try {
    const response = await studentRequest('news', options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    feed.textContent = data.items.length ? '' : 'Оголошень поки немає.';
    for (const item of data.items) {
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
      feed.append(article);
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
        void loadPhoto(figure, item.id, controller.signal);
      }
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      retryState(feed, error.message?.startsWith('Для доступу') ? error.message : 'Не вдалося завантажити новини.', loadNews);
    }
  }
}

/* ---------- Profile & Subscription ---------- */
let subscribedState = null;

function displayProfile(profile) {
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
  if (!indicator || index < 0) return;
  const x = index * 100 + '%';
  if (animate && lastTabIndex >= 0 && lastTabIndex !== index && canAnimate()) {
    window.Motion.animate(indicator, { x }, springNav);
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
      : baseHint;
    const isGame = key === 'entertainment' && id === 'mafia';
    if (!wide) compactSeen++;
    const isWide = wide || (compactCount % 2 === 1 && !wide && compactSeen === compactCount);
    const cls = 'tile' + (isWide ? ' tile--wide' : '') + (isGame ? ' tile--game' : '');
    return '<button class="' + cls + '" data-action="' + id + '">' +
      '<span class="tile-visual obj" data-object="' + objKind + '" aria-hidden="true">' +
      '<img alt="" src="/app/assets/objects/' + objKind + '.webp" decoding="async"></span>' +
      '<span class="tile-copy"><span class="tile-label">' + label + '</span>' +
      (hint ? '<span class="tile-hint">' + hint + '</span>' : '') +
      '</span></button>';
  }).join('');

  document.querySelectorAll('.bottom-nav a').forEach(link => {
    if (link.hash === '#' + parent) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  updateNavIndicator(parent, focus);

  if (focus) {
    window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
    if (canAnimate()) {
      window.Motion.animate(document.querySelector('main'), { opacity: [0.4, 1], y: [8, 0] }, springPage);
    }
  }
}

/* ---------- Init ---------- */
let valentinesInbox;
addEventListener('DOMContentLoaded', () => {
  valentinesInbox = window.initializeValentines(requestData, params.get('to'));

  const tgUser = telegram?.initDataUnsafe?.user;
  if (tgUser) {
    const full = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
    if (full) {
      document.querySelector('#profile-name').textContent = full;
      document.querySelector('#avatar-initial').textContent = full[0].toUpperCase();
    }
    if (tgUser.username) {
      const handle = document.querySelector('#profile-handle');
      handle.textContent = '@' + tgUser.username;
      handle.hidden = false;
    }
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
