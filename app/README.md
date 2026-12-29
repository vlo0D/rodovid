# Родовід: версія для показу

Родинне дерево, у якому видно, звідки відомий кожен факт. Дерево лежить у браузері людини або, після входу, на сервері, де його ведуть кілька рідних. Приклад родини й документи вигадані.

Потрібен Node 24.

```bash
npm install
npm run dev          # розробка, http://localhost:5178
npm test             # ядро, сховище, приклад
npm run build        # сайт у dist/
npm run e2e          # екрани, доступність, швидкість, спільне дерево; спершу build і build:cloud, потрібен Chrome
npm run build:cloud  # сайт для перевірки входу, з місцевим двійником сервера (e2e/cloud/server.mjs)
npm run deploy       # викласти на GitHub Pages: https://vlo0d.github.io/rodovid/
npm run build:single # один файл dist-single/index.html, відкривається без сервера
node scripts/seal.ts дерево.json пароль.txt куди.html   # той самий файл із деревом під паролем (AD-16); спершу build:single
```

## Сервер

Supabase: вхід, база й сховище сканів. Усе описано в `../server/supabase`: `migrations` — таблиці й права, `config.toml` — налаштування входу.

```bash
cd ../server
npx supabase login
npx supabase link --project-ref <проєкт>
npx supabase db push --remote
npx supabase config push
```

Адресу проєкту й відкритий ключ (publishable) записати в `app/.env.site`, далі `npm run deploy`:

```
VITE_SUPABASE_URL=https://<проєкт>.supabase.co
VITE_SUPABASE_KEY=sb_publishable_…
```

Без цього файла сайт працює без входу. Ключ із повним доступом сюди не класти.

### Вхід через Google

Кнопка з'являється сама, щойно Google увімкнено на сервері: сайт питає `/auth/v1/settings`. Викладати його заново не треба.

1. Google Auth Platform: зовнішня аудиторія. У Branding — адреса сайту, `…/rodovid/privacy.html` (лежить у `public/`) і домен `vlo0d.github.io`, без логотипа: інакше Google не дасть опублікувати або вимагатиме перевірку. Далі Audience → Publish app і клієнт типу Web application. Origin — `https://vlo0d.github.io`, redirect URI — `https://<проєкт>.supabase.co/auth/v1/callback`.
2. Supabase, Authentication → Sign In / Providers → Google: увімкнути, вписати Client ID і Client Secret.

Секрет лежить лише в Supabase. У `config.toml` Google немає, тож перед `config push` звіряйте `config diff`, щоб не вимкнути його.

Прибраний учасник ще до години може відкрити скан, який уже відкривав: сервер тримає його в кеші саме для нього. Нових сканів і дерева він не бачить одразу.

## Де що лежить

- `src/core` — ядро без екрана: дати, спорідненість, перевірки, зміни з поверненням, розкладка схеми.
- `src/data` — збереження в браузері, на сервері (`cloud.ts`) й файлом, вигадана родина.
- `src/ui` — екрани. Дерево на комп'ютері малює `Scheme.tsx`, на телефоні `Steps.tsx`.
- `src/i18n` — усі тексти й назви спорідненості.

План, вимоги й вигляд: `../_bmad-output/initiative-rodovid/`.

## Правила, які не можна порушити

1. Дерево не стрибає: картка, на якій людина щось зробила, лишається на місці.
2. Кожен факт має джерело й позначку, наскільки він доведений.
3. Програма лише пропонує. Вирішує людина, факт за фактом.
4. Справжніх родинних даних у цьому репозиторії немає і не має бути.
