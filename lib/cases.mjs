import { readFileSync } from 'node:fs';
import { reconcileFile, renderAudit } from './reconcile.mjs';
import { buildStory } from './story.mjs';
const ids = new Map([['1', '001-zero-balance'], ['2', '002-fagenson'], ['3', '003-calendar'], ['4', '004-footnotes']]);
const fmt = x => x.toLocaleString('en-US');

export function readCase(id) {
  if (!ids.has(id)) throw new Error('choose case 1, 2, 3 or 4');
  const data = JSON.parse(readFileSync(new URL('../cases/' + ids.get(id) + '/evidence.json', import.meta.url), 'utf8'));
  if (id === '4') return { caseId: ids.get(id), ...reconcileFile(data) };
  if (id !== '3') return data;
  const recent = Object.fromEntries(Object.keys(data.filings[0]).map(k => [k, data.filings.map(r => r[k])]));
  const sub = { cik: data.cik, filings: { recent } };
  const result = buildStory(sub, data.sales, { asOf: data.asOf });
  // Only included records are shipped in this case, so exclusion counts are unavailable.
  delete result.excluded;
  return { ticker: data.ticker, loadedForms: data.loadedForms, ...result };
}

export function caseText(d) {
  if (d.caseId === '004-footnotes') return renderAudit(d);
  if (d.summary) {
    const s = d.summary;
    return [
      'QUBT / 03    Is a filing after a sale unusual?',
      d.from + ' to ' + d.to + '   ·   ' + d.loadedForms + ' Form 4 and 4/A documents in the source scan',
      s.followedByFiling + '/' + s.completeWindowRows + ' sale rows had a qualifying 8-K in the next ' + d.window + ' days.',
      s.matchedSaleDays + '/' + s.fullSaleDays + ' unique sale dates   →   just ' + s.distinctNextDates + ' distinct next filing dates.',
      s.coveredDays + '/' + s.eligibleDays + ' calendar days (' + (s.baselineShare * 100).toFixed(1) + '%) also had one.',
      'Overlapping windows share events. Calendar days include weekends. This cannot establish intent.',
      'Run uncle case 3 --json for row coordinates and SEC links.'
    ].join('\n');
  }
  if (d.sale) {
    const s = d.sale, options = d.remainingOptions;
    return [
      'QUBT / 01    The balance reads zero. What did it leave out?',
      d.name + '  ·  filed ' + s.filingDate,
      s.date + '   sold ' + fmt(s.shares) + ' shares   →   reported common balance ' + s.commonSharesAfter,
      options.footnoteId + ' on that balance    options covering ' + fmt(options.underlyingSharesPerFootnote) + ' shares excluded',
      'Open question    ' + options.unresolved,
      s.url
    ].join('\n');
  }
  const sold = rows => rows.reduce((n,r) => n + r.shares, 0);
  return [
    'QUBT / 02    The note ends on September 12. Why is there another sale?',
    d.purchase.holder,
    ...d.sales.map(s => s.date + '   sold ' + fmt(s.shares).padStart(6) + '   →   reported balance ' + fmt(s.reportedCommonSharesAfter)),
    'F1 says 100,000 shares by Sep 12. The rows sum to ' + fmt(sold(d.sales.filter(s => s.date <= '2025-09-12'))) +
      ' by then, and ' + fmt(sold(d.sales)) + ' including Sep 15.',
    'The filing leaves that date discrepancy unresolved.',
    d.sources.find(s => s.accession === '0001213900-25-088596').url
  ].join('\n');
}
