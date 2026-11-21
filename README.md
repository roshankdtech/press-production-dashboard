# Printing Press Production Status

A browser-based dashboard for printing press production. For each press, it compares today's production with the current month's average and shows whether the result is **good**, **on par**, or **needs attention**, with a short comment in Japanese.

This repository is a proof of concept (PoC). It has no backend and no database: all processing happens in the browser, using files from folders chosen by the user.

## Features

- Reads the monthly results file and the daily results file directly from two folders.
- Detects each file's role from its contents, so file names do not matter. The newest matching file is used.
- Calculates the monthly average up to the day before today and compares today's speed and loss rate with it.
- Judges each metric against configurable thresholds and summarises the press as a whole.
- Shows one card per press, a summary panel, and a history of past analyses, with CSV export.
- Settings for thresholds, metric directions, press mapping, and check interval, saved in the browser.
- Japanese by default with an English option, and a light and dark theme.

## Requirements

- Node.js 20 or later and npm
- For automatic folder watching: Chrome, Edge, or Brave. Other browsers can load a folder once, and the folder must be chosen again to refresh.

## Getting started

```bash
npm install
npm run dev
```

Open the address shown in the terminal (usually `http://localhost:5173/`).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server with hot reload |
| `npm run build` | Type-check with `vue-tsc` and build the static site into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Run the unit tests with Vitest |

To run the tests against real export files, set `REAL_DATA_DIR` to the folder that holds them. The real-file tests are skipped when the variable is not set, and the data is never copied into the repository.

## Using the dashboard

1. Click **Choose monthly results folder** and select the folder that holds the monthly results.
2. Click **Choose daily results folder** and select the folder that holds today's results.
3. In the window that opens, go into the folder and press **Select**. Do not click a file.
4. The analysis appears once both folders are chosen. With Chrome, Edge, or Brave, the folders are checked every 10 seconds and the analysis updates when a file changes.

## Configuration

All thresholds, labels, and file settings live in [`public/config.json`](public/config.json). The file is read when the app starts. Changes made in the Settings page are saved in the browser and override the file, and **Reset to defaults** restores it.

| Key | Meaning |
| --- | --- |
| `thresholds` | Limits for good, on par, needs attention, and to be checked, per metric |
| `metricDirections` | Whether a higher or lower value is better, per metric |
| `validation` | Values that are ignored (for example speed of 0, or loss above 100 %) |
| `averaging.minDaysForConfidentComparison` | Days needed before a comparison is shown without a caution |
| `pressMapping` | Links each press to its section name in the monthly file and its process name in the daily file. `enabled: false` hides a press |
| `files` | Name patterns used to warn about unexpected file names |
| `watch.intervalSeconds` | How often the chosen folders are checked |
| `fallbackPhrases` | Comment phrases used for each judgment |

## Data files

- **Monthly results:** a wide sheet with one section per press. Days run across the columns, and the daily speed and loss rows are read from each section.
- **Daily results:** one row per process, with the columns 工程, 製造数, 平均速度, and ロス率. The file has no date, so today's date is used.
- **Simple table:** a CSV or Excel file with `date`, `press`, `speed`, and `loss` columns is also accepted.

Shift_JIS and UTF-8 encodings are both read.

## Project structure

```
.
├── public/
│   ├── config.json        Settings and thresholds
│   └── favicon.svg
├── src/
│   ├── components/        Cards, summary, history, settings
│   ├── logic/             Parsing, averages, judgments, folder access, i18n
│   ├── types/             TypeScript types
│   ├── App.vue            Main page
│   ├── main.ts            Entry point
│   └── style.css          Tailwind entry and theme variables
├── tests/                 Vitest unit tests
├── index.html
├── vite.config.ts
└── package.json
```

## Technology

Vue 3 with TypeScript, built with Vite, styled with Tailwind CSS 4. CSV parsing uses Papa Parse and Excel parsing uses SheetJS. Tests use Vitest.

## Limitations

- Folder watching works only in Chromium-based browsers, and the page must stay open.
- Settings and history are stored only in the browser that created them.
- The daily file has no date, so the date of the analysis is the date the file is read.
- Speed values from the daily and monthly files may use different measures; confirm before relying on speed judgments.
