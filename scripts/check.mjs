#!/usr/bin/env node
/**
 * Быстрая локальная проверка перед пушем — не требует установки зависимостей.
 *   - синтаксис воркера (ESM)
 *   - wrangler.jsonc: валидный JSON(C) и есть main + assets
 *   - assets/*.js: синтаксис, нужные элементы есть в index.html
 *   - контент: адреса, обложки, внутренние ссылки
 *   - пререндер совпадает с данными
 *   - dive/index.html (3D-погружение): синтаксис скриптов, обложка, сцены совпадают со spots
 */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadSite, stalePages } from './prerender.mjs';

let failed = 0;
const ok = (m) => console.log('  \x1b[32m✓\x1b[0m ' + m);
const bad = (m) => { console.log('  \x1b[31m✗ ' + m + '\x1b[0m'); failed++; };

// 1. worker.js — синтаксис ESM
try {
  const src = readFileSync('src/worker.js', 'utf8');
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: src });
  ok('src/worker.js — синтаксис ESM');
} catch (e) {
  bad('src/worker.js — ошибка синтаксиса: ' + (e.stderr?.toString() || e.message));
}

// 2. wrangler.jsonc — JSONC + обязательные поля
try {
  const raw = readFileSync('wrangler.jsonc', 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  const cfg = JSON.parse(raw);
  if (cfg.main === 'src/worker.js') ok('wrangler.jsonc — main → src/worker.js');
  else bad('wrangler.jsonc — main должен быть "src/worker.js", сейчас: ' + cfg.main);
  if (cfg.assets?.binding === 'ASSETS') ok('wrangler.jsonc — assets binding ASSETS');
  else bad('wrangler.jsonc — нет assets.binding "ASSETS"');
} catch (e) {
  bad('wrangler.jsonc — невалидный JSONC: ' + e.message);
}

// 3. index.html + assets/: синтаксис, файлы на месте, id из кода есть в разметке
try {
  const html = readFileSync('index.html', 'utf8');
  for (const f of ['data', 'render', 'app']) {
    if (!html.includes('src="assets/' + f + '.js')) throw new Error('не подключён assets/' + f + '.js');
    execFileSync(process.execPath, ['--input-type=commonjs', '--check'], { input: readFileSync('assets/' + f + '.js', 'utf8') });
  }
  ok('assets/*.js — без синтаксических ошибок');
  const app = readFileSync('assets/app.js', 'utf8');
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const lost = [...new Set([...app.matchAll(/\$\('#([a-z][\w-]*)/g)].map((m) => m[1]))].filter((id) => !ids.has(id) && id !== 'page-');
  if (lost.length) bad('index.html — app.js ищет элементы, которых нет: ' + lost.join(', '));
  else ok('index.html — все элементы для app.js на месте');
} catch (e) {
  bad('index.html/assets — ошибка: ' + (e.stderr?.toString() || e.message));
}

// 4. контент: уникальные адреса, обложки на диске, внутренние ссылки ведут на существующие страницы
let site;
try {
  site = loadSite();
  const { posts, spots } = site;
  const urls = [...posts.map(site.postUrl), ...spots.map(site.spotUrl)];
  const errs = urls.filter((u, i) => urls.indexOf(u) !== i).map((u) => 'адрес повторяется: ' + u);
  const known = new Set([...urls, ...Object.values(site.PAGES).map((p) => p.path || './'), 'dive/']);
  for (const p of [...posts, ...spots]) {
    for (const f of [site.cover(p.cover), site.cover(p.cover, true)]) if (!existsSync(f)) errs.push('нет обложки ' + f);
    if (p.iso !== undefined && !site.ruDate(p.iso)) errs.push('дата не ГГГГ-ММ-ДД: ' + p.title);
  }
  const text = readFileSync('index.html', 'utf8').replace(/<head>[\s\S]*?<\/head>/, '') + posts.concat(spots).map((p) => p.body).join('');
  for (const [, h] of text.matchAll(/href="([^"]+)"/g)) {
    if (/^(https?:|#|img\/)/.test(h)) continue;
    if (!known.has(h.replace(/#.*$/, ''))) errs.push('ссылка в никуда: ' + h);
  }
  if (errs.length) bad('контент:\n    ' + errs.join('\n    '));
  else ok('контент — статей ' + posts.length + ', спотов ' + spots.length + ', ссылки и обложки целы');
} catch (e) {
  bad('контент — ошибка: ' + e.message);
}

// 5. пререндер совпадает с данными
try {
  const stale = stalePages();
  if (stale.length) bad('пререндер устарел (' + stale.length + ') — запусти `npm run build`');
  else ok('пререндер актуален');
} catch (e) {
  bad('пререндер — ошибка: ' + e.message);
}

// 6. 3D-погружение: скрипты целы, обложка на месте, у каждого spots[].dive есть сцена
try {
  const dive = readFileSync('dive/index.html', 'utf8');
  const scripts = [...dive.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!scripts.length) throw new Error('нет встроенных скриптов');
  for (const s of scripts) execFileSync(process.execPath, ['--check'], { input: s });
  readFileSync('dive/cover.jpg');
  const ids = new Set([...scripts[0].matchAll(/\{id:'([^']+)'/g)].map((m) => m[1]));
  const used = site.spots.map((s) => s.dive).filter(Boolean);
  const lost = used.filter((id) => !ids.has(id));
  if (lost.length || !used.length) bad('dive — в data.js ссылки на несуществующие сцены: ' + (lost.join(', ') || 'ссылок нет'));
  else ok('dive/index.html — скрипты без ошибок, сцены: ' + [...ids].join(', '));
} catch (e) {
  bad('dive/index.html — ошибка: ' + (e.stderr?.toString() || e.message));
}

console.log('');
if (failed) { console.log(`\x1b[31mПроверка не пройдена: ${failed} ошибок\x1b[0m`); process.exit(1); }
console.log('\x1b[32mВсе проверки пройдены\x1b[0m');
