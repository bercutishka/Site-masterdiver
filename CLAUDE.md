# CLAUDE.md — проект «Глубже» (Site-masterdiver)

Памятка для агента. Цель — не разбирать архитектуру заново каждую сессию.
Держи этот файл в актуальном состоянии: меняешь поведение/структуру — правишь и здесь.

## Что это

Личный сайт-блог про дайвинг (Павел Смотров). Лендинг + блог + логбук + поиск
бади. Язык интерфейса — русский. Хостинг фронтенда — GitHub Pages, бэкенд —
Cloudflare Worker, данные — Airtable, контактная форма — Formspree.

Прод: https://bercutishka.github.io/Site-masterdiver/
Воркер: https://glubzhe-buddy.bercutishka.workers.dev

## Структура репозитория

| Файл | Что это |
|------|---------|
| `index.html` | Разметка всех экранов SPA и мета-теги. Без данных и логики. Метки `?v=` у `assets/` ставит `npm run build`. |
| `assets/data.js` | **Контент:** `PAGES` (адреса и заголовки разделов), `spots`, `posts` (новые сверху, дата `iso`). |
| `assets/render.js` | Чистые функции: карточки, содержание статьи, `slugify`, `esc`, формулы калькулятора. Общие для браузера, пререндера и тестов. |
| `assets/app.js` | Роутер, API, формы, поиск, галерея, помощник. Стартовые вызовы в самом конце. |
| `assets/site.css` | Все стили. Тёмные блоки: класс `.deep` меняет переменные цвета. |
| `img/`, `img/covers/` | Фото и обложки статей/спотов: `<имя>.jpg` 1200×675 и `<имя>-s.jpg` 640×360. Большинство обложек: кадры 3D-сцены. |
| `blog/`, `spots/`, `logbook/`, `tools/`, `gallery/`, `about/`, `buddy/`, `book/` | **Сгенерированные** страницы (`npm run build`). Руками не править, коммитить. На воркер не грузим (`.assetsignore`). |
| `dive/index.html`, `dive/cover.jpg` | **3D-погружение** (`/dive/`) — отдельная самодостаточная страница: WebGL2 без библиотек, геометрия и шейдеры генерируются в коде. Три сцены: `#reef`, `#thistlegorm`, `#blue-hole`. `cover.jpg` — обложка карточки и og-картинка (кадр из сцены). |
| `scripts/prerender.mjs` | Генератор страниц выше и `sitemap.xml`. Экспортирует `loadSite()` (данные и функции для тестов) и `stalePages()` (для `npm run check`). |
| `test/site.test.mjs` | Тесты формул калькулятора, адресов и сохранности старых ссылок. |
| `test/worker.test.mjs` | Юнит-тесты воркера (`validateBuddyPayload`, `atQuery`). Запуск: `npm test`. |
| `src/worker.js` | Cloudflare Worker (ESM). API Airtable + раздача статики. |
| `wrangler.jsonc` | Конфиг воркера. `main` → `src/worker.js`, `assets.directory: "."` раздаёт статику, `binding: "ASSETS"`. |
| `og-cover.jpg` | Картинка превью для соцсетей (1200×630 в идеале; сейчас переиспользовано фото с сайта). |
| `robots.txt`, `sitemap.xml` | SEO. |
| `404.html` | Редирект для deep-link на GitHub Pages: ловит прямой заход на `/blog/<slug>`, сохраняет путь в sessionStorage и возвращает в SPA. |
| `.assetsignore` | **Критично для деплоя.** `assets.directory: "."` иначе грузит в Cloudflare весь репозиторий (включая `node_modules` → деплой падает на `Asset too large`). Этот файл исключает всё, что не статика. |
| `.dev.vars.example` | Шаблон локальных секретов для `wrangler dev`. Реальный `.dev.vars` в .gitignore. |

## Архитектура фронтенда

- **Роутер** (`app.js`): `go(id)`, `openPost(p)`, `openSpot(s)` → `show()`: экран, `<title>`/canonical, история,
  фокус на `h1`, прокрутка. `popstate` → `route()`; место прокрутки по «Назад» хранится в `scrollPos`.
- **Ссылки** — обычные `<a href="blog/…" data-go|data-post|data-spot|data-anchor>`. Один обработчик на документ
  открывает экран без перезагрузки; Ctrl/Cmd+клик работает сам. `div onclick` не заводить.
- **`<base>`** ставит первый скрипт в `<head>`: `/Site-masterdiver/` на github.io, иначе `/`. Поэтому пути везде
  относительные от корня сайта, а якорь `#x` без `data-anchor` уведёт на главную.
- **Прямые ссылки**: на Pages лежат готовые страницы (200), неизвестный адрес ловит `404.html`;
  на workers.dev — `not_found_handling: single-page-application`.
- **Адрес статьи** = `slug` или транслит заголовка. Меняешь заголовок — запиши старый адрес в поле `slug`.
- **Шрифты**: Golos Text и Literata. Бери только шрифты с кириллицей: с Outfit/Fraunces текст рисовался Times.
- **Новая статья**: запись в начало `posts` (cat, cover, iso, title, tags, excerpt, body с `<h2>`), две обложки
  в `img/covers/`, `npm run build`. Личный опыт Павла не выдумывать; он не инструктор и не гид.
- **3D-погружение** — НЕ экран SPA, а отдельная страница `dive/index.html`. Ссылки на неё строй
  через `diveUrl(scene)` (абсолютно от `BASE`), а не относительным `dive/`: после `pushState`
  относительный путь ломается. Кнопка на странице спота появляется, если у спота есть поле `dive`.
  В headless-браузере кадр ставит `__dive.shot(i, глубина, фонарь)` (до загрузки выставь `window.__manual=true`).
- **Мобильная ширина.** Проверяй `document.documentElement.scrollWidth` против ширины устройства (390),
  а не `innerWidth`: при переполнении `innerWidth` растёт вместе со страницей и проверка врёт.
- ⚠️ **Порядок инициализации (TDZ).** Скрипты классические, `let/const` до объявления недоступны. Краш на верхнем
  уровне `app.js` обрывает всё ниже (навигация, чат, формы). Стартовые вызовы — только в конце файла.
  `npm run check` ловит синтаксис, а старт проверяй в браузере: `/blog/` — 24 карточки, `/spots/` — 4. Инцидент
  «чат молчит, заявки бади не приходят» был из-за этого. См. README.
- Логбук, бади и статистика тянутся с воркера через `api()` (таймаут, память на визит, кнопка повтора при сбое).
- Чат-бот — **оффлайн, по ключевым словам** (`botReply`), без LLM. Это сознательный выбор.
- Хелперы безопасности: `esc()` (экранирование), `tgHandle()` (валидация Telegram).

### Открытые вопросы фронтенда
1. Аналитика не подключена.
2. Логбук: примеры № 35–41 удалены по просьбе владельца. Есть «Париж-2», 6 погружений в Доминикане (без записей, на сайте свёрнуты в «×6») и черновик на 40 м, для него ждём место. График глубины появляется от трёх погружений с глубиной.

### Факты, подтверждённые владельцем и источниками
- Погружений 41 (подтверждено, записаны не все); глубина максимум 40 м; страны: Египет, Турция (рэк «Париж-2»), Доминикана. Отзывы были выдуманы и удалены: без настоящих не возвращать.
- Blue Hole ≈130 м: Scientific Reports 2018 (PMC6244355). Официальных египетских данных найти не удалось.
- Медицинские тексты сверять с DAN (dan.org) и Merck Manual.

## Бэкенд: Cloudflare Worker (src/worker.js)

Один воркер обслуживает И API, И статику. Логика в `fetch()`: если есть `?action=` или метод POST —
это API; иначе `env.ASSETS.fetch(request)`.

⚠️ **`run_worker_first: true` в `assets` обязателен.** Иначе Cloudflare отдаёт статику ПЕРВОЙ:
запрос `/?action=stats` совпадает с `index.html` (путь `/`), и воркер не запускается (GET → HTML,
POST → 405). API живёт на корневом пути с query-параметрами, поэтому воркер должен идти первым,
а статику отдавать сам через `env.ASSETS.fetch`.

### API-контракт (его ждёт фронтенд — не ломать формат ответов)
| Запрос | Ответ | Источник |
|--------|-------|----------|
| `GET ?action=active` | `{records:[{fields:{Name,Level,Location,About,Telegram}}]}` | Buddies, `Approved=1 AND Status="Ищет бади"` |
| `GET ?action=archive` | `{records:[{fields:{Name,BuddyName,Location,TripDate,TripStory}}]}` | Buddies, `Status="Нашёл бади"` |
| `GET ?action=logbook&limit=N` | `{records:[{fields:{...}}]}` | Dives, `Published=1`, sort DiveNumber desc |
| `GET ?action=stats` | `{ключ:значение,...}` (напр. `{dive_count,dive_goal}`) | Settings (Key/Value) |
| `GET ?action=health` | `{ok,version,has_token,notify}` — версия воркера + статус последнего письма. Менять `VERSION` при правках воркера! | — |
| `POST /` (JSON: Name,Telegram,Level,Location,About) | `{id}` 201 / `{error}` | создаёт заявку бади |

### ⚠️ Уведомления о заявках бади — шлёт ВОРКЕР, не Airtable
После успешного создания записи воркер сам шлёт письмо владельцу через
Formspree (`buildBuddyNotification`/`notifyNewBuddy`, `ctx.waitUntil`, ошибка
письма не роняет заявку). Так сделано потому, что автоматизация Airtable живёт
вне репозитория и уже молча отваливалась («заявки есть, писем нет» — инцидент
июль 2026). НЕ переносить уведомления обратно в Airtable-автоматизации.
Лимит бесплатного Formspree 50 писем/мес (общий с контактной формой).

### Защита (уже в коде)
Фильтр модерации `Approved=1`, серверная валидация полей, лимиты длины, honeypot (`_hp`),
rate-limit (нативный Cloudflare Rate Limiting binding `BUDDY_RATE_LIMIT` в `wrangler.jsonc`,
5 заявок/60 c по IP, консистентен между изолятами; откат на in-memory локально),
read-эндпоинты только GET (иначе 405), CORS только `https://bercutishka.github.io`.

### Секрет
`env.AIRTABLE_TOKEN` — Airtable Personal Access Token. Задаётся в Cloudflare:
Workers → glubzhe-buddy → Settings → Variables and Secrets (тип **Secret**).
Локально — в `.dev.vars` (см. `.dev.vars.example`).

## Airtable (данные)

Доступ есть через Airtable MCP — можно читать/писать схему и записи напрямую.

| База | ID | Таблица (ID) | Назначение |
|------|----|----|-----------|
| Glubzhe_Base | `appNiVAITJeCbNs4Y` | Buddies (`tblcO2vomq30JfBwn`) | Заявки бади |
| Глубже — Логбук | `appLyPznVpbWD6cfX` | Dives (`tblZNWL0FrvHMyQ4Z`) | Погружения |
| Глубже — Настройки | `appkFcxA5bqDJYl67` | Settings (`tblOVx4OxYJNjdXRG`) | Key/Value статистика |

**Buddies** поля: Name, Telegram, Level (singleSelect-логика на стороне формы),
Location, About, `Approved` (checkbox — гейт публикации/модерация),
`Status` (singleSelect: «Ищет бади» / «Нашёл бади»), BuddyName, TripStory, TripDate,
`Created` (формула `CREATED_TIME()`).

**Dives**: Place, Location, Date, DiveNumber, Depth, Duration, Visibility, Notes, `Published` (checkbox).
**Settings**: Key, Value, Note.

⚠️ Менять боевые данные/схему Airtable — только с явного согласия пользователя.

## Деплой

- **Фронтенд** → GitHub Pages, автоматически с `main`. Pages раздаёт файлы как есть
  (build не запускает), поэтому пререндер-страницы статей **коммитятся** в репо.
  Менял `assets/` или `index.html` → прогони `npm run build` и закоммить результат (иначе `npm run check` ругнётся).
- **Воркер** → Cloudflare через GitHub-интеграцию (GitHub App «Cloudflare Workers and Pages»).
  Билд-команда `npx wrangler deploy`. Деплоит при мердже в `main`.
  Cloudflare Build сам делает `npm install` → появляется `node_modules`. Поэтому
  `assets.directory: "."` ОБЯЗАТЕЛЬНО должен сопровождаться `.assetsignore`, иначе
  деплой падает на `Asset too large` (большие файлы из `node_modules`).
- Локальная проверка перед пушем: `npm run check` (синтаксис) и `npm run deploy:dry` (dry-run wrangler).

## Рабочий процесс (важно)

- **Ветка разработки:** `claude/website-analysis-recommendations-33ap6n`. Разрабатывай тут,
  PR в `main`. Не пушить в `main` напрямую.
- Коммиты осмысленные, на русском.
- PR создавать только по явной просьбе пользователя.
- Перед пушем правок воркера — прогнать `npm run check`.
- Хочешь увидеть сайт локально: `npm run dev` (wrangler) или `python3 -m http.server`.

## Команды

```bash
npm install          # поставить wrangler (нужно для dev/deploy)
npm run check        # синтаксис, ссылки, обложки, актуальность страниц (без установки)
npm test             # тесты воркера и сайта (node:test, без установки)
npm run build        # собрать страницы, sitemap и метки версий assets/
npm run smoke        # smoke БОЕВОГО пайплайна: Pages + все API + honeypot/422/405
npm run dev          # локальный запуск воркера (нужен .dev.vars с AIRTABLE_TOKEN)
npm run deploy:dry   # wrangler deploy --dry-run, проверка конфига без деплоя
```

## ⚠️ Smoke после деплоя (обязательный ритуал)

После каждого мержа в `main` (деплоятся и воркер, и Pages) — прогнать
`npm run smoke`. При жалобе «чат молчит / заявки не приходят / нет писем» —
он же первым делом, затем `npm run smoke -- --full` (создаёт НАСТОЯЩУЮ
тестовую заявку «ТЕСТ smoke» + письмо; напомнить пользователю удалить запись).
Чек-лист диагностики писем — README, «Если не приходят письма о заявках».
История инцидентов: (1) TDZ-краш init — форма недостижима; (2) автоматизация
Airtable молча умерла — записи создавались, письма не шли (лечение: уведомления
перенесены в воркер).
