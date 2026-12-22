# Глубже — Site-masterdiver

Личный сайт-блог про дайвинг (Павел Смотров): лендинг, блог с разборами аварий,
открытый логбук погружений, поиск напарника-бади и контактная форма.
Интерфейс на русском.

- **Прод (сайт):** https://bercutishka.github.io/Site-masterdiver/
- **API / воркер:** https://glubzhe-buddy.bercutishka.workers.dev

> Для агента (Claude Code) рабочая памятка с правилами и приоритетами задач — в [`CLAUDE.md`](./CLAUDE.md).
> Этот README — общее описание архитектуры и взаимосвязей.

---

## Содержание

- [Архитектура в одном взгляде](#архитектура-в-одном-взгляде)
- [Структура репозитория](#структура-репозитория)
- [Фронтенд](#фронтенд-indexhtml)
- [Бэкенд: Cloudflare Worker](#бэкенд-cloudflare-worker-srcworkerjs)
- [Данные: Airtable](#данные-airtable)
- [Потоки данных по фичам](#потоки-данных-по-фичам)
- [Все взаимосвязи (карта зависимостей)](#все-взаимосвязи-карта-зависимостей)
- [Деплой](#деплой)
- [Локальная разработка](#локальная-разработка)
- [Безопасность](#безопасность)
- [Дорожная карта](#дорожная-карта)

---

## Архитектура в одном взгляде

Три внешних сервиса + один статический файл фронтенда. Воркер — единая точка:
он и отдаёт статику, и проксирует API к Airtable.

```
                    ┌─────────────────────────────────────────────┐
                    │  Браузер пользователя                        │
                    │  index.html + assets/ (SPA без сборщика)       │
                    └───────────────┬──────────────┬───────────────┘
                                    │              │
              статика + API (fetch) │              │ POST контактной формы
                                    ▼              ▼
        ┌───────────────────────────────┐   ┌──────────────┐
        │ Cloudflare Worker             │   │  Formspree    │ → e-mail
        │ glubzhe-buddy                 │   │ /f/xykagdvo   │   владельцу
        │  • GET ?action=... → API      │   └──────────────┘
        │  • POST / → заявка бади         │
        │  • иначе → env.ASSETS (статика)│   ┌──────────────┐
        │                               │   │  Telegram     │ ← прямые
        └───────────────┬───────────────┘   │ @divemaster_… │   контакты
                        │ REST + Bearer                     └──────────────┘
                        ▼
        ┌───────────────────────────────┐
        │ Airtable (3 базы)             │
        │  • Buddies (заявки бади)       │
        │  • Dives   (логбук)            │
        │  • Settings(статистика k/v)    │
        └───────────────────────────────┘
```

Важная деталь: **сайт физически отдаётся с двух мест** — с GitHub Pages
(`bercutishka.github.io`, основной прод) и с самого воркера через `env.ASSETS`
(на домене `workers.dev`). Контент один и тот же (`index.html`), но за живыми
данными фронтенд всегда ходит на воркер.

---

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
| `scripts/prerender.mjs` | Генератор страниц и `sitemap.xml` из `assets/data.js`. |
| `test/worker.test.mjs` | Юнит-тесты воркера (`npm test`). |
| `src/worker.js` | Cloudflare Worker (ESM). API к Airtable + раздача статики. |
| `wrangler.jsonc` | Конфиг воркера: `main` → `src/worker.js`, `assets` (`binding: ASSETS`, `run_worker_first`, `not_found_handling`), нативный rate-limit (`unsafe.bindings` → `BUDDY_RATE_LIMIT`). |
| `404.html` | Редирект для deep-link на GitHub Pages: ловит прямой заход на `/blog/<slug>`, кладёт путь в `sessionStorage` и возвращает в SPA. |
| `og-cover.jpg` | Превью для соцсетей (сейчас переиспользовано фото с сайта; идеал — 1200×630). |
| `robots.txt`, `sitemap.xml` | SEO. |
| `.assetsignore` | **Критично для деплоя.** При `assets.directory: "."` исключает из загрузки в Cloudflare `node_modules`, исходники и конфиги. Без него деплой падает на `Asset too large`. |
| `.dev.vars.example` | Шаблон локального секрета `AIRTABLE_TOKEN` для `wrangler dev`. Реальный `.dev.vars` в `.gitignore`. |
| `package.json` / `scripts/check.mjs` | npm-скрипты (`check`, `test`, `build`, `dev`, `deploy:dry`, `deploy`) и быстрая локальная проверка без установки зависимостей. |
| `CLAUDE.md` | Памятка для агента: архитектура, правила, приоритеты задач. |
| `.claude/` | Настройки агента (allowlist команд) и SessionStart-хук с ориентацией по проекту. |

---

## Фронтенд (`index.html`)

Одностраничное приложение без сборщика: `data.js` → `render.js` → `app.js`, обычные скрипты.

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
- **Помощник** работает без сервера: ключевые слова (`botReply`) и поиск по статьям.
- **Расчёты** (`/tools/`): формулы в `render.js`, проверены тестами.

### 3D-погружение (`dive/index.html`)

Не экран SPA, а отдельная страница: тяжёлая сцена грузится только у тех, кто на неё зашёл.
- **Входы:** карточка на главной, пункт «3D» в меню, кнопка «Погрузиться в 3D» на
  странице спота (поле `dive` в массиве `spots` = id сцены), ссылка в футере.
- **Адреса** строит `diveUrl(scene)` от `BASE`. Относительный `dive/` после `pushState`
  превратился бы в `/spots/dive/`.
- **Тексты и факты** сцен — массив `window.SCENES`; геометрия — функции `reef()`, `ship()`, `hole()`.
- **Отладка:** `window.__dive.shot(сцена, глубина, фонарь)` в консоли ставит точный кадр.
- `npm run check` проверяет синтаксис, обложку и что у каждого `spots[].dive` есть сцена.
- Нужен WebGL 2; без него страница показывает подсказку вместо сцены.

### ⚠️ Порядок инициализации (единый скрипт → TDZ)

Скрипты классические, с общей областью видимости. `let`/`const` недоступны до строки объявления
(*temporal dead zone*), и такая ошибка на верхнем уровне `app.js` обрывает всю инициализацию ниже.
Правило: **стартовые вызовы держим в самом конце `app.js`.**

> Реальный инцидент (июль 2026): `renderBlog('Все')` вызвали в начале скрипта, а он
> использует `let activeBlogFilter`, объявленный ниже, → `ReferenceError` по TDZ →
> оборвалась инициализация → `navReady` в TDZ → `go()` падал → навигация не работала
> (не дойти до формы бади, заявки не отправлялись); `chatHistory`/`suggestions` в TDZ →
> чат-помощник падал. Симптомы — «чат молчит, заявки не приходят», а причина одна.

**`npm run check` ловит только синтаксис, не runtime-краш инициализации.** Проверять
старт нужно в браузере. Быстрый способ без интерактива — сравнить DOM после выполнения JS:

```bash
python3 -m http.server 8877 &     # раздать репозиторий
/opt/pw-browsers/chromium-*/chrome-linux/chrome --headless=new --no-sandbox \
  --virtual-time-budget=8000 --dump-dom http://127.0.0.1:8877/blog/ > /tmp/dom.html
# убрать <script>…</script> и посчитать карточки: если блог-листинг пуст (0 статей) —
# инициализация оборвалась. Норма: 24 карточки статей на /blog/, 4 на /spots/.
```

---

## Бэкенд: Cloudflare Worker (`src/worker.js`)

Один воркер обслуживает **и API, и статику**. Решение в `fetch()`:
есть `?action=` или метод `POST` → это API; иначе → `env.ASSETS.fetch(request)` (статика).
Read-эндпоинты принимают только `GET` (прочие методы → `405`), создание — только `POST`.

> ⚠️ В `wrangler.jsonc` обязателен `run_worker_first: true`. Иначе Cloudflare отдаёт
> статику первой: запрос `/?action=stats` совпадает с `index.html` (путь `/`) и воркер
> не запускается. API живёт на корневом пути с query-параметрами, поэтому воркер должен
> идти первым, а статику отдавать сам через `env.ASSETS`.

### API-контракт (формат ответов фронтенд ждёт — не ломать)

| Запрос | Ответ | Источник в Airtable | Фильтр |
|--------|-------|---------------------|--------|
| `GET ?action=active` | `{records:[{fields:{Name,Level,Location,About,Telegram}}]}` | Buddies | `Approved=1 AND Status="Ищет бади"` |
| `GET ?action=archive` | `{records:[{fields:{Name,BuddyName,Location,TripDate,TripStory}}]}` | Buddies | `Status="Нашёл бади"` |
| `GET ?action=logbook&limit=N` | `{records:[{fields:{...}}]}` | Dives | `Published=1`, sort `DiveNumber` desc |
| `GET ?action=stats` | `{ключ:значение,...}` (напр. `dive_count`, `dive_goal`, `cert_level`) | Settings | — |
| `GET ?action=health` | `{ok,version,has_token,notify}` — версия задеплоенного воркера и статус последней отправки письма (диагностика, работает даже без токена) | — | — |
| `POST /` (JSON `Name,Telegram,Level,Location,About`) | `{id}` 201 / `{error}` | Buddies (создание) | приходит неодобренной |

Запросы к Airtable собираются хелпером `atQuery` в нужном формате
(`fields[]=…`, `sort[0][field]=…`, пробелы как `%20`).

### Секрет

`env.AIRTABLE_TOKEN` — Airtable Personal Access Token (Bearer). Задаётся в Cloudflare:
**Workers → glubzhe-buddy → Settings → Variables and Secrets** (тип **Secret**).
Локально — в `.dev.vars` (см. `.dev.vars.example`). Нужны scopes
`data.records:read` + `data.records:write` и доступ ко всем трём базам.

---

## Данные: Airtable

| База | ID | Таблица (ID) | Назначение |
|------|----|----|-----------|
| Glubzhe_Base | `appNiVAITJeCbNs4Y` | Buddies (`tblcO2vomq30JfBwn`) | Заявки на поиск бади |
| Глубже — Логбук | `appLyPznVpbWD6cfX` | Dives (`tblZNWL0FrvHMyQ4Z`) | Погружения |
| Глубже — Настройки | `appkFcxA5bqDJYl67` | Settings (`tblOVx4OxYJNjdXRG`) | Key/Value статистика |

**Buddies:** `Name`, `Telegram`, `Level`, `Location`, `About`,
`Approved` (checkbox — гейт публикации/модерация),
`Status` (singleSelect: «Ищет бади» / «Нашёл бади»),
`BuddyName`, `TripStory`, `TripDate`, `Created` (формула `CREATED_TIME()`).

**Dives:** `Place`, `Location`, `Date`, `DiveNumber`, `Depth`, `Duration`,
`Visibility`, `Notes`, `Published` (checkbox).

**Settings:** `Key`, `Value`, `Note`.

> ⚠️ Боевые данные/схему Airtable менять только с явного согласия владельца.

---

## Потоки данных по фичам

**Статистика на главной.** `loadStats()` → `GET ?action=stats` → воркер читает
Settings → `{dive_count, dive_goal, cert_level}` → фронт рисует счётчик и прогресс-бар.

**Логбук.** `renderLogbookPreview()` (главная, 3 записи) и `renderLogbookFull()`
(страница «Логбук») → `GET ?action=logbook[&limit=N]` → воркер читает Dives с
`Published=1` → карточки погружений.

**Поиск бади (чтение).** `renderBuddyList()` → `GET ?action=active` (только
`Approved=1 AND Status="Ищет бади"`); `renderPairs()` → `GET ?action=archive`
(`Status="Нашёл бади"`). Поля экранируются `esc()` перед вставкой.

**Поиск бади (заявка).** Форма → `submitBuddy()` (клиентская валидация + honeypot)
→ `POST /` → воркер (серверная валидация, лимиты длины, honeypot `_hp`, rate-limit)
→ создаёт запись в Buddies **без `Approved`** (ждёт ручной модерации) → `{id}`.

**Уведомление о новой заявке (e-mail).** Письмо владельцу шлёт **сам воркер**:
после успешного создания записи он отправляет `POST` на Formspree
(`buildBuddyNotification` → `notifyNewBuddy`, через `ctx.waitUntil` — ошибка
письма не роняет заявку). ⚠️ Уведомление **сознательно не** завязано на
автоматизацию Airtable: она живёт вне репозитория, её не видно из кода и она
уже молча отваливалась («заявки есть, писем нет»). Не переносить обратно.
Лимит бесплатного Formspree — 50 писем/мес на форму (делится с контактной формой).

**Контактная форма.** `submitForm()` → `POST https://formspree.io/f/xykagdvo`
→ письмо владельцу. Airtable/воркер не задействованы.

**Прямые контакты.** Ссылки на Telegram `@divemaster_glubzhe`.

---

## Все взаимосвязи (карта зависимостей)

| Откуда | Куда | Зачем | Связующее звено |
|--------|------|-------|-----------------|
| `index.html` (фронт) | Cloudflare Worker | живые данные + приём заявки бади | `fetch` на `workers.dev` |
| `index.html` | Formspree | контактная форма | `POST /f/xykagdvo` |
| `index.html` | Telegram | прямой контакт | ссылка `t.me/...` |
| Worker | Airtable | чтение/запись данных | REST + `Bearer AIRTABLE_TOKEN` |
| Worker | Formspree | e-mail о новой заявке бади | `POST /f/xykagdvo` (`notifyNewBuddy`) |
| Worker | статика | раздача `index.html` и ассетов | `env.ASSETS` (binding в `wrangler.jsonc`) |
| `wrangler.jsonc` | `src/worker.js` | точка входа воркера | поле `main` |
| `wrangler.jsonc` | `.assetsignore` | что НЕ грузить как статику | `assets.directory: "."` |
| GitHub `main` | GitHub Pages | деплой фронтенда | автопубликация |
| GitHub `main` | Cloudflare | деплой воркера | GitHub App «Cloudflare Workers and Pages» → `npx wrangler deploy` |
| Cloudflare Secret | Worker | токен Airtable | `env.AIRTABLE_TOKEN` |
| `index.html` (`spots[].dive`) | `dive/index.html` | вход в 3D-сцену спота | хеш `#reef` / `#thistlegorm` / `#blue-hole` |
| `404.html` | `index.html` | восстановление deep-link на Pages | `sessionStorage['spa-path']` |
| Фронт ↔ Worker | — | **жёсткий контракт ответов** | формат JSON из таблицы выше |

Точки, где «всё развалится», если поменять одну сторону, не поменяв другую:
- формат ответов API (фронт парсит конкретные поля);
- имена полей Airtable (воркер обращается по ним);
- `AIRTABLE_TOKEN` в Cloudflare (без него — 401/500 на всех API);
- `.assetsignore` (без него деплой падает);
- `run_worker_first` (без него API на `/` не доходит до воркера);
- порядок инициализации в `index.html` (стартовые вызовы — после объявлений `let/const`, иначе TDZ-краш обрывает всю инициализацию; см. раздел «Порядок инициализации»).

---

## Деплой

- **Фронтенд → GitHub Pages.** Автоматически из ветки `main`. Прямые ссылки на статьи/споты
  обслуживают **пререндер-страницы** `blog/<slug>/`, `spots/<slug>/`, `blog/` (коммитятся в
  репо — Pages собственный билд не запускает); прочие неизвестные пути ловит `404.html`.
  При изменении статей/спотов: `npm run build` → закоммитить `blog/`, `spots/`, `sitemap.xml`.
- **Воркер → Cloudflare.** Через GitHub App «Cloudflare Workers and Pages».
  Билд-команда `npx wrangler deploy`, деплой при пуше/мердже в `main`. Cloudflare Build
  сам делает `npm install` → появляется `node_modules`, поэтому `assets.directory: "."`
  **обязан** сопровождаться `.assetsignore`.
- **Перед пушем правок воркера:** `npm run check` (синтаксис) и `npm run deploy:dry` (dry-run).

---

## Локальная разработка

```bash
npm install          # поставить wrangler (для dev/deploy)
npm run build        # пререндер: статьи, споты, листинг блога, sitemap
npm test             # юнит-тесты воркера (node:test)
npm run check        # быстрая проверка без установки: синтаксис воркера и
                     # встроенного скрипта index.html, валидность wrangler.jsonc
npm run smoke        # smoke-проверка БОЕВОГО пайплайна (Pages + API воркера)
npm run dev          # локальный воркер (нужен .dev.vars с AIRTABLE_TOKEN)
npm run deploy:dry   # wrangler deploy --dry-run — проверка конфига без деплоя
```

### Smoke-проверка прода (`npm run smoke`)

Быстрый режим ничего не создаёт и не шлёт: Pages отдаёт сайт и `/dive/`, GET-эндпоинты
живы (значит и токен Airtable жив), honeypot отбивает ботов (200), валидация
работает (422), методы гейтятся (405). **Запускать после каждого мержа в
`main`** (задеплоились и воркер, и Pages) и первым делом при любой жалобе
«не работает».

Полный прогон — `npm run smoke -- --full` — дополнительно отправляет
**настоящую** тестовую заявку: создаёт запись «ТЕСТ smoke» в Buddies и шлёт
письмо на почту. После него проверь письмо и удали тестовую запись при
модерации.

### Если не приходят письма о заявках — чек-лист

1. `npm run smoke` — если что-то красное, чинить сначала это.
2. `npm run smoke -- --full` — создаёт настоящую заявку:
   - **201 + письмо пришло** → всё работает; предыдущая заявка могла попасть в спам.
   - **201, письма нет** → смотреть Formspree: лимит 50 писем/мес исчерпан?
     (дэшборд formspree.io, форма `xykagdvo`) Письмо в спаме?
   - **не 201** → запись не создаётся: токен Airtable (Cloudflare → Workers →
     glubzhe-buddy → Variables and Secrets), его scopes (`data.records:write`)
     и доступ к базе Glubzhe_Base.
3. Записи в Buddies появляются, но smoke-письмо дошло → значит сломан был
   старый канал (автоматизация Airtable) — уведомления теперь шлёт воркер,
   автоматизацию можно выключить, чтобы не дублировала.

Только фронт без воркера: `python3 -m http.server` из корня репозитория.

**Рабочий процесс:** ветка разработки `claude/website-analysis-recommendations-33ap6n`,
PR в `main`, в `main` напрямую не пушить. Коммиты осмысленные, на русском.

---

## Безопасность

- **Модерация бади:** публикуются только записи с `Approved=1`; новые заявки приходят неодобренными.
- **Серверная валидация** в воркере: формат Telegram, допустимые `Level`, лимиты длины полей.
- **Honeypot** (`_hp`) и **rate-limit** (нативный Cloudflare Rate Limiting binding, 5 заявок/60 c по IP) на приём заявок.
- **Read-эндпоинты только `GET`** (прочие методы → 405); `limit` санитизируется в [1,100].
- **CORS** воркера — только `https://bercutishka.github.io`.
- **Экранирование** пользовательских данных на фронте (`esc`) при выводе списков бади/пар.
- **Заголовки безопасности** воркера: `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options` (+ `<meta name="referrer">` на фронте).
- Секрет Airtable хранится только в Cloudflare (в репозитории его нет).

---

## Дорожная карта

### Сделано
- ✅ **Deep-link через History API** — свой URL/title у статей и спотов, «Назад», шаринг.
- ✅ **Пререндер** статей, спотов и листинга блога — контент и мета в статике (SEO/превью);
  у статей JSON-LD `BlogPosting`, `og:type=article`, `article:published_time`. `sitemap.xml`
  со всеми URL. (При изменении контента — `npm run build` + коммит.)
- ✅ **Вынос base64-картинок** в `img/`: `index.html` 1.2 МБ → ~160 КБ, `loading="lazy"`,
  `width/height` (CLS), `fetchpriority` у hero.
- ✅ **Доступность** — aria на бургере и чате, перевод фокуса на заголовок экрана в `go()`.
- ✅ **Защита** — серверная валидация, honeypot, нативный rate-limit, GET-only на чтение,
  CORS, заголовки безопасности, экранирование вывода.
- ✅ **Юнит-тесты воркера** (`npm test`).
- ✅ **3D-погружение** (`/dive/`) — риф, «Тистлегорм» и Blue Hole на WebGL2.

### Остаётся
- **Аналитика** — пока не подключена (отложено).
- **Данные внутри `index.html`** (`posts`/`spots`) — из-за этого `slugify` продублирован в
  `index.html` и `prerender.mjs` (риск рассинхрона). Вынос в `data/*.json` убрал бы дубль.
- **Заголовки безопасности/CSP не действуют на канонический сайт** (GitHub Pages не отдаёт
  кастомные заголовки; работают только на `workers.dev`). Полностью — только при переезде
  основного хостинга на воркер.
- **Картинки**: `og-cover.jpg` вертикальный (идеал 1200×630); формат JPEG, не WebP; есть
  дубль (`pavel-smotrov.jpg` ≡ `pered-pogruzheniem.jpg`).
- **Rate-limit** ключуется по IP клиента (нормально для реальных пользователей; за общими
  прокси/NAT — грубее).
