// Rebuild the case's public fact sheet from retained, dated SEC ownership XMLs.
// No network, model calls, scoring changes, or automatic research acceptance.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { parseFiling } from '../lib/parse.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'data/people/1206290');
const history = JSON.parse(readFileSync(join(dir, 'history-2025-06-11.json'), 'utf8'));
assert.equal(history.asOf, '2025-06-11');
assert.equal(history.ownerCik, '1206290');
assert.equal(history.coverage.loadedXmlFilings, 23);
assert.equal(history.coverage.completeSupportedXml, true);
const sources = [], filings = [];
for (const company of history.companies) for (const s of company.filings) {
  const xml = readFileSync(join(dir, 'form4', `${s.filingDate}_${s.accession}.xml`), 'utf8');
  const f = parseFiling(xml, s);
  assert.equal(f.issuerCik, company.issuerCik);
  assert.ok(f.owners.some(o => o.cik === history.ownerCik));
  const source = { id: s.accession, filingDate: s.filingDate, acceptanceDateTime: s.acceptanceDateTime,
    form: s.form, issuerCik: f.issuerCik, issuerName: f.issuerName, symbol: f.issuerSymbol,
    url: s.url, sha256: createHash('sha256').update(xml).digest('hex'),
    commonTransactionRows: f.transactions.length, derivativeTransactionRows: f.derivativeTransactions.length };
  sources.push(source); filings.push({ ...f, source });
}
const focus = filings.find(f => f.accession === '0001213900-25-053554');
const sale = focus.transactions.find(t => t.code === 'S');
const exercises = focus.transactions.filter(t => t.code === 'M');
assert.equal(sale.shares, 200986); assert.equal(sale.price, 14.18); assert.equal(sale.sharesAfter, 0);
assert.deepEqual(sale.footnoteRefs.fields.sharesOwnedFollowingTransaction, ['F2']);
assert.equal(exercises.reduce((sum,t) => sum + t.shares, 0), sale.shares);
const quote = 'does not include 400,000 shares of Common Stock issuable upon exercise of vested options';
assert.ok(focus.footnotes.find(n => n.id === 'F2').text.includes(quote));
assert.ok(focus.footnotes.find(n => n.id === 'F1').text.includes('"net exercise"'));
const grants = filings.filter(f => f.issuerCik === '1758009').flatMap(f => f.derivativeTransactions
  .filter(t => t.code === 'A').map(t => ({ date: t.date, shares: t.shares, exercisePrice: t.exercisePrice,
    accession: f.accession, filingDate: f.filingDate, url: f.source.url })));
assert.equal(grants.reduce((sum,g) => sum + g.shares, 0), 650000);
const companies = history.companies.map(c => ({ cik: c.issuerCik, name: c.name, symbol: c.symbol,
  firstFiling: c.firstFiling, lastFiling: c.lastFiling, saleRows: c.lifetime.saleTransactions,
  saleDays: new Set(c.events.filter(e => e.code === 'S').map(e => e.date)).size,
  saleShares: c.events.filter(e => e.code === 'S').reduce((sum,e) => sum + e.shares, 0),
  sources: sources.filter(s => s.issuerCik === c.issuerCik).map(s => s.id) }));
assert.deepEqual(companies.map(c => c.sources.length), [7,9,7]);
const result = { version: 1, caseId: '001-zero-balance', ownerCik: history.ownerCik, name: history.name,
  asOf: history.asOf, observedOn: '2026-09-04',
  review: { author: 'Codex', status: 'author-checked; independent review pending',
    scope: 'Dated public filing facts and arithmetic; no finding about motive, returns or current holdings.' },
  sale: { date: sale.date, filingDate: focus.filingDate, shares: sale.shares, price: sale.price,
    grossProceeds: Math.round(sale.shares * sale.price * 100) / 100, commonSharesAfter: sale.sharesAfter,
    accession: focus.accession, url: focus.source.url },
  exercise: { date: exercises[0].date, sharesReceived: sale.shares, optionUnderlyingSharesExercisedPerFootnote: 250000,
    method: 'net exercise', basis: 'F1 explicitly identifies the 100000 and 150000 underlying-share tranches; not reconstructed from derivative-row quantities.' },
  remainingOptions: { underlyingSharesPerFootnote: 400000, vestingDescriptionPerFootnote: 'vested',
    footnoteId: 'F2', quote, source: focus.accession,
    unresolved: 'The February 2025 grant schedule has vesting after June 3; the June footnote calls all 400000 vested. This case does not reconcile acceleration, amendments or drafting differences.' },
  grants, companies, sources,
  coverage: { loaded: 23, eligible: 23, advertisedOlderIndexes: 0, failures: 0, unsupported: 0, omittedByLimit: 0,
    scope: 'Ownership XMLs advertised in the retained SEC owner index on or before 2025-06-11. This is a current retrieval of dated documents, not a contemporaneous archive or an entire career.' },
};
const out = resolve(process.argv[2] ?? join(root, 'cases/001-zero-balance/evidence.json'));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(`Case 001: ${sources.length} filing hashes; ${grants.length} grants; $${result.sale.grossProceeds}; ${out}`);
