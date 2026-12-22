/* Чистые функции: разметка карточек и расчёты. Без DOM и сети, поэтому их
   используют и браузер (app.js), и пререндер, и тесты. Ссылки относительные:
   их разрешает <base>, который ставит скрипт в <head>. */
const TRANSLIT = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
function slugify(s) {
  return (s || '').toLowerCase().split('').map((c) => (TRANSLIT[c] !== undefined ? TRANSLIT[c] : c)).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}
function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
function ruDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? +m[3] + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1] : '';
}
// Время чтения считаем по тексту (около 160 слов в минуту), а не пишем от руки
function readTime(body) {
  const words = body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 160)) + ' мин';
}
// slug в данных задаём, только если заголовок переименовали, а адрес надо сохранить
const postSlug = (p) => p.slug || slugify(p.title);
const postUrl = (p) => 'blog/' + postSlug(p) + '/';
const spotUrl = (s) => 'spots/' + slugify(s.t) + '/';
const cover = (name, small) => 'img/covers/' + name + (small ? '-s' : '') + '.jpg';

function postCard(p, lead) {
  return '<a class="post' + (lead ? ' post-lead' : '') + '" href="' + postUrl(p) + '" data-post="' + postSlug(p) + '">'
    + '<img src="' + cover(p.cover, !lead) + '" alt="" width="' + (lead ? 1200 : 640) + '" height="' + (lead ? 675 : 360) + '" loading="lazy" decoding="async">'
    + '<span class="post-txt"><span class="post-meta"><b>' + esc(p.cat) + '</b> ' + ruDate(p.iso) + '</span>'
    + '<span class="post-t">' + esc(p.title) + '</span><span class="post-x">' + esc(p.excerpt) + '</span></span></a>';
}
function spotCard(s) {
  return '<a class="spot" href="' + spotUrl(s) + '" data-spot="' + slugify(s.t) + '">'
    + '<img src="' + cover(s.cover, true) + '" alt="" width="640" height="360" loading="lazy" decoding="async">'
    + '<span class="spot-txt"><span class="spot-t">' + esc(s.t) + '</span><span class="spot-x">' + esc(s.sub) + '</span>'
    + '<span class="spot-m"><span>' + esc(s.depth) + '</span><span>' + esc(s.level) + '</span></span></span></a>';
}
function relatedPosts(p, posts) {
  const same = posts.filter((x) => x !== p && x.cat === p.cat);
  return same.concat(posts.filter((x) => x !== p && x.cat !== p.cat)).slice(0, 3);
}
function relatedHtml(p, posts) {
  return '<h2>Читать дальше</h2><div class="posts posts-3">' + relatedPosts(p, posts).map((r) => postCard(r)).join('') + '</div>';
}
// Якоря для заголовков и содержание статьи
function withToc(body) {
  const items = [];
  const html = body.replace(/<h2>([\s\S]*?)<\/h2>/g, (m, t) => {
    const id = 's-' + slugify(t.replace(/<[^>]+>/g, ''));
    items.push([id, t]);
    return '<h2 id="' + id + '">' + t + '</h2>';
  });
  const toc = items.length > 2
    ? '<nav class="toc" aria-label="Содержание статьи"><b>В статье</b>' + items.map(([id, t]) => '<a href="#' + id + '" data-anchor="' + id + '">' + t + '</a>').join('') + '</nav>'
    : '';
  return { html, toc };
}
function articleMeta(p) {
  return '<span>' + esc(p.cat) + '</span><time datetime="' + p.iso + '">' + ruDate(p.iso) + '</time><span>' + readTime(p.body) + ' чтения</span>';
}
const PHOTO_COVERS = ['pervoe', 'kostyum', 'nitrox', 'proverka'];
function articleCover(p) {
  return '<img src="' + cover(p.cover) + '" alt="" width="1200" height="675" decoding="async">'
    + (PHOTO_COVERS.includes(p.cover) ? '' : '<figcaption>Кадр из 3D-погружения на этом сайте</figcaption>');
}
function spotFacts(s) {
  return [['Глубина', s.depth], ['Уровень', s.level], ['Вода', s.temp], ['Видимость', s.vis]]
    .map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>').join('');
}

/* ── Расчёты ─────────────────────────────────────────────────────────────── */
const ata = (depth) => depth / 10 + 1;
// Расход у поверхности, л/мин
const sacRate = (usedBar, tank, minutes, avgDepth) => (usedBar * tank) / minutes / ata(avgDepth);
// Минуты на глубине, пока давление не упадёт со start до end
const gasMinutes = (start, end, tank, sac, depth) => ((start - end) * tank) / (sac * ata(depth));
// Давление разворота по правилу третей
const thirdsTurn = (start) => start - start / 3;
// Максимальная рабочая глубина, м
const nitroxMod = (o2, ppo2) => (ppo2 / (o2 / 100) - 1) * 10;
// Эквивалентная воздушная глубина, м
const nitroxEad = (o2, depth) => Math.max(0, ((depth + 10) * (1 - o2 / 100)) / 0.79 - 10);
