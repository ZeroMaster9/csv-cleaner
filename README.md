# CSV Cleaner

**Live app:** [Check the link here 🔗](https://csv-cleaner-ochre-five.vercel.app)

Clean a messy CSV in the browser and see what was wrong with it.

The file never leaves the browser. There is no upload, no server and no account. Everything runs in the page.

## What it does

- Opens on an empty page ready for a new file. Loads a CSV by drag and drop, file picker or paste, or with one click on the bundled messy sample.
- Shows the work as it happens, reading the file and then cleaning and profiling it, so the results never appear out of nowhere.
- Detects the delimiter (comma, semicolon, tab, pipe), the header row and a byte order mark. Quoted fields, embedded commas and multiline cells are read correctly.
- Cleans the data:
  - trims stray spaces
  - blanks placeholders such as N/A, null and TBD
  - rewrites dates as YYYY-MM-DD
  - rewrites numbers without currency symbols, thousands separators or brackets, keeping every digit after the decimal point (nothing is rounded)
  - drops trailing zeros after a decimal point, so `480.00` reads as `480`, and reports that separately from the currency cleanup
  - drops exact duplicate rows, or duplicates on one chosen column
  - writes values that differ only by case one way, using the spelling the file uses most often, and lists every group it merged
  - maps a one or two letter form onto its category when only one value in that column can be its full form (`M` next to `Male`), and flags it instead when two could (`A` next to `Active` and `Archived`)
  - fills or drops rows with empty cells, column by column, counting what each choice touched
- Splits a column into several on a separator you pick, or joins two columns into a new one, after cleaning. Picking a column or a separator only stages the choice: it is applied when you press Apply, and Reset columns undoes it.
- Per column choices for empty cells (keep, fill or drop) also wait for Apply.
- Sorts the rows by any column, read as numbers or as letters, ascending or descending. Blank cells stay at the end, and rows that are not numbers go after the ones that are. Picking a column only stages the choice: the rows move when you press Apply, and Reset order puts them back the way the file had them.
- Filters the rows: pick a column, a condition and a value, and only the rows that match are kept. The conditions are is, is not, contains, does not contain, is empty, is not empty, is more than, is less than, is before and is after. Letters compare without regard to case; a number or a date is read only when the cell holds one, and a cell that cannot be read that way is left out and counted apart, with the values that stopped it, never forced to one side. Picking a column, a condition or a value only stages the choice: nothing is filtered until you press Apply, and Reset filter puts every row back.
- Flags values it cannot settle (an impossible date, text in a number column, a short form that could mean two things). They are left as they were and listed.
  A leading zero settles the separator question: `0.025` and `0,025` are read as decimals, never as thousands groups, so they are not flagged.
- Combines a second CSV: stack its rows under this file with the columns lined up by name, or join it on a column both files share. The second file is cleaned the same way first, and the join keeps the first row for a repeated key, so it never multiplies the rows. Picking a file only stages it: nothing is combined until you press Apply, and Reset merge takes it back out.
- Quality report: rows in and out, duplicates removed, missing cells per column, type changes, and an example of each change.
- Profile: inferred types, distributions for numeric and date columns, value counts for text columns, missing-value patterns, outliers (flagged, never deleted) and a ranked list of issues.
- Download the cleaned CSV, in the row order and with the rows on screen. Once columns are split or merged, or a second file is combined in, a second download offers the cleaned file with those changes in it; the first download stays the cleaned file on its own. Download the summary of every change as a text file, or copy it.
- Something wrong with a file? A Report a problem button at the bottom of the page opens a short form for what happened, a screenshot of it and an email to reply to.

Nothing is changed silently. Every change is counted per column.

## Run locally

```bash
npm install
npm run dev
```

Open the address Vite prints, usually http://localhost:5173.

## Build

```bash
npm run build
npm run preview
```

The build goes to `dist/`.

## Browser test

```bash
npm run build
npm run preview
npm test
```

The test opens the page in Chrome with playwright-core, checks it starts empty, loads the sample, walks the tabs and downloads the cleaned file. Set `URL` and `OUT` to change the address and where screenshots go.

## Checks without a browser

```bash
npm run test:unit
```

`tests/numbers.mjs` calls the number rewriting directly: a long decimal keeps every place, currency symbols and thousands separators still go, and the cases the cleaner refuses to guess are still refused.

## Deploy on Vercel

1. Push the repo to GitHub.
2. On Vercel choose Add New, then Project, and import the repo.
3. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
4. Deploy.

## Layout

```
src/lib/        CSV parser, cleaning steps, profiling, report text
src/components/ Page sections
public/sample/  Messy sample file
tests/          Browser test
```

New cleaning steps go in the `CELL_STEPS` list in `src/lib/clean.js`.

## Licence

MIT
