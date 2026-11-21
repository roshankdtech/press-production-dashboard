# Printing Press Production Results Comment Display (PoC)

A front-end-only proof of concept. It compares today's production results for each printing press with the current month's average and shows a short Japanese comment for each press.

There is no backend and no database. Everything runs in the browser.

## Requirements

- Node.js 20 or newer
- npm (installed with Node.js)

## Setup

```
npm install
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the dev server. Open the address it prints (usually http://localhost:5173/; if that port is busy, Vite picks the next one). |
| `npm run build` | Type-checks the code and builds the static files into `dist/`. |
| `npm run preview` | Serves the built `dist/` folder locally, to check the production build. |
| `npm run test` | Runs unit tests with Vitest. Currently reports "No test files found" until the calculation logic is added. |

## Project structure

```
press-comment-poc/
├── public/
│   ├── config.json        # thresholds, metric directions, validation, comment style, API defaults, fallback phrases
│   └── favicon.svg
├── src/
│   ├── components/        # screen components (cards, summary, settings, history)
│   ├── logic/             # import, averages, judgment, comment payload, fallback
│   ├── types/
│   │   └── config.ts      # TypeScript types for config.json
│   ├── App.vue
│   ├── main.ts
│   └── style.css          # Tailwind CSS entry
├── tests/                 # Vitest tests for src/logic
├── index.html
├── vite.config.ts
└── package.json
```

## Settings

All thresholds and wording live in `public/config.json`. You can change them without touching the code. Reload the page after editing.

- `thresholds`: the speed and loss bands (for example, speed good from +3%, loss needs attention above +10%).
- `metricDirections`: whether higher or lower is better for each metric.
- `validation`: values excluded from judgment (speed at or below 0, loss above 100%).
- `averaging.minDaysForConfidentComparison`: below this many days, the screen shows a cautious-comparison warning.
- `commentStyle`: tone and length limits for comments.
- `api.defaultModel`: the model preselected in the settings panel.
- `fallbackPhrases`: the pre-written comments used when no API key is set or the API fails.

**The API key is never stored in `config.json`.** It is entered in the app's settings panel, once that screen is built.

## Current status

- Project scaffolded (Vue 3, TypeScript, Vite, Tailwind CSS).
- Settings file and TypeScript types defined.
- Screen is a placeholder. Data loading, calculations, cards, and comments are not built yet.

## Notes and limits

- **Security:** if an API key is entered in the browser, anyone with access to the page can see it. Use only a separate test key with a spending limit, and only with sample data. See the project requirements, Section 9, and the prototype exception in `architecture.md`.
- **History** will be stored in the browser only, so it is per device and can be lost if browser data is cleared.
- **Open questions** (sample files, metric definitions, thresholds, and approval for sending data to an external API) are listed in `requirements_definition_EN.md`, Section 11.

## Related documents

- `../requirements_definition_EN.md`
- `../architecture.md`
- `../work_breakdown.md`
