import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const local = name => new URL('../' + name, import.meta.url);
const html = readFileSync(local('docs/trace.html'), 'utf8');
const source = readFileSync(local('cases/trace.json'), 'utf8');
const evidence = JSON.parse(html.match(/id="evidence">([^<]+)<\/script>/)[1]);

test('trace exhibit rebuilds offline with no private paths, third-party requests or files', () => {
  execFileSync(process.execPath, [fileURLToPath(local('scripts/trace.mjs')), '--check']);
  assert.doesNotMatch(source + html, /\/Users\/|file:\/\/|SEC_USER_AGENT|localhost|127\.0\.0\.1|[\w.-]+@[\w.-]+\.[a-z]{2,}/i);
  assert.doesNotMatch(html, /<(?:link|iframe|img)\b|<script[^>]+\bsrc=|@import|\bfetch\(|url\(https?:/i);
  assert.match(html, /<html lang="en"/);
  assert.match(html, /id="lang"/);
  assert.match(html, /<svg data-mouse="idle"/);
});

test('the eight observed gaps retain both original filings, row math and coverage', () => {
  const {sample} = JSON.parse(source);
  assert.deepEqual(evidence.map(d => [d.ticker,d.cases.length]), [['RGTI',1],['QUBT',2],['IONQ',5]]);
  for (const {ticker,cases,coverage} of evidence) {
    const {filings,pairs,coverage:counts}=sample.find(s=>s.ticker===ticker);
    assert.deepEqual(coverage,counts);
    for (const [i,{previous:a,next:b,delta}] of cases.entries()) {
      assert.deepEqual([a.accession,b.accession,delta],pairs[i]);
      assert.equal(delta,b.rows[0].after-b.rows[0].change-a.rows.at(-1).after);
      for(const f of [a,b]){
        const raw=filings[f.accession];
        assert.equal(f.url,raw.url);
        assert.equal(f.filingDate,raw.filingDate);
        assert.deepEqual(f.rows.map(r=>[r.date,r.code,r.change,r.after,r.balanceNotes.map(n=>n.id)]),
          raw.transactions.map(r=>[r.date,r.code,r.change,r.after,r.balanceNoteIds??[]]));
      }
    }
  }
  const first=evidence[0].cases[0];
  assert.deepEqual([first.previous.closing,first.next.opening,first.delta],[34675,34674,-1]);
  const ionq=evidence[2];
  assert.equal(ionq.coverage.missing,1);
  assert.equal(ionq.coverage.omitted,8);
  assert.equal(ionq.cases.filter(c=>c.previous.filingDate>c.next.filingDate).length,2);
  assert.ok(ionq.cases.some(c=>c.next.originals?.[0].accession==='0001209191-22-049937'));
});
