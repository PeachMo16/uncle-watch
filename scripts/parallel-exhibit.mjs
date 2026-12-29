// Build the standalone exhibit from case 003. No network access or browser dependencies.
import { withMouse } from './mouse.mjs';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { parallelCase } from '../lib/parallel.mjs';

const here = name => new URL(name, import.meta.url);
const limit = 30;
const { scenarios, caveat, ...sample } = parallelCase(Array.from({ length: 2 * limit + 1 }, (_, i) => i - limit));
const actual = scenarios.find(s => !s.offset);
function sec(url) {
  if (!url.startsWith('https://www.sec.gov/Archives/edgar/data/')) throw new Error('Unexpected source URL');
  return url;
}

// Repeated filing references take only an integer per row, even across 61 calendars.
const filings = [];
function filingId(event) {
  let id = filings.findIndex(x => x.accession === event.accession);
  if (id < 0) id = filings.push({ date: event.date, accession: event.accession, url: sec(event.url) }) - 1;
  return id;
}
const sales = actual.rows.map(({ date, accession, transactionIndex, url }) =>
  ({ date, accession, transactionIndex, url: sec(url) }));
const calendars = scenarios.map(({ offset, matchedRows, eligibleRows, distinctNextDates, rows }) => ({
  offset, matchedRows, eligibleRows, distinctNextDates,
  rows: rows.map(({ shiftedDate, eligible, sameDay, nextDay, daysToNext }) =>
    eligible ? [shiftedDate, daysToNext, sameDay.map(filingId), nextDay.map(filingId)] : [shiftedDate]),
}));
const data = { ...sample, sales, filings, calendars };

// Deterministic pixel skyline. Group the pixels by paint rather than drawing hundreds of SVG elements.
function skyline() {
  let state = 31;
  const random = (n) => (state = state * 16807 % 2147483647) % n;
  const paints = new Map();
  function rect(paint, x, y, w, h) {
    if (!paints.has(paint)) paints.set(paint, []);
    paints.get(paint).push(`M${x} ${y}h${w}v${h}h-${w}z`);
  }
  for (let i = 0; i < 100; i++) {
    const x = random(420), y = random(79);
    rect(random(5) ? '#445880' : '#c6e3ff', x, y, 1, 1);
  }
  for (let x = 0; x < 420;) {
    const w = 6 + random(11), y = 66 + random(21);
    rect('#273f66', x, y, w, 104 - y);
    rect('#273f66', x + 2, y - 2, w - 4, 3);
    x += w;
  }
  for (let x = 0; x < 420;) {
    const w = 10 + random(13), y = 72 + random(21);
    rect('#162946', x, y, w, 104 - y);
    if (w > 14) {
      rect('#162946', x + 3, y - 4, w - 8, 4);
      rect('#162946', x + 5, y - 11, 1, 8);
      rect('#f49491', x + 5, y - 11, 1, 1);
    }
    for (let a = x + 2; a < x + w - 2; a += 4) {
      for (let b = y + 3; b < 102; b += 4) {
        const paint = ['#456991', '#6b9ab8', '#6b9ab8', '#ffd899', '#ff9b8e'][random(5)];
        if (random(2)) rect(paint, a, b, 2, 2);
      }
    }
    x += w + random(3);
  }
  return [...paints].map(([fill, parts]) => `<path fill="${fill}" d="${parts.join('')}"/>`).join('\n');
}

const html = withMouse(readFileSync(here('parallel-template.html'), 'utf8'))
  .replace('<!-- SKYLINE -->', skyline)
  .replace('/* CASE_003 */', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
const target = here('../docs/parallel.html');
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== html) throw new Error('Rebuild docs/parallel.html with node scripts/parallel-exhibit.mjs');
} else {
  mkdirSync(here('../docs/'), { recursive: true });
  writeFileSync(target, html);
}
