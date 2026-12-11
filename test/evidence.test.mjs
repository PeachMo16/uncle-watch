import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFiling, aggregateInsiders } from '../lib/parse.mjs';
import { buildPersonalHistory } from '../lib/history.mjs';

// Synthetic zero-common-balance example: remaining options live in a footnote.
const xml = `<ownershipDocument>
 <periodOfReport>2025-06-09</periodOfReport>
 <issuer><issuerCik>7</issuerCik><issuerName>Example</issuerName><issuerTradingSymbol>EX</issuerTradingSymbol></issuer>
 <reportingOwner><rptOwnerCik>42</rptOwnerCik><rptOwnerName>EXAMPLE PERSON</rptOwnerName></reportingOwner>
 <nonDerivativeTransaction>
  <securityTitle><value>Common Stock</value></securityTitle>
  <transactionDate><value>2025-06-09</value></transactionDate>
  <transactionCoding><transactionCode>S</transactionCode></transactionCoding>
  <transactionAmounts><transactionShares><value>100</value></transactionShares>
   <transactionPricePerShare><value>12</value><footnoteId id='P'/></transactionPricePerShare></transactionAmounts>
  <postTransactionAmounts><sharesOwnedFollowingTransaction><value>0</value><footnoteId id="F2" /></sharesOwnedFollowingTransaction></postTransactionAmounts>
  <ownershipNature><directOrIndirectOwnership><value>D</value></directOrIndirectOwnership></ownershipNature>
 </nonDerivativeTransaction>
 <nonDerivativeHolding><securityTitle><value>Preferred Stock</value></securityTitle>
  <postTransactionAmounts><sharesOwnedFollowingTransaction><value>15</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
 </nonDerivativeHolding>
 <derivativeTransaction><securityTitle><value>Stock Option</value></securityTitle>
  <transactionDate><value>2025-01-01</value></transactionDate><transactionCoding><transactionCode>A</transactionCode></transactionCoding>
  <conversionOrExercisePrice><value>2</value></conversionOrExercisePrice>
  <transactionAmounts><transactionShares><value>400</value></transactionShares><transactionPricePerShare><value>0</value></transactionPricePerShare></transactionAmounts>
  <exerciseDate><footnoteId id="V"/></exerciseDate><expirationDate><value>2030-01-01</value></expirationDate>
  <underlyingSecurity><underlyingSecurityTitle><value>Common Stock</value></underlyingSecurityTitle><underlyingSecurityShares><value>400</value></underlyingSecurityShares></underlyingSecurity>
  <postTransactionAmounts><sharesOwnedFollowingTransaction><value>400</value></sharesOwnedFollowingTransaction></postTransactionAmounts>
 </derivativeTransaction>
 <derivativeHolding><securityTitle><value>Warrant</value></securityTitle><conversionOrExercisePrice><value>0</value></conversionOrExercisePrice></derivativeHolding>
 <footnotes><footnote id="F2">Common stock excludes 400 shares underlying vested options. A &amp; B&#39;s rights &lt;remain&gt;.</footnote>
  <footnote id='P'>Weighted average.</footnote><footnote id="V">Subject to continuing service.</footnote></footnotes>
 <remarks>Read both tables.</remarks>
</ownershipDocument>`;
const parse = (extra = {}) => parseFiling(xml, { form: '4', accession: 'a', filingDate: '2025-06-11', ...extra });

test('zero common balance retains the specific footnote attached to that balance', () => {
 const f = parse(), row = f.transactions[0];
 assert.equal(row.sharesAfter, 0);
 assert.deepEqual(aggregateInsiders([f])[0].events[0].balanceNotes, [f.footnotes.find(n => n.id === 'F2')]);
 assert.deepEqual(row.footnoteRefs.fields.sharesOwnedFollowingTransaction, ['F2']);
 assert.deepEqual(row.footnoteRefs.fields.transactionPricePerShare, ['P']);
 assert.deepEqual(row.footnoteRefs.all, ['P', 'F2']);
 assert.equal(f.footnotes.find(n => n.id === 'F2').text, "Common stock excludes 400 shares underlying vested options. A & B's rights <remain>.");
 assert.equal(aggregateInsiders([f])[0].events[0].footnoteRefs.fields.sharesOwnedFollowingTransaction[0], 'F2');
});

test('derivative and standalone holdings stay separate from scored sale rows, preserving zero versus missing', () => {
 const f = parse();
 assert.equal(f.transactions.length, 1);
 assert.equal(f.holdings[0].sharesAfter, 15);
 assert.equal(f.derivativeTransactions[0].underlyingShares, 400);
 assert.equal(f.derivativeTransactions[0].price, 0);
 assert.equal(f.derivativeTransactions[0].exerciseDate, null);
 assert.deepEqual(f.derivativeTransactions[0].footnoteRefs.fields.exerciseDate, ['V']);
 assert.equal(f.derivativeHoldings[0].exercisePrice, 0);
 assert.equal(f.derivativeHoldings[0].sharesAfter, null);
 assert.equal(f.remarks, 'Read both tables.');
 assert.equal(aggregateInsiders([f])[0].events.length, 1);
});

test('personal history retains source context without importing a later amendment or counting options as sales', () => {
 const original = parse();
 const future = { ...parse({ form: '4/A', accession: 'fix', filingDate: '2025-07-01' }),
  dateOfOriginalSubmission: '2025-06-11', footnotes: [{ id: 'F2', text: 'Future correction.' }] };
 const early = buildPersonalHistory([original, future], '42', { asOf: '2025-06-11' });
 const c = early.companies[0];
 assert.equal(c.lifetime.saleTransactions, 1);
 assert.equal(c.filings.length, 1);
 assert.equal(c.filings[0].footnotes[0].text, original.footnotes[0].text);
 assert.equal(c.filings[0].derivativeTransactions[0].underlyingShares, 400);
 assert.equal(c.events[0].footnoteRefs.fields.sharesOwnedFollowingTransaction[0], 'F2');
 const later = buildPersonalHistory([original, future], '42', { asOf: '2025-07-01' });
 assert.equal(later.companies[0].filings[0].footnotes[0].text, 'Future correction.');
});
