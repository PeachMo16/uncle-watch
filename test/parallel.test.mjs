import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCase } from '../lib/cases.mjs';
import { parallelCase, parallelText } from '../lib/parallel.mjs';
import { parseArgs } from '../lib/cli-options.mjs';

test('all three calendars keep the case 3 rows in order and the actual matches intact', () => {
  const d = parallelCase(), evidence = readCase('3');
  assert.equal(d.totalRows, 20);
  assert.equal(d.coveredDays, 393);
  assert.equal(d.eligibleDays, 518);
  assert.deepEqual(d.scenarios.map(s => [s.offset, s.matchedRows, s.eligibleRows, s.distinctNextDates]),
    [[-7, 17, 20, 5], [0, 16, 20, 4], [7, 18, 20, 4]]);
  const identity = r => [r.date, r.accession, r.transactionIndex, r.url];
  for (const s of d.scenarios) {
    assert.deepEqual(s.rows.map(identity), evidence.sells.map(identity));
    for (const row of s.rows) {
      assert.equal(Date.parse(row.shiftedDate) - Date.parse(row.date), s.offset * 86_400_000);
      assert.ok(!('publicByNext' in row));
      assert.ok(!('filingDate' in row));
    }
  }
  const actual = d.scenarios[1];
  assert.deepEqual(actual.rows.map(r => r.nextDay), evidence.sells.map(r => r.nextDay));
  assert.equal(actual.rows.filter(r => r.nextDate === '2025-09-24').length, 9);
  assert.match(parallelText(d), /2 gained, 1 lost/);
});

test('day 30 counts, day 31 and same-day filings do not, and the next day of filings can change', () => {
  const [earlier, actual, later] = parallelCase([-1, 1]).scenarios;
  const aug = s => s.rows.find(r => r.date === '2025-08-25');
  assert.equal(aug(actual).daysToNext, 30);
  assert.equal(aug(earlier).nextDate, null);
  assert.equal(aug(later).daysToNext, 29);
  assert.equal(actual.rows[0].daysToNext, 1);
  const first = later.rows[0];
  assert.equal(first.sameDay[0].date, '2025-03-26');
  assert.equal(first.nextDate, '2025-04-04');
  assert.equal(first.daysToNext, 9);
});

test('both ends of the sample stay fixed and incomplete windows never count as misses', () => {
  const d = parallelCase([548 - 1, -20, -19, 147, 148]);
  const [early, left, actual, right, late, empty] = d.scenarios;
  assert.equal(left.rows[0].shiftedDate, d.from);
  assert.equal(right.rows.at(-1).shiftedDate, '2026-08-05');
  assert.deepEqual([early, left, actual, right, late, empty].map(s => s.eligibleRows), [19, 20, 20, 20, 19, 0]);
  for (const row of [early.rows[0], late.rows.at(-1), ...empty.rows]) {
    assert.equal(row.eligible, false);
    assert.equal(row.nextDate, null);
    assert.equal(row.daysToNext, null);
  }
  assert.match(parallelText(d), /n\/a/);
  assert.doesNotMatch(parallelText(d), /NaN|Infinity|0\/0/);
});

test('offline command prints a row strip or JSON, normalizes offsets and never creates a data directory', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'uncle-parallel-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL('../uncle.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, 'parallel', ...args],
    { encoding: 'utf8', cwd, timeout: 5000, env: { ...process.env, SEC_USER_AGENT: '' } });
  const result = run('QUBT');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /17\/20[\s\S]+16\/20[\s\S]+18\/20/);
  assert.match(result.stdout, /Counterfactual stress test/);
  const custom = run('qubt', '--offsets', '+14,-14,+14', '--json');
  assert.equal(custom.status, 0, custom.stderr);
  const report = JSON.parse(custom.stdout);
  assert.deepEqual(report.scenarios.map(s => s.offset), [-14, 0, 14]);
  assert.match(report.caveat, /calendar days/);
  const other = run('OTHER');
  assert.equal(other.status, 1);
  assert.match(other.stderr, /offline QUBT/);
  assert.deepEqual(readdirSync(cwd), []);
});

test('malformed offsets and live options fail explicitly', () => {
  for (const bad of ['', '-7,,7', '1,', '-1.5', '1e2', 'Infinity', '0xff']) {
    assert.throws(() => parseArgs(['parallel', 'QUBT', '--offsets', bad]), /--offsets/);
  }
  for (const bad of [[548], [-548], [NaN], [1.2], []]) assert.throws(() => parallelCase(bad), /--offsets/);
  assert.throws(() => parseArgs(['parallel', 'QUBT', '--offsets']), /--offsets/);
  assert.throws(() => parseArgs(['parallel', 'QUBT', '--history']), /not supported/);
  assert.throws(() => parseArgs(['story', 'QUBT', '--offsets', '1']), /not supported/);
});
