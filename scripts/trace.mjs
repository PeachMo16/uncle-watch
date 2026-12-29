// Build the exhibit from a small, public Table I snapshot. Never read a live cache.
// Coverage counts describe the original run. Only the marked pairs are replayed.
import assert from 'node:assert/strict';
import { withMouse } from './mouse.mjs';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { traceBalances } from '../lib/trace.mjs';
import { validDate } from '../lib/history.mjs';

const file = name => new URL(name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8');
const { security, basis, sample } = JSON.parse(read('../cases/trace.json'));
assert.equal(security, 'Common Stock');
assert.equal(basis, 'D');
assert.deepEqual(sample.map(d => d.ticker), ['RGTI', 'QUBT', 'IONQ']);

function buildGroup({ ticker, coverage, filings, pairs }) {
  const { from, through, loaded, missing, omitted, eligible, comparisons, excluded } = coverage;
  assert(validDate(from) && validDate(through) && from <= through);
  assert([loaded, missing, omitted, eligible, comparisons, excluded].every(n => Number.isSafeInteger(n) && n >= 0));
  assert.equal(loaded + missing + omitted, eligible);
  assert(pairs.length <= comparisons);
  const inputs = Object.entries(filings).map(([accession, f]) => {
    const { issuerCik, ownerCik, name, url, filingDate, periodOfReport, form, originalDate, transactions } = f;
    assert.match(accession, /^\d{10}-\d{2}-\d{6}$/);
    assert.match(issuerCik, /^\d+$/);
    assert.match(ownerCik, /^\d+$/);
    assert.match(name, /^[a-zA-Z. -]+$/);
    const base = 'https://www.sec.gov/Archives/edgar/data/' + issuerCik + '/' + accession.replaceAll('-', '') + '/';
    assert(url.startsWith(base));
    assert.match(url.slice(base.length), /^[\w.-]+\.xml$/);
    assert(validDate(filingDate) && filingDate >= from && filingDate <= through);
    assert(validDate(periodOfReport));
    assert(form === '4' || (form === '4/A' && validDate(originalDate)));
    return {
      accession, issuerCik, owners: [{cik:ownerCik, name}], url, form, filingDate, periodOfReport,
      dateOfOriginalSubmission: originalDate,
      transactions: transactions.map(({ date, code, change, after, balanceNoteIds = [] }) => {
        assert.match(code, /^[A-Z]$/);
        for (const id of balanceNoteIds) assert.match(id, /^F\d+$/);
        return { date, code, sharesAfter:after, securityTitle:security, directOrIndirect:basis,
          shares:Math.abs(change), acqDisp:change > 0 ? 'A' : 'D',
          footnoteRefs:{fields:{sharesOwnedFollowingTransaction:balanceNoteIds}} };
      })
    };
  });
  assert.equal(new Set(inputs.map(f => f.issuerCik)).size, 1);
  const replay = traceBalances(inputs, {asOf:through});
  // Avoid creating new neighbors by omission. Only emit pairs recorded in the full run.
  const keys = new Set();
  const cases = pairs.map(([prior, next, delta]) => {
    const check = replay.checks.find(c => c.previous.accession === prior && c.next.accession === next);
    assert(check && delta !== 0, 'Missing comparison ' + prior + ' / ' + next);
    assert.equal(check.delta, delta);
    keys.add(prior + '/' + next);
    return { name:check.owner.name, owner:check.owner.cik, previous:check.previous, next:check.next, delta };
  });
  assert.equal(keys.size, pairs.length);
  return {ticker, coverage:{from, through, loaded, missing, omitted, eligible, comparisons, excluded}, cases};
}
const data = sample.map(buildGroup);
const html = withMouse(read('trace-template.html'))
  .replace('/* TRACE */', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
assert.doesNotMatch(html, /\/Users\/|file:\/\/|SEC_USER_AGENT|localhost|127\.0\.0\.1/i);
if (process.argv.includes('--check')) {
  assert(read('../docs/trace.html') === html, 'Rebuild with node scripts/trace.mjs');
} else {
  mkdirSync(file('../docs/'), {recursive:true});
  writeFileSync(file('../docs/trace.html'), html);
}
