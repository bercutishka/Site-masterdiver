#!/usr/bin/env node
/**
 * Пререндер: готовые HTML-страницы статей, спотов и разделов плюс sitemap.xml.
 * Прямой заход отдаёт 200, а поисковики и превью соцсетей видят текст без JS.
 *
 * Данные: assets/data.js, разметка карточек: assets/render.js (те же функции,
 * что и в браузере, поэтому вид совпадает). Шаблон: index.html.
 * Заодно ставит в index.html метки ?v=<хеш> у assets/, чтобы после деплоя
 * браузер не смешал старые стили с новой разметкой.
 *
 *   node scripts/prerender.mjs   собрать и записать (npm run build)
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE = 'https://bercutishka.github.io/Site-masterdiver/';
const BASE_HREF = '/Site-masterdiver/';
const PLAIN = ['blog', 'logbook', 'spots', 'tools', 'gallery', 'about', 'buddy', 'book'];

/** Данные и функции из assets/: обычные скрипты без export, исполняем как браузер. */
export function loadSite() {
  const src = ['data', 'render'].map((f) => readFileSync('assets/' + f + '.js', 'utf8')).join('\n');
  return new Function(src + '\nreturn { PAGES, posts, spots, slugify, esc, ruDate, readTime, postSlug, postUrl, spotUrl, cover, postCard, spotCard, relatedHtml, withToc, articleMeta, articleCover, spotFacts, sacRate, gasMinutes, thirdsTurn, nitroxMod, nitroxEad };')();
}

// Замена, которая падает, если место в шаблоне пропало: иначе страница молча выйдет пустой
function put(html, from, to) {
  if (!html.includes(from)) throw new Error('в index.html нет места для вставки: ' + from.slice(0, 80));
  return html.replace(from, () => to);
}
function stamp(html) {
  return html.replace(/(assets\/[a-z]+\.(?:css|js))(\?v=[0-9a-f]+)?"/g, (m, f) =>
    f + '?v=' + createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8) + '"');
}

/** Возвращает массив [путь, содержимое]. */
export function generate() {
  const S = loadSite();
  const { esc, posts, spots } = S;
  const html = stamp(readFileSync('index.html', 'utf8'));
  const out = [['index.html', html]];

  const setAttr = (page, start, value) => {
    const i = page.indexOf(start);
    if (i < 0) throw new Error('в index.html нет ' + start);
    const a = i + start.length;
    return page.slice(0, a) + esc(value) + page.slice(page.indexOf('"', a));
  };
  // Мета-теги и активный экран
  const make = (id, { title, desc, path, type, image }) => {
    let p = put(html, '<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="' + BASE_HREF + '">');
    p = p.replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + esc(title) + '</title>');
    p = setAttr(p, '<meta name="description" content="', desc);
    p = setAttr(p, '<meta property="og:title" content="', title);
    p = setAttr(p, '<meta property="og:description" content="', desc);
    p = setAttr(p, '<meta property="og:url" content="', SITE + path);
    p = setAttr(p, '<link rel="canonical" href="', SITE + path);
    if (type) p = setAttr(p, '<meta property="og:type" content="', type);
    if (image) p = setAttr(p, '<meta property="og:image" content="', image);
    p = put(p, '<div class="page deep active" id="page-home">', '<div class="page deep" id="page-home">');
    return put(p, '<div class="page" id="page-' + id + '">', '<div class="page active" id="page-' + id + '">');
  };

  for (const id of PLAIN) {
    let p = make(id, S.PAGES[id]);
    if (id === 'blog') p = put(p, '<div class="posts" id="blog-list"></div>', '<div class="posts" id="blog-list">' + posts.map((x) => S.postCard(x)).join('') + '</div>');
    if (id === 'spots') p = put(p, '<div class="spot-list" id="spot-list"></div>', '<div class="spot-list" id="spot-list">' + spots.map(S.spotCard).join('') + '</div>');
    out.push([S.PAGES[id].path + 'index.html', p]);
  }

  for (const a of posts) {
    const path = S.postUrl(a), image = SITE + S.cover(a.cover);
    const { html: body, toc } = S.withToc(a.body);
    let p = make('article', { title: a.title + ' — Глубже', desc: a.excerpt, path, type: 'article', image });
    p = put(p, '<h1 id="art-title"></h1>', '<h1 id="art-title">' + esc(a.title) + '</h1>');
    p = put(p, 'id="art-meta"></div>', 'id="art-meta">' + S.articleMeta(a) + '</div>');
    p = put(p, 'id="art-cover"></figure>', 'id="art-cover">' + S.articleCover(a) + '</figure>');
    p = put(p, '<div id="art-toc"></div>', '<div id="art-toc">' + toc + '</div>');
    p = put(p, 'id="art-body"></div>', 'id="art-body">' + body + '</div>');
    p = put(p, 'id="art-related"></aside>', 'id="art-related">' + S.relatedHtml(a, posts) + '</aside>');
    const person = { '@type': 'Person', name: 'Павел Смотров' };
    const ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.title, description: a.excerpt, datePublished: a.iso, author: person, publisher: person, image, mainEntityOfPage: SITE + path };
    p = put(p, '</head>', '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>\n<meta property="article:published_time" content="' + a.iso + '">\n</head>');
    out.push([path + 'index.html', p]);
  }

  for (const s of spots) {
    const path = S.spotUrl(s);
    let p = make('spot-detail', { title: s.t + ' — Глубже', desc: s.sub, path, image: SITE + S.cover(s.cover) });
    p = put(p, '<h1 id="sd-title"></h1>', '<h1 id="sd-title">' + esc(s.t) + '</h1>');
    p = put(p, '<p id="sd-sub"></p>', '<p id="sd-sub">' + esc(s.sub) + '</p>');
    p = put(p, 'id="sd-cover"></figure>', 'id="sd-cover"><img src="' + S.cover(s.cover) + '" alt="" width="1200" height="675" decoding="async"></figure>');
    p = put(p, 'id="sd-facts"></dl>', 'id="sd-facts">' + S.spotFacts(s) + '</dl>');
    p = put(p, 'id="sd-body"></div>', 'id="sd-body">' + s.body + '</div>');
    out.push([path + 'index.html', p]);
  }

  const urls = ['', 'dive/', ...PLAIN.map((id) => S.PAGES[id].path), ...posts.map(S.postUrl), ...spots.map(S.spotUrl)];
  const dates = Object.fromEntries(posts.map((p) => [S.postUrl(p), p.iso]));
  out.push(['sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + urls.map((u) => '  <url><loc>' + SITE + u + '</loc>' + (dates[u] ? '<lastmod>' + dates[u] + '</lastmod>' : '') + '</url>').join('\n') + '\n</urlset>\n']);
  return out;
}

/** Что расходится с диском: используется в npm run check. */
export const stalePages = () => generate().filter(([f, c]) => !existsSync(f) || readFileSync(f, 'utf8') !== c).map(([f]) => f);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pages = generate(); // сначала собрать целиком: при ошибке старые страницы останутся
  rmSync('blog', { recursive: true, force: true });
  rmSync('spots', { recursive: true, force: true });
  for (const [f, c] of pages) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, c); }
  console.log('Собрано файлов: ' + pages.length);
}
