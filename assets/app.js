/* Логика сайта. Порядок скриптов: data.js → render.js → app.js.
   Стартовые вызовы держим в самом конце файла, после объявлений let/const:
   обращение раньше объявления (TDZ) обрывает всю инициализацию. */
const API = 'https://glubzhe-buddy.bercutishka.workers.dev';
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const BASE = new URL(document.baseURI).pathname;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── Адреса и заголовки ──────────────────────────────────────────────────── */
const findPost = (slug) => posts.find((p) => postSlug(p) === slug);
const findSpot = (slug) => spots.find((s) => slugify(s.t) === slug);
// 3D-погружение живёт на отдельной странице, сцена выбирается хешем
const diveUrl = (scene) => BASE + 'dive/' + (scene ? '#' + scene : '');

function setMeta(title, desc, path) {
  const url = location.origin + BASE + path;
  document.title = title;
  const set = (sel, attr, v) => { const e = $(sel); if (e) e.setAttribute(attr, v); };
  set('link[rel="canonical"]', 'href', url);
  set('meta[property="og:url"]', 'content', url);
  set('meta[name="description"]', 'content', desc);
  set('meta[property="og:title"]', 'content', title);
  set('meta[property="og:description"]', 'content', desc);
}

/* ── Роутер ──────────────────────────────────────────────────────────────── */
let ready = false;          // при первой загрузке не уводим фокус и не трогаем прокрутку
let histKey = 0;            // ключ записи истории
const scrollPos = {};       // куда вернуть прокрутку по «Назад»
const ENTER = {
  home() { renderHome(); },
  blog() { renderBlog(); },
  logbook() { renderLogbook(); },
  buddy() { renderBuddies(); renderPairs(); },
  tools() { calcAll(); },
};

function show(id, view, opts) {
  opts = opts || {};
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + id));
  document.body.dataset.page = id;
  const section = { article: 'blog', 'spot-detail': 'spots' }[id] || id;
  $$('#navlinks [data-go]').forEach((a) => {
    if (a.dataset.go === section) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  closeNav();
  setMeta(view.title, view.desc, view.path);
  if (!opts.noHistory) {
    histKey = Date.now();
    history.pushState({ k: histKey }, '', BASE + view.path);
  }
  if (ENTER[id]) ENTER[id]();
  if (ready) {
    const h = $('#page-' + id + ' h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    scrollTo({ top: opts.y || 0, behavior: 'instant' });
  }
  updateProgress();
}
function go(id, opts) {
  if (!PAGES[id]) id = 'home';
  show(id, PAGES[id], opts);
}
function openPost(p, opts) {
  $('#art-title').textContent = p.title;
  $('#art-meta').innerHTML = articleMeta(p);
  $('#art-cover').innerHTML = articleCover(p);
  const { html, toc } = withToc(p.body);
  $('#art-toc').innerHTML = toc;
  $('#art-body').innerHTML = html;
  $('#art-related').innerHTML = relatedHtml(p, posts);
  show('article', { title: p.title + ' — Глубже', desc: p.excerpt, path: postUrl(p) }, opts);
}
function openSpot(s, opts) {
  $('#sd-title').textContent = s.t;
  $('#sd-sub').textContent = s.sub;
  $('#sd-cover').innerHTML = '<img src="' + cover(s.cover) + '" alt="" width="1200" height="675" decoding="async"><figcaption>Кадр из 3D-погружения на этом сайте</figcaption>';
  $('#sd-facts').innerHTML = spotFacts(s);
  $('#sd-body').innerHTML = s.body;
  const dive = $('#sd-dive');
  dive.hidden = !s.dive;
  if (s.dive) dive.href = diveUrl(s.dive);
  show('spot-detail', { title: s.t + ' — Глубже', desc: s.sub, path: spotUrl(s) }, opts);
}
function route(opts) {
  opts = Object.assign({ noHistory: true }, opts);
  const rel = decodeURIComponent(location.pathname.replace(BASE, '')).split('/').filter(Boolean);
  if (rel[0] === 'blog' && rel[1]) { const p = findPost(rel[1]); return p ? openPost(p, opts) : go('blog', opts); }
  if (rel[0] === 'spots' && rel[1]) { const s = findSpot(rel[1]); return s ? openSpot(s, opts) : go('spots', opts); }
  go(rel[0] || 'home', opts);
}
addEventListener('popstate', (e) => {
  histKey = (e.state && e.state.k) || 0;
  route({ y: scrollPos[histKey] });
});

/* Один обработчик на все внутренние ссылки: обычный клик открывает экран без
   перезагрузки, Ctrl/Cmd/средняя кнопка работают как у любой ссылки. */
document.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const d = a.dataset;
  if (d.anchor) {
    e.preventDefault();
    const t = document.getElementById(d.anchor);
    if (t) t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
  } else if (d.go) { e.preventDefault(); go(d.go); }
  else if (d.post && findPost(d.post)) { e.preventDefault(); openPost(findPost(d.post)); }
  else if (d.spot && findSpot(d.spot)) { e.preventDefault(); openSpot(findSpot(d.spot)); }
});

/* ── Меню ────────────────────────────────────────────────────────────────── */
function setNav(open) {
  document.body.classList.toggle('nav-open', open);
  const b = $('#burger');
  b.setAttribute('aria-expanded', String(open));
  b.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
}
const closeNav = () => setNav(false);

/* ── Уведомление внизу экрана ────────────────────────────────────────────── */
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}
async function share() {
  const data = { title: document.title, url: location.href };
  if (navigator.share) { try { await navigator.share(data); } catch (e) { /* закрыли окно */ } return; }
  try { await navigator.clipboard.writeText(data.url); toast('Ссылка скопирована'); }
  catch (e) { toast('Скопируй адрес из строки браузера'); }
}

/* ── Прокрутка: шкала глубины на главной, прогресс в статье ──────────────── */
const MAX_DEPTH = 40;
function updateProgress() {
  const h = document.documentElement;
  const room = h.scrollHeight - h.clientHeight;
  const k = room > 10 ? Math.min(Math.max(h.scrollTop / room, 0), 1) : 0;
  h.style.setProperty('--k', k.toFixed(4));
  $('#depth-read').textContent = Math.round(k * MAX_DEPTH) + ' м';
}
let ticking = false;
addEventListener('scroll', () => {
  scrollPos[histKey] = scrollY;
  if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; updateProgress(); }); }
}, { passive: true });
addEventListener('resize', updateProgress);

/* ── API: таймаут, проверка статуса, память на время визита ──────────────── */
const cache = {};
function api(action, limit) {
  const key = action + (limit || '');
  if (!cache[key]) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    cache[key] = fetch(API + '?action=' + action + (limit ? '&limit=' + limit : ''), { signal: ctl.signal })
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(() => clearTimeout(timer));
    cache[key].catch(() => { delete cache[key]; });
  }
  return cache[key];
}
const failed = (what, fn) => '<div class="note">' + what + ' <button type="button" class="link" data-retry="' + fn + '">Попробовать ещё раз</button></div>';
const RETRY = { renderLogbook: () => renderLogbook(), renderBuddies: () => renderBuddies(), renderPairs: () => renderPairs(), renderHome: () => renderHome() };

/* ── Главная ─────────────────────────────────────────────────────────────── */
function renderHome() {
  $('#home-posts').innerHTML = postCard(posts[0], true) + posts.slice(1, 5).map((p) => postCard(p)).join('');
  loadStats();
  const el = $('#home-log');
  if (!el.dataset.ok) el.innerHTML = '<div class="skel"></div>';
  api('logbook').then((d) => {
    el.innerHTML = depthChart(d.records.map((r) => r.fields), 7);
    $('#home-dives').hidden = !el.innerHTML;
    el.dataset.ok = 1;
  }).catch(() => { el.innerHTML = failed('Логбук не загрузился.', 'renderHome'); });
}
function loadStats() {
  api('stats').then((s) => {
    const n = parseInt(s.dive_count, 10), goal = parseInt(s.dive_goal, 10);
    if (!n) return;
    $$('[data-stat="dives"]').forEach((e) => { e.textContent = n; });
    $('#dives-label').textContent = plural(n, 'погружение', 'погружения', 'погружений').replace(/^\d+ /, '') + ' в логбуке';
    if (goal) {
      $$('[data-stat="goal"]').forEach((e) => { e.textContent = goal; });
      $$('.goal-bar i').forEach((e) => { e.style.width = Math.min(100, (n / goal) * 100) + '%'; });
    }
  }).catch(() => { /* остаются значения из разметки */ });
}

/* ── Логбук ──────────────────────────────────────────────────────────────── */
const metres = (s) => parseFloat(String(s || '').replace(',', '.')) || 0;
// Погружения висят от поверхности вниз: длина столбца равна глубине
function depthChart(list, limit) {
  list = list.filter((f) => metres(f.Depth)).slice(0, limit); // без глубины рисовать нечего
  if (list.length < 3) return ''; // один-два столбца ничего не сравнивают
  const max = Math.max(30, ...list.map((f) => metres(f.Depth)));
  const rows = list.slice().sort((a, b) => (a.DiveNumber || 0) - (b.DiveNumber || 0));
  return '<ol class="chart">' + rows.map((f) => {
    const m = metres(f.Depth);
    return '<li style="--h:' + (m / max).toFixed(3) + '"><span class="bar"><b>' + m + ' м' + '</b></span>'
      + '<span class="chart-t">' + esc(f.Place) + '</span><span class="chart-d">' + [f.DiveNumber && '№ ' + esc(f.DiveNumber), ruDate(f.Date)].filter(Boolean).join(' · ') + '</span></li>';
  }).join('') + '</ol>';
}
// Одинаковые записи без номера (погружения, которые не записывались) сворачиваем в одну «×6»
function groupDives(list) {
  const seen = new Map();
  list.forEach((f) => {
    const key = f.DiveNumber ? Symbol() : JSON.stringify([f.Place, f.Location, f.Date, f.Depth, f.Duration, f.Visibility, f.Notes]);
    if (seen.has(key)) seen.get(key).count++; else seen.set(key, { f, count: 1 });
  });
  return [...seen.values()];
}
function logRow({ f, count }) { // пустые поля не показываем: у старых погружений записано не всё
  const facts = [['Глубина', f.Depth], ['Время', f.Duration], ['Видимость', f.Visibility]].filter((x) => x[1]);
  return '<li class="log"><span class="log-n">' + (f.DiveNumber ? esc(f.DiveNumber) : count > 1 ? '×' + count : '') + '</span>'
    + '<div class="log-main"><h3>' + esc(f.Place) + '</h3><p class="log-w">' + [esc(f.Location), ruDate(f.Date)].filter(Boolean).join(', ') + '</p>'
    + (f.Notes ? '<p>' + esc(f.Notes) + '</p>' : '') + '</div>'
    + '<dl class="log-f">' + facts.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl></li>';
}
function renderLogbook() {
  loadStats();
  const el = $('#logbook-full');
  if (!el.dataset.ok) el.innerHTML = '<div class="skel"></div><div class="skel"></div>';
  api('logbook').then((d) => {
    const list = d.records.map((r) => r.fields);
    const chart = depthChart(list, 12);
    el.innerHTML = list.length
      ? (chart && '<div class="deep">' + chart + '</div>') + '<ul class="logs">' + groupDives(list).map(logRow).join('') + '</ul>'
      : '<div class="note">Записей пока нет.</div>';
    el.dataset.ok = 1;
  }).catch(() => { el.innerHTML = failed('Логбук не загрузился.', 'renderLogbook'); });
}

/* ── Журнал: рубрики и поиск ─────────────────────────────────────────────── */
let blogCat = 'Все';
let blogQuery = '';
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е');
const postText = (p) => norm(p.title + ' ' + p.excerpt + ' ' + (p.tags || '') + ' ' + p.cat + ' ' + p.body.replace(/<[^>]+>/g, ' '));
function filterPosts() {
  const words = norm(blogQuery).split(/\s+/).filter(Boolean);
  return posts.filter((p) => (blogCat === 'Все' || p.cat === blogCat) && (!words.length || words.every((w) => postText(p).includes(w))));
}
function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return n + ' ' + (a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many);
}
function renderBlog() {
  const cats = ['Все', ...new Set(posts.map((p) => p.cat))];
  $('#blog-cats').innerHTML = cats.map((c) => '<button type="button" class="chip" aria-pressed="' + (c === blogCat) + '" data-cat="' + c + '">' + c + '</button>').join('');
  const list = filterPosts();
  $('#blog-count').textContent = plural(list.length, 'статья', 'статьи', 'статей');
  $('#blog-list').innerHTML = list.length ? list.map((p) => postCard(p)).join('')
    : '<div class="note">По запросу «' + esc(blogQuery) + '» ничего нет. <button type="button" class="link" data-reset>Показать все статьи</button></div>';
}

/* ── Споты ───────────────────────────────────────────────────────────────── */
let spotRegion = 'Все';
function renderSpots() {
  const regions = ['Все', ...new Set(spots.map((s) => s.region))];
  $('#spot-cats').innerHTML = regions.map((c) => '<button type="button" class="chip" aria-pressed="' + (c === spotRegion) + '" data-region="' + c + '">' + c + '</button>').join('');
  $('#spot-list').innerHTML = spots.filter((s) => spotRegion === 'Все' || s.region === spotRegion).map(spotCard).join('');
}

/* ── Бади ────────────────────────────────────────────────────────────────── */
function tgHandle(raw) {
  const h = String(raw || '').trim().replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, '').replace(/^@/, '').replace(/\/+$/, '');
  return /^[A-Za-z0-9_]{5,32}$/.test(h) ? h : '';
}
function renderBuddies() {
  const el = $('#buddy-list');
  if (!el.dataset.ok) el.innerHTML = '<div class="skel"></div>';
  api('active').then((d) => {
    el.dataset.ok = 1;
    el.innerHTML = d.records.length ? '<ul class="buddies">' + d.records.map(({ fields: f }) => {
      const h = tgHandle(f.Telegram);
      return '<li><h3>' + esc(f.Name) + '</h3><p class="buddy-m">' + esc([f.Level, f.Location].filter(Boolean).join(' · ')) + '</p>'
        + (f.About ? '<p>' + esc(f.About) + '</p>' : '')
        + (h ? '<a class="btn btn-line" href="https://t.me/' + h + '" target="_blank" rel="noopener">Написать в Telegram</a>' : '') + '</li>';
    }).join('') + '</ul>'
      : '<div class="note"><b>Сейчас в списке никого нет.</b> Заполни анкету, и следующий, кто ищет напарника, увидит тебя первым.</div>';
  }).catch(() => { el.innerHTML = failed('Список не загрузился.', 'renderBuddies'); });
}
function renderPairs() {
  const box = $('#pairs'), el = $('#pairs-list');
  api('archive').then((d) => {
    box.hidden = !d.records.length;
    el.innerHTML = d.records.map(({ fields: f }) => '<li><b>' + esc([f.Name, f.BuddyName].filter(Boolean).join(' и ')) + '</b> <span>' + esc([f.Location, f.TripDate].filter(Boolean).join(', ')) + '</span>'
      + (f.TripStory ? '<p>' + esc(f.TripStory) + '</p>' : '') + '</li>').join('');
  }).catch(() => { box.hidden = true; });
}

/* ── Формы ───────────────────────────────────────────────────────────────── */
function fieldError(form, name, text) {
  const input = form.elements[name], box = $('#' + input.id + '-err');
  input.setAttribute('aria-invalid', text ? 'true' : 'false');
  box.textContent = text || '';
  return !text;
}
function errText(d) {
  if (!d) return '';
  if (Array.isArray(d.errors)) return d.errors.map((x) => x.message).join(', ');
  return typeof d.error === 'string' ? d.error : (d.error && d.error.message) || '';
}
function bindForm(id, rules, request, done) {
  const form = $(id), btn = $('button[type=submit]', form), msg = $('.form-msg', form), label = btn.textContent;
  const val = (n) => form.elements[n].value.trim();
  const checkOne = (n) => fieldError(form, n, rules[n](val(n)));
  Object.keys(rules).forEach((n) => form.elements[n].addEventListener('input', () => {
    if (form.elements[n].getAttribute('aria-invalid') === 'true') checkOne(n);
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    const bad = Object.keys(rules).filter((n) => !checkOne(n));
    if (bad.length) { form.elements[bad[0]].focus(); return; }
    if (form.elements.hp.value) return; // honeypot: скрытое поле заполнил бот
    btn.disabled = true; btn.textContent = 'Отправляю…'; msg.className = 'form-msg'; msg.textContent = '';
    try {
      const r = await request(val);
      const d = await r.json().catch(() => null);
      if (!r.ok) throw new Error(errText(d) || 'сервер ответил ' + r.status);
      form.reset();
      msg.classList.add('ok'); msg.textContent = done;
    } catch (err) {
      msg.classList.add('bad');
      msg.innerHTML = 'Не отправилось: ' + esc(err instanceof TypeError ? 'нет связи с сервером' : err.message) + '. Введённое сохранено, попробуй ещё раз или напиши в <a href="https://t.me/divemaster_glubzhe" target="_blank" rel="noopener">Telegram</a>.';
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}
const postJson = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });

/* ── Расчёты ─────────────────────────────────────────────────────────────── */
const RU = (n, d) => n.toFixed(d || 0).replace('.', ',');
function calcAll() {
  const v = (id) => parseFloat($('#' + id).value.replace(',', '.'));
  const out = (id, html) => { $('#' + id).innerHTML = html; };
  const row = (k, x, note) => '<div><dt>' + k + '</dt><dd>' + x + '</dd>' + (note ? '<p>' + note + '</p>' : '') + '</div>';
  const ok = (...n) => n.every((x) => Number.isFinite(x) && x > 0);
  const hint = '<p class="calc-hint">Заполни все поля числами больше нуля.</p>';

  const start = v('g-start'), end = v('g-end'), tank = v('g-tank'), sac = v('g-sac'), depth = v('g-depth');
  if (!ok(start, end, tank, sac, depth)) out('g-out', hint);
  else if (end >= start) out('g-out', '<p class="calc-hint">Остаток должен быть меньше стартового давления.</p>');
  else out('g-out', row('Хватит на глубине', Math.floor(gasMinutes(start, end, tank, sac, depth)) + ' мин', 'без учёта спуска и подъёма')
    + row('Расход на глубине', RU(sac * ata(depth)) + ' л/мин') + row('Разворот по третям', Math.ceil(thirdsTurn(start)) + ' бар')
    + (depth > 40 ? '<p class="calc-warn">Глубже 40 м любительский дайвинг не идёт.</p>' : ''));

  const used = v('s-used'), min = v('s-min'), avg = v('s-avg'), t2 = v('s-tank');
  if (!ok(used, min, avg, t2)) out('s-out', hint);
  else out('s-out', row('Твой расход у поверхности', RU(sacRate(used, t2, min, avg), 1) + ' л/мин')
    + '<button type="button" class="link" data-use-sac="' + sacRate(used, t2, min, avg).toFixed(1) + '">Подставить в расчёт времени</button>');

  const o2 = v('n-o2'), d2 = v('n-depth');
  if (!ok(o2, d2) || o2 < 21 || o2 > 40) out('n-out', '<p class="calc-hint">Кислород от 21 до 40 %, глубина больше нуля.</p>');
  else {
    const mod = nitroxMod(o2, 1.4), pp = (o2 / 100) * ata(d2);
    out('n-out', row('MOD при 1,4 бар', Math.floor(mod) + ' м') + row('Предел при 1,6 бар', Math.floor(nitroxMod(o2, 1.6)) + ' м', 'только аварийный запас')
      + row('Как на воздухе', RU(nitroxEad(o2, d2)) + ' м', 'эквивалентная глубина по азоту')
      + (pp > 1.4 ? '<p class="calc-warn">На ' + RU(d2) + ' м парциальное давление кислорода ' + RU(pp, 2) + ' бар. Для этой смеси слишком глубоко.</p>' : ''));
  }
}

/* ── Галерея ─────────────────────────────────────────────────────────────── */
let shot = 0;
function openShot(i) {
  const list = $$('#gallery a');
  shot = (i + list.length) % list.length;
  const a = list[shot], d = $('#viewer');
  $('#viewer-img').src = a.href;
  $('#viewer-img').alt = $('img', a).alt;
  $('#viewer-cap').textContent = $('img', a).alt + ' · ' + (shot + 1) + ' из ' + list.length;
  if (!d.open) d.showModal();
}

/* ── Помощник: без сервера, по ключевым словам и поиску в статьях ────────── */
const link = (attr, href, text) => '<a class="chip" ' + attr + ' href="' + href + '">' + esc(text) + '</a>';
const toPage = (id, text) => link('data-go="' + id + '"', PAGES[id].path, text);
const toPost = (p) => link('data-post="' + postSlug(p) + '"', postUrl(p), p.title);
const STOP = new Set('что как где когда чем это этот для про или если мне меня тебя надо нужно можно нужен нужна такое есть ли под при после перед какой какая какие расскажи сколько почему зачем делать лучше хочу'.split(' '));
const stem = (w) => (w.length > 5 ? w.slice(0, w.length - 2) : w.length > 4 ? w.slice(0, 4) : w);
function searchPosts(q) {
  const words = norm(q).replace(/[^a-zа-я0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem);
  if (!words.length) return [];
  return posts.map((p) => {
    const head = norm(p.title + ' ' + (p.tags || '')), rest = norm(p.excerpt + ' ' + p.body.replace(/<[^>]+>/g, ' '));
    return [p, words.reduce((n, w) => n + (head.includes(w) ? 5 : rest.includes(w) ? 1 : 0), 0)];
  }).filter((x) => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]);
}
function botReply(q) {
  const t = norm(q), has = (re) => re.test(t);
  if (has(/^(привет|здравств|добрый|хай|hello|hi)/) && t.length < 25) return ['Привет! Спроси про снаряжение, безопасность, споты или поиск бади.', ''];
  if (has(/спасибо|благодар|^пока|до свидан/)) return ['Пожалуйста. Хороших погружений!', ''];
  if (has(/боль|онемен|плохо стало|симптом/)) return ['Если симптомы появились после погружения, не жди: вызывай скорую, дай кислород и звони на линию помощи дайверам. Что делать по шагам, есть в статье.', posts.filter((p) => p.cover === 'dkb').map(toPost).join('')];
  if (has(/бади|buddy|напарник|вместе нырять/) && !has(/потер/)) return ['Список тех, кто ищет напарника, и анкета на одной странице. Анкеты публикуются после ручной проверки.', toPage('buddy', 'Найти бади')];
  if (has(/написать|связат|контакт|почта|телеграм|telegram/)) return ['Напиши через форму или в Telegram.', toPage('book', 'Форма') + '<a class="chip" href="https://t.me/divemaster_glubzhe" target="_blank" rel="noopener">Telegram</a>'];
  if (has(/3d|3д|погружение онлайн|виртуальн/)) return ['На сайте есть 3D-погружение: риф, «Тистлегорм» и Blue Hole.', '<a class="chip" href="' + diveUrl() + '">Погрузиться</a>'];
  if (has(/посчита|калькул|расчет|расход|mod\b/)) return ['Расход воздуха, время на глубине и предел для найтрокса считаются на странице расчётов.', toPage('tools', 'Расчёты') + searchPosts(q).slice(0, 2).map(toPost).join('')];
  const spot = spots.find((s) => ({ 'blue-hole': /blue hole|блю хол|голубая дыра|блюхол/, thistlegorm: /thistle|тистл|рэк|корабл/, reef: /ras moh|рас.?мух|рас.?мох/ }[s.dive] || /гили|gili|индонез|черепах/).test(t));
  if (spot) return [spot.t + '. ' + spot.sub + '\nГлубина: ' + spot.depth + '. Уровень: ' + spot.level + '.', link('data-spot="' + slugify(spot.t) + '"', spotUrl(spot), 'Подробнее') + (spot.dive ? '<a class="chip" href="' + diveUrl(spot.dive) + '">Посмотреть в 3D</a>' : '')];
  if (has(/сколько.*(погружен|нырял)|логбук|прогресс|divemaster|дайвмастер/)) return ['Сейчас в логбуке ' + plural(+$('[data-stat="dives"]').textContent, 'погружение', 'погружения', 'погружений') + '. Сертификаты: Open Water, Advanced, Rescue. Дальше Divemaster.', toPage('logbook', 'Логбук')];
  if (has(/кто ты|кто такой|о себе|павел|павл|автор/)) return ['Сайт ведёт Павел Смотров: Rescue Diver PADI на пути к Divemaster. А я просто помощник, который ищет по сайту.', toPage('about', 'О Павле')];
  if (has(/цена|стоит|стоимост|прайс|записаться на курс|обучени|проводишь курс/)) return ['Павел не проводит курсы и ничего не продаёт. Но в журнале есть, с чего начать.', posts.filter((p) => p.cover === 'pervoe').map(toPost).join('')];
  const found = searchPosts(q);
  if (found.length) return [found.length > 1 ? 'Вот что есть об этом в журнале:' : 'Об этом есть статья:', found.map(toPost).join('')];
  if (has(/спот|место|куда|египет|красное море|дахаб|шарм/)) return ['Места с описанием глубин и уровня собраны на странице спотов.', toPage('spots', 'Споты')];
  return ['Не нашёл ответа. Попробуй другими словами или спроси Павла напрямую.', toPage('blog', 'Все статьи') + toPage('book', 'Написать')];
}
function addMsg(role, text, links) {
  const d = document.createElement('div');
  d.className = 'msg ' + role;
  d.innerHTML = esc(text).replace(/\n/g, '<br>') + (links ? '<div class="msg-links">' + links + '</div>' : '');
  $('#chat-body').append(d);
  $('#chat-body').scrollTop = 1e6;
}
const ASK = ['Что такое азотный наркоз?', 'Какой костюм взять зимой?', 'Как найти бади?', 'Расскажи про Blue Hole'];
let chatStarted = false;
function setChat(open) {
  const p = $('#chat-panel');
  p.hidden = !open;
  $('#chat-fab').setAttribute('aria-expanded', String(open));
  if (open && !chatStarted) {
    chatStarted = true;
    addMsg('bot', 'Привет! Ищу ответы в статьях и на страницах сайта. О чём рассказать?');
    $('#chat-ask').innerHTML = ASK.map((s) => '<button type="button" class="chip" data-ask>' + s + '</button>').join('');
  }
  (open ? $('#chat-input') : $('#chat-fab')).focus();
}
function ask(text) {
  text = text.trim();
  if (!text) return;
  $('#chat-ask').innerHTML = '';
  addMsg('user', text);
  addMsg('bot', ...botReply(text));
}

/* ── События ─────────────────────────────────────────────────────────────── */
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.cat) { blogCat = d.cat; renderBlog(); $('#blog-cats [data-cat="' + d.cat + '"]').focus(); }
  else if (d.region) { spotRegion = d.region; renderSpots(); $('#spot-cats [data-region="' + d.region + '"]').focus(); }
  else if ('reset' in d) { blogCat = 'Все'; blogQuery = ''; $('#blog-q').value = ''; renderBlog(); $('#blog-q').focus(); }
  else if (d.retry) RETRY[d.retry]();
  else if ('share' in d) share();
  else if ('ask' in d) ask(b.textContent);
  else if (d.useSac) { $('#g-sac').value = d.useSac; calcAll(); toast('Расход подставлен'); }
});
$('#burger').addEventListener('click', () => setNav(!document.body.classList.contains('nav-open')));
$('#chat-fab').addEventListener('click', () => setChat($('#chat-panel').hidden));
$('#chat-close').addEventListener('click', () => setChat(false));
$('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); ask($('#chat-input').value); $('#chat-input').value = ''; });
$('#chat-body').addEventListener('click', (e) => { if (e.target.closest('a') && innerWidth < 760) $('#chat-panel').hidden = true; });
$('#blog-q').addEventListener('input', (e) => { blogQuery = e.target.value.trim(); renderBlog(); });
$$('#page-tools input').forEach((i) => i.addEventListener('input', calcAll));
$('#gallery').addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); openShot($$('#gallery a').indexOf(a));
});
$('#viewer').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && b.dataset.step) openShot(shot + +b.dataset.step);
  else if (e.target.id !== 'viewer-img') $('#viewer').close();
});
addEventListener('keydown', (e) => {
  if ($('#viewer').open) { if (e.key === 'ArrowRight') openShot(shot + 1); if (e.key === 'ArrowLeft') openShot(shot - 1); return; }
  if (e.key !== 'Escape') return;
  if (!$('#chat-panel').hidden) setChat(false);
  else if (document.body.classList.contains('nav-open')) { closeNav(); $('#burger').focus(); }
});

/* ── Старт: только здесь, после всех объявлений ──────────────────────────── */
const nameRule = (v) => (v.length < 2 ? 'Напиши имя, хотя бы две буквы' : '');
bindForm('#buddy-form', {
  name: nameRule,
  tg: (v) => (tgHandle(v) ? '' : 'Нужен ник вида @nick: латиница, цифры и _, от 5 символов'),
}, (v) => postJson(API, { Name: v('name'), Telegram: '@' + tgHandle(v('tg')), Level: v('level'), Location: v('loc'), About: v('about'), _hp: '' }),
'Анкета отправлена. Проверю её вручную и добавлю в список.');
bindForm('#contact-form', {
  name: nameRule,
  contact: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || tgHandle(v) ? '' : 'Укажи email или ник в Telegram, иначе не смогу ответить'),
  message: (v) => (v.length < 5 ? 'Напиши пару слов, о чём речь' : ''),
}, (v) => postJson('https://formspree.io/f/xykagdvo', { name: v('name'), contact: v('contact'), topic: v('topic'), level: v('level'), message: v('message'), _gotcha: '', _subject: 'Глубже: ' + v('topic') + ' от ' + v('name') }),
'Сообщение отправлено. Отвечу на указанный контакт.');
$$('a[data-dive]').forEach((a) => { a.href = diveUrl(a.dataset.dive); });
renderSpots();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
try { // адрес, который сохранил 404.html
  const saved = sessionStorage.getItem('spa-path');
  if (saved) { sessionStorage.removeItem('spa-path'); history.replaceState(null, '', saved); }
} catch (e) { /* хранилище недоступно */ }
histKey = (history.state && history.state.k) || Date.now();
history.replaceState({ k: histKey }, '', location.href);
route();
try { // вернуть место чтения после перезагрузки или возврата с /dive/
  const y = +sessionStorage.getItem('y' + histKey);
  if (y) requestAnimationFrame(() => scrollTo({ top: y, behavior: 'instant' }));
  addEventListener('pagehide', () => sessionStorage.setItem('y' + histKey, Math.round(scrollY)));
} catch (e) { /* хранилище недоступно */ }
ready = true;
document.documentElement.classList.add('js-ready');
