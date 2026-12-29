// Recheck the numeric transcription against a local SEC HTML file or a text selection.
// Note boundaries, additive scope and labels are analyst decisions. Never run the HTML.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readCase } from '../lib/cases.mjs';

function flatten(source) {
  return source.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(?:x([\da-f]+)|(\d+));/gi, (_, hex, dec) => String.fromCodePoint(parseInt(hex || dec, hex ? 16 : 10)))
    .replace(/&mdash;/gi, '—').replace(/&(?:nbsp|thinsp);|[\u200b\ufeff|]/gi, ' ')
    .replace(/\s+/g, ' ').replace(/\( (\d+)\s*\)/g, '($1)').replace(/(\d), (?=\d{3}\b)/g, '$1,');
}

const number = s => s === '—' ? null : Number(s.replaceAll(',', ''));
const requireMatch = (actual, expected, label) => {
  if (actual !== expected) throw new Error(label + ' differs, read the filing again');
};

export function checkSource(text, snapshot) {
  const all = flatten(text);
  const { group, rows } = snapshot;
  const groups = [...all.matchAll(/as a group\s*\((\d+)\s+persons\)\s*(?:\((\d+)\)\s*)?([\d,]+)/ig)]
    .filter(m => +m[1] === group.count);
  requireMatch(groups.length, 1, 'group locator');
  const [hit] = groups;
  requireMatch(+hit[2] || null, group.note, 'group note');
  requireMatch(number(hit[3]), group.total, 'group total');
  let table = all.slice(Math.max(0, hit.index - 2500), hit.index);
  const notes = all.slice(hit.index + hit[0].length, hit.index + 12500);
  for (const row of rows) {
    const start = table.lastIndexOf(row.name);
    if (start < 0) throw new Error('cannot locate ' + row.name);
    const tail = table.slice(start + row.name.length);
    const field = tail.match(/^[^()0-9—]{0,50}(?:\((\d+)\)\s*)?([\d,]+|—)/);
    if (!field) throw new Error('check layout at ' + row.name);
    requireMatch(+field[1] || null, row.note, row.name + ' note');
    requireMatch(number(field[2]), row.total, row.name + ' total');
    table = tail.slice(field[0].length);
  }
  for (const row of [...rows, group]) {
    if (row.basis !== 'complete') continue;
    const marker = new RegExp('\\(' + row.note + '\\)\\s*Consists of ', 'ig');
    const matches = [...notes.matchAll(marker)];
    const label = 'note ' + row.note;
    requireMatch(matches.length, 1, label + ' locator');
    const body = notes.slice(matches[0].index + matches[0][0].length).split(/\.\s+(?=[(\d*])|\s*\(\d+\)\s+Consists of/i)[0];
    // Extract share counts, excluding dates, percentages and 60-day windows.
    const terms = [...body.matchAll(/([\d,]+)\s+(?:are\s+)?shares\b/gi)].map(m => number(m[1]));
    if (row === group && /of which/i.test(body)) requireMatch(terms.shift(), row.total, label + ' repeated total');
    const sorted = nums => nums.sort((a, b) => a - b).join(',');
    requireMatch(sorted(terms), sorted(Object.values(row.parts)), label + ' share counts');
  }
  return snapshot.ticker + ' ' + snapshot.filed + '   ' + rows.length + ' rows, group and all marked component counts verified';
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , ticker, filed, path] = process.argv;
  const snapshot = readCase('4').snapshots.find(s => s.ticker === ticker && s.filed === filed);
  if (!snapshot || !path) throw new Error('usage: node scripts/check-source.mjs QUBT 2026-04-30 local-proxy.htm');
  console.log(checkSource(readFileSync(path, 'utf8'), snapshot));
}
