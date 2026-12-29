---
name: Родовід (робоча назва)
description: Мінімалістичний вигляд для довгого читання родинних зв'язків і старих записів, світлий і темний.
status: final
created: 2026-12-27
updated: 2026-12-27
colors:
  bg: '#f1f0ed'
  bg-dark: '#181716'
  surface: '#fefdfd'
  surface-dark: '#252422'
  text: '#252220'
  text-dark: '#e4e3df'
  muted: '#585550'
  muted-dark: '#c8c5c1'
  border: '#d7d6d2'
  border-dark: '#3e3d3a'
  control: '#83807b'
  control-dark: '#83807b'
  hover: '#eae8e3'
  hover-dark: '#33312f'
  accent: '#294c86'
  accent-dark: '#98c1f4'
  on-accent: '#ffffff'
  on-accent-dark: '#0f1b2b'
  primary: '#294c86'
  primary-dark: '#33455d'
  on-primary: '#ffffff'
  on-primary-dark: '#dce9fb'
  line: '#898681'
  line-dark: '#898681'
  focus: '#252220'
  focus-dark: '#e4e3df'
  warn: '#8a5111'
  warn-dark: '#eeb976'
  danger: '#ae2228'
  danger-dark: '#f99e97'
  branch-1: '#01969b'
  branch-1-dark: '#409da0'
  branch-2: '#335200'
  branch-2-dark: '#a3c075'
  branch-3: '#7f3b78'
  branch-3-dark: '#f1b6f5'
  branch-4: '#b36d2c'
  branch-4-dark: '#a6763f'
typography:
  body: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', fontSize: '1rem', fontWeight: 400, lineHeight: 1.45 }
  title: { fontFamily: '"Alegreya Variable", Georgia, serif', fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.12 }
  card-name: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif', fontSize: '1rem', fontWeight: 650, lineHeight: 1.3 }
  small: { fontSize: '0.875rem', fontWeight: 400, lineHeight: 1.35 }
rounded: { md: '8px', lg: '10px', full: '9999px' }
spacing: { '1': '4px', '2': '8px', '3': '12px', '4': '16px', '6': '24px', '8': '32px', target: '44px', card-w: '252px', gap-x: '44px', gap-y: '14px' }
components:
  person-card: { background: '{colors.surface}', border: '{colors.border}', radius: '{rounded.lg}', width: '{spacing.card-w}' }
  person-card-selected: { outline: '{colors.accent}' }
  button-primary: { background: '{colors.primary}', color: '{colors.on-primary}', radius: '{rounded.md}', minHeight: '{spacing.target}' }
  button: { background: '{colors.hover}', color: '{colors.text}', radius: '{rounded.md}', minHeight: '{spacing.target}' }
  button-danger: { background: '{colors.hover}', color: '{colors.danger}', radius: '{rounded.md}', minHeight: '{spacing.target}' }
  field: { background: '{colors.surface}', border: '{colors.control}', radius: '{rounded.md}', minHeight: '{spacing.target}' }
  panel: { background: '{colors.surface}', radius: '{rounded.lg}' }
  line: { stroke: '{colors.line}', width: '2px' }
  empty-card: { border: '{colors.control}' }
  focus-ring: { color: '{colors.focus}', width: '3px', offset: '2px' }
---

# Вигляд

## Brand & Style

Мінімалізм: на екрані люди, дати й документи, решта відступає. Кольору й слів рівно стільки, скільки треба для дії. Настрій дають шрифт імені в панелі та самі старі папери, а не фарба інтерфейсу. Правила про слова — в EXPERIENCE.md, «Менше слів».

## Colors

Палітра «Чорнило»: майже нейтральні сірі й один чорнильно-синій акцент. Числа, джерела й дві запасні палітри — у `research/kolory.md`.

Історія: біло-зелена заготовка, потім «літописна» з вохрою. Другу ви відхилили 27.12.2026: тло, підписи, рамки й акцент були одного жовто-коричневого відтінку й зливалися, хоча контраст за WCAG був достатній. Звідси правила:

- Насиченість тла, карток, тексту й рамок — не більше 0,01 (OKLCH). Акцент має власний відтінок.
- Крім WCAG AA, рахуємо APCA на картці: основний текст від Lc 85, другорядний від Lc 65.
- `{colors.text}` — імена й дати. `{colors.muted}` — лише другорядне: спорідненість, підписи полів, джерело.
- `{colors.accent}` — посилання й вибране: шлях до людини, рамка картки, активна вкладка. Для прикрас не вживається. Посилання підкреслене, вибране ще й товще.
- `{colors.primary}` — головна кнопка. У темній темі вона приглушена, щоб не бути найяскравішою плямою.
- **Доведеність не має свого кольору.** ✓ — є документ; «ще не доведено» й «припущення» пишемо словом; зі слів родини не позначаємо.
- `{colors.branch-1}`…`{colors.branch-4}` — чотири гілки за дідами й бабами, лише лінії. Різняться і світлотою, тож видні й за порушеного сприйняття кольору.
- `{colors.control}` — межі полів і порожніх карток, `{colors.line}` — лінії зв'язку: контраст із тлом не менш як 3:1. `{colors.focus}` — рамка вибраного з клавіатури. `{colors.warn}` — застереження.
- `{colors.danger}` — тільки видалення й втрата даних, завжди з кошиком і словом або підказкою.
- Темний варіант кожного кольору має суфікс `-dark`; вибір іде за налаштуванням пристрою або за меню «Ще».

## Typography

Системний шрифт скрізь. Alegreya — лише від 20 px: назва дерева, заголовок першого екрана, ім'я в панелі. Дрібні засічки на темному губляться. Розміри в `rem`. Найменший текст — `{typography.small.fontSize}`. Дерево відкривається у 100 %, бо зменшений текст важко читати; умістити все — окрема кнопка. Дати набираються цифрами однакової ширини. Поля на телефоні не менші за 16 px, інакше iPhone збільшує сторінку.

## Layout & Spacing

Картка `{spacing.card-w}`, між поколіннями `{spacing.gap-x}`: на екрані 1280 px три покоління вміщаються поруч із панеллю, тож дерево не зрушує від натискання на діда. Межі ширини екрана:

| Ширина | Дерево | Панель людини | Розділи |
|---|---|---|---|
| від 1000 px | схема зліва направо | панель праворуч, 400 px | угорі |
| 700–999 px | та сама схема | панель поверх схеми праворуч | угорі |
| 320–699 px | сходинки вниз, картка на всю ширину, відступ 12 px, щонайбільше 4 рівні | панель знизу, до 64 % висоти | унизу |

## Elevation & Depth

Тінь мають тільки речі поверх змісту: панель, діалог, повідомлення. Картки в дереві пласкі.

## Shapes

`{rounded.md}` для кнопок і полів, `{rounded.lg}` для карток, панелі й діалогу, `{rounded.full}` для кнопок «ще N» на лініях.

## Components

- **Картка** (людина в дереві): спорідненість на сходинках, прізвище й прізвище при народженні, ім'я й по батькові, роки. Рамка завжди суцільна, пунктир — лише порожнє місце.
- **Панель** (збоку або знизу): докладно про вибрану людину.
- **Лінія зв'язку:** суцільна; пунктир, якщо сам зв'язок не доведено; товща й `{colors.accent}` на шляху до вибраної людини.
- **Порожня картка:** пунктир і «+ Батько». Те саме місце, де з'явиться людина. На сходинках — один рядок «+ Батьки».
- **Кнопка:** одна головна на екран чи діалог.
- **Матеріал:** мініатюра, тип і рік, про що запис, чи звірено.

## Do's and Don'ts

| Так | Ні |
|---|---|
| Слово чи знак поруч із кольором | Лише кольорова крапка |
| Зрозумілий сам елемент | Підпис, що пояснює, куди натиснути |
| Довге ім'я переноситься, до трьох рядків | Обрізане трикрапкою ім'я |
| Немає дати — немає рядка, а в панелі «+ Дата народження» | «дати невідомі», «0000» |
| Рух до 250 мс, вимикається налаштуванням пристрою | Рух, від якого людина губить свою картку |
