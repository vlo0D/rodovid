# Rodovid

A family tree where every fact shows where it came from.

**[Live demo](https://vlo0d.github.io/rodovid/#/t/example/tree)** with an invented family, no sign-up. The interface is in Ukrainian and English.

![The whole tree, one row per generation](docs/tree.png)

## What it does

- **Tree that holds still.** Opening a person never moves the tree. Generations are rows, a couple shares one card, and there are three views: Family, Ancestors, List.
- **Facts with sources.** Each date or name carries its origin ("told by Dad", a birth certificate) and how well it is proven. Conflicting versions are kept side by side.
- **Finds are proposals.** A record is matched to a person fact by fact, and a human accepts or declines each one. In the demo the finds are prepared in advance; there is no AI search in the app.
- **Shared by a family.** Sign in, share one link, let relatives in and choose who can edit and who can only view. The link alone shows nothing. Without an account everything stays in the browser.
- **Made for older relatives and phones.** Partial dates ("1935", "before 1990"), a question before adding a duplicate, undo for every step, scans and PDFs that open in place.

| A person | A find to review | On a phone |
|---|---|---|
| ![A person's card](docs/person.png) | ![A find with the scan](docs/finds.png) | <img src="docs/phone.png" width="220" alt="The tree on a phone"> |

## How it is built

React 19, TypeScript, Vite. Supabase for sign-in, database and scans. Hosted on GitHub Pages.

| Folder | What is inside |
|---|---|
| `app/src/core` | Dates, kinship, checks, undoable changes and tree layout as pure functions, no UI |
| `app/src/data` | Storage in the browser, on the server and in a file, behind one interface |
| `app/src/ui` | Screens |
| `app/src/i18n` | All texts and kinship terms in both languages |
| `app/e2e` | Browser tests: phone and desktop, accessibility, response time |
| `server/supabase` | Tables, access rules, storage limits |
| `_bmad-output` | Requirements, architecture, UX and research (in Ukrainian) |

Quality checks: over 600 unit tests, including the access rules on a real Postgres, over 500 browser tests on phone and desktop sizes, accessibility checks with axe, and a 300 ms response target measured on a 300-person tree with a slowed-down processor.

## Run it

Node 24 and Chrome (for the browser tests).

```bash
cd app
npm install
npm run dev     # http://localhost:5178
npm test
```

Server setup and deployment are described in [app/README.md](app/README.md) (in Ukrainian).

## Privacy

This repository contains no real family data. The sample family, its scans and all test records are invented; real trees live only in their owners' browsers or on the server behind sign-in.

## Credits

Product idea, decisions and testing with a real family: [@vlo0D](https://github.com/vlo0D). Code and documents were written together with [Claude Code](https://claude.com/claude-code). Planning follows [BMAD](https://github.com/bmad-code-org/BMAD-METHOD).
