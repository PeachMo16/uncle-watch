// Filing dates alone cannot establish intraday sequence or knowledge.
import { submissionRows } from './edgar.mjs';
import { validDate } from './history.mjs';
import { balanceNotes } from './parse.mjs';

export const ITEM_LABELS = {
  '1.01': 'material agreement', '1.02': 'agreement terminated', '1.03': 'bankruptcy or receivership',
  '1.04': 'mine safety', '1.05': 'material cybersecurity incident',
  '2.01': 'acquisition or disposition completed', '2.02': 'results of operations', '2.03': 'new debt obligation',
  '2.04': 'obligation accelerated', '2.05': 'exit or disposal costs', '2.06': 'material impairment',
  '3.01': 'listing notice (delisting or non-compliance)', '3.02': 'unregistered sale of equity', '3.03': 'holder rights modified',
  '4.01': 'auditor change', '4.02': 'non-reliance on prior financials (restatement)',
  '5.01': 'change in control', '5.02': 'officer, director or compensation update', '5.03': 'charter or bylaw amendment',
  '5.04': 'trading blackout (plan)', '5.05': 'code of ethics change', '5.06': 'shell status change',
  '5.07': 'shareholder vote', '5.08': 'shareholder nomination notice',
  '6.01': 'ABS informational', '6.02': 'ABS servicer change', '6.03': 'ABS credit enhancement', '6.04': 'ABS distribution failure', '6.05': 'ABS securities change',
  '7.01': 'Regulation FD disclosure', '8.01': 'other event',
};
const DAY = 86_400_000;
const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
const byDate = (a, b) => a.date.localeCompare(b.date) || String(a.accession ?? '').localeCompare(String(b.accession ?? ''));

export function eightKEvents(sub) {
  const recent = submissionRows(sub.filings.recent);
  const unique = new Map();
  for (const row of [...recent, ...(sub.filings.archiveRows ?? [])]) {
    if (!unique.has(row.accession)) unique.set(row.accession, row);
  }
  const events = [];
  for (const row of unique.values()) {
    if (!['8-K', '8-K/A'].includes(row.form) || !validDate(row.filingDate)) continue;
    const items = [...new Set(String(row.items ?? '').split(',').map(s => s.trim()).filter(s => s && s !== '9.01'))];
    const { accession, filingDate: date } = row;
    const url = /^\d{10}-\d{2}-\d{6}$/.test(accession) && /^\d+$/.test(sub.cik)
      ? 'https://www.sec.gov/Archives/edgar/data/' + sub.cik + '/' + accession.replaceAll('-', '') + '/' + accession + '-index.html' : null;
    events.push({ date, accession, url, form: row.form, eventDate: validDate(row.reportDate) ? row.reportDate : null,
      items, labels: items.map(i => ITEM_LABELS[i] ?? 'item ' + i) });
  }
  return events.sort(byDate);
}

// Work directly on resolved filings. Joint reporting owners share one row,
// and missing prices do not remove a sale from the time line.
export function storySales(filings) {
  return filings.flatMap(f => f.transactions.flatMap((row, transactionIndex) => row.code !== 'S' ? [] : [{
    date: row.date, insider: f.owners.map(o => o.name).join(' / ') || 'Unknown owner',
    owners: f.owners.map(o => o.cik), shares: row.shares, price: row.price, sharesAfter: row.sharesAfter,
    securityTitle: row.securityTitle, directOrIndirect: row.directOrIndirect,
    accession: f.accession, url: f.url, transactionIndex, filingDate: f.filingDate,
    planStatus: f.planStatus, balanceNotes: balanceNotes(row, f),
  }]));
}

// Use the same filing calendar for real sales and hypothetical start dates.
// events are sorted by filing date. An amendment or exhibit alone cannot
// replace the next original filing, and all ties on that day stay together.
export function filingCalendar(events, window) {
  const originals = events.filter(e => e.form === '8-K' && e.items.length);
  function match(date) {
    const sameDay = originals.filter(e => e.date === date);
    const next = originals.find(e => e.date > date && days(date, e.date) <= window);
    const nextDay = next ? originals.filter(e => e.date === next.date) : [];
    return { sameDay, nextDay, daysToNext: next ? days(date, next.date) : null };
  }
  return { originals, match };
}

export function buildStory(sub, sales, { asOf, lookbackDays = 548, window = 30 } = {}) {
  for (const n of [window, lookbackDays]) {
    if (!Number.isSafeInteger(n) || n < 1 || n > 36500) throw new Error('invalid story interval');
  }
  if (!validDate(asOf)) throw new Error('a real story cutoff is required');
  const from = new Date(Date.parse(asOf) - (lookbackDays - 1) * DAY).toISOString().slice(0, 10);
  const events = eightKEvents(sub).filter(e => e.date >= from && e.date <= asOf);
  const { originals, match } = filingCalendar(events, window);
  const excluded = { invalidDates: 0, outsidePeriod: 0, planIndicated: 0, unknownPlan: 0 };
  const sells = [];
  for (const s of sales) {
    if (!validDate(s.date) || !validDate(s.filingDate)) { excluded.invalidDates++; continue; }
    if (s.date < from || s.date > asOf || s.filingDate > asOf) { excluded.outsidePeriod++; continue; }
    if (s.planStatus === '10b5-1 indicated') { excluded.planIndicated++; continue; }
    if (s.planStatus !== 'no 10b5-1 indication') { excluded.unknownPlan++; continue; }
    const result = match(s.date);
    const next = result.nextDay[0];
    sells.push({ ...s, ...result,
      fullWindow: days(s.date, asOf) >= window,
      publicByNext: next ? (s.filingDate === next.date ? 'same day, order unknown'
        : s.filingDate < next.date ? 'filed earlier' : 'filed later') : null });
  }
  sells.sort(byDate);
  // Compare only days that have the entire forward interval in the period.
  const complete = sells.filter(s => s.fullWindow);
  const matched = complete.filter(s => s.nextDay.length);
  const distinctDates = rows => new Set(rows.map(r => r.date)).size;
  const eligibleDays = Math.max(0, lookbackDays - window);
  const covered = new Set();
  for (const e of originals) {
    const index = days(from, e.date);
    for (let d = Math.max(0, index - window); d < Math.min(index, eligibleDays); d++) covered.add(d);
  }
  return { from, to: asOf, window, events, sells, excluded,
    summary: { sameDayRows: sells.filter(s => s.sameDay.length).length,
      completeWindowRows: complete.length, followedByFiling: matched.length,
      fullSaleDays: distinctDates(complete), matchedSaleDays: distinctDates(matched),
      distinctNextDates: distinctDates(matched.flatMap(s => s.nextDay)),
      shortWindowRows: sells.length - complete.length, coveredDays: covered.size, eligibleDays,
      baselineShare: eligibleDays ? covered.size / eligibleDays : null } };
}
