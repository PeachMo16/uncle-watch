import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parallelCase } from '../lib/parallel.mjs';

const html = readFileSync(new URL('../docs/parallel.html', import.meta.url), 'utf8');

test('the standalone timeline is reproducible without fetching scripts, fonts or images', () => {
  const build = fileURLToPath(new URL('../scripts/parallel-exhibit.mjs', import.meta.url));
  execFileSync(process.execPath, [build, '--check']);
  const board = fileURLToPath(new URL('../scripts/parallel-board.mjs', import.meta.url));
  execFileSync(process.execPath, [board, '--check']);
  assert.doesNotMatch(html, /<(?:link|iframe|img)\b|<script[^>]+\bsrc\s*=|@import\b|url\(https?:|\bfetch\(/i);
});

test('the exhibit retains each original sale and every tied filing across the 61 calendars', () => {
  const { sales, filings, calendars } = JSON.parse(html.match(/<script type="application\/json" id="evidence">([^<]+)<\/script>/)[1]);
  const { scenarios } = parallelCase(Array.from({ length: 61 }, (_, i) => i - 30));
  assert.equal(calendars.length, scenarios.length);
  for (const [i, s] of scenarios.entries()) {
    const { rows, ...stats } = calendars[i];
    const { rows: expected, ...counts } = s;
    assert.deepEqual(stats, counts);
    assert.equal(rows.length, expected.length);
    for (const [j, row] of expected.entries()) {
      const { date, accession, transactionIndex, url } = row;
      assert.deepEqual(sales[j], { date, accession, transactionIndex, url });
      const [start, days, same = [], next = []] = rows[j];
      assert.equal(start, row.shiftedDate);
      assert.equal(days !== undefined, row.eligible);
      assert.equal(days ?? null, row.daysToNext);
      const links = ids => ids.map(id => filings[id].url);
      assert.deepEqual(links(same), row.sameDay.map(f => f.url));
      assert.deepEqual(links(next), row.nextDay.map(f => f.url));
    }
  }
});
