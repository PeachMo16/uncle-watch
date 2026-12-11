// Project only public row coordinates from a local story report.
import { readFileSync, writeFileSync } from 'node:fs';
const source = JSON.parse(readFileSync(process.argv[2] ?? 'data/QUBT/story-2026-09-04.json', 'utf8'));
if (source.ticker !== 'QUBT' || source.to !== '2026-09-04' || !source.coverage.completeSupportedXml ||
    source.coverage.skippedFiles.length || source.coverage.history.sources.some(s => s.stale)) {
  throw new Error('Expected the complete supported QUBT snapshot for 2026-09-04.');
}
const slice = {
  ticker: 'QUBT', cik: '1758009', asOf: source.to, loadedForms: source.coverage.loadedXmlFilings,
  filings: source.events.map(({ date, eventDate, form, accession, items }) =>
    ({ filingDate: date, reportDate: eventDate, form, accessionNumber: accession, items: items.join(',') })),
  sales: source.sells.map(({ date, filingDate, accession, transactionIndex, shares, planStatus, url }) =>
    ({ date, filingDate, accession, transactionIndex, shares, planStatus, url })),
};
writeFileSync(new URL('../cases/003-calendar/evidence.json', import.meta.url), JSON.stringify(slice, null, 2) + '\n');
