import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStory, storySales } from '../lib/story.mjs';

const date = d => '2025-01-' + ('0' + d).slice(-2);
const entry = (d, seq, items = '2.02, 9.01', form = '8-K') => ({
  filingDate: date(d), reportDate: date(1), form, items,
  accessionNumber: '0000000042-25-00000' + seq,
});
const rows = [entry(2, 1), entry(3, 2, '9.01'), entry(4, 3, '2.02', '8-K/A'),
  entry(5, 5, '5.02,5.02'), entry(5, 4), entry(6, 6, ''), entry(11, 7)];
const recent = Object.fromEntries(Object.keys(rows[0]).map(k => [k, rows.map(r => r[k])]));
const archived = r => ({ ...r, accession: r.accessionNumber });
const sub = { cik: '42', filings: { recent, archiveRows: [archived(rows[0]), archived(entry(9, 8, '8.01'))] } };
const sale = (d, f = d, status = 'no 10b5-1 indication') => ({ date: date(d), filingDate: date(f), planStatus: status });
const run = sales => buildStory(sub, sales, { asOf: date(10), lookbackDays: 10, window: 3 });

test('separates same-day filings, keeps ties, dates by filing and retains excluded documents', () => {
  const result = run([sale(2, 3), sale(2, 5), sale(2, 6)]);
  assert.equal(result.events.length, 7);
  assert.equal(result.events.at(-1).date, date(9));
  const first = result.sells[0];
  assert.equal(first.sameDay.length, 1);
  assert.equal(first.daysToNext, 3);
  assert.deepEqual(first.nextDay.map(e => e.items), [['2.02'], ['5.02']]);
  assert.match(first.nextDay[0].url, /0000000042-25-000004-index.html$/);
  assert.deepEqual(result.sells.map(s => s.publicByNext), ['filed earlier', 'same day, order unknown', 'filed later']);
});

test('calendar comparison counts the union of observable days and omits short windows', () => {
  // Full windows start Jan 1–7. Jan 1, 2–4, 6–7 have a later filing in the window.
  const result = run([sale(1), sale(5), sale(8), sale(10)]);
  assert.deepEqual(result.summary, { sameDayRows: 1, completeWindowRows: 2, followedByFiling: 1,
    fullSaleDays: 2, matchedSaleDays: 1, distinctNextDates: 1, shortWindowRows: 2, coveredDays: 6, eligibleDays: 7, baselineShare: 6 / 7 });
  assert.equal(result.sells[2].nextDay[0].date, date(9));
  assert.equal(result.sells[3].nextDay.length, 0);
  assert.equal(buildStory(sub, [], { asOf: date(10), lookbackDays: 3 }).summary.baselineShare, null);
});

test('a sale must have been filed by cutoff and have a known plan status', () => {
  const result = run([sale(2, 11), sale(2, 2, 'unknown'), sale(3, 3, '10b5-1 indicated'), sale(0)]);
  assert.equal(result.sells.length, 0);
  assert.deepEqual(result.excluded, { invalidDates: 1, outsidePeriod: 1, unknownPlan: 1, planIndicated: 1 });
  assert.throws(() => buildStory(sub, [], { asOf: date(10), window: 0 }), /interval/);
});

test('joint owners do not multiply sales, and price notes stay separate from balance notes', () => {
  const sales = storySales([{ ...sale(1), owners: [{ name: 'A', cik: '42' }, { name: 'B', cik: '43' }],
    transactions: [{ code: 'P' }, { code: 'S', date: date(1), price: null, sharesAfter: 0,
      footnoteRefs: { fields: { sharesOwnedFollowingTransaction: ['F2'], transactionPricePerShare: ['F1'] } } }],
    footnotes: [{ id: 'F2', text: 'Excludes options.' }, { id: 'F1', text: 'Average price.' }] }]);
  assert.equal(sales.length, 1);
  assert.equal(sales[0].transactionIndex, 1);
  assert.deepEqual(sales[0].balanceNotes, [{ id: 'F2', text: 'Excludes options.' }]);
  assert.equal(run(sales).summary.followedByFiling, 1);
});
