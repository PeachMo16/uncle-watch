import { readCase } from './cases.mjs';
import { filingCalendar } from './story.mjs';

const DAY = 86_400_000;
const signed = n => (n > 0 ? '+' : '') + n + 'd';

export function parallelCase(offsets = [-7, 0, 7]) {
  const { ticker, from, to, window, sells, events, summary } = readCase('3');
  const span = (Date.parse(to) - Date.parse(from)) / DAY;
  if (!Array.isArray(offsets) || !offsets.length ||
      !offsets.every(n => Number.isSafeInteger(n) && Math.abs(n) <= span)) {
    throw new Error('--offsets must be whole calendar days from -' + span + ' to +' + span);
  }

  const { match } = filingCalendar(events, window);
  const latestStart = Date.parse(to) - window * DAY;
  // Shift only the start of the question. Never move, re-file or infer the
  // publication order of a Form 4 on a counterfactual timeline.
  const scenarios = [...new Set([0, ...offsets])].sort((a, b) => a - b).map(offset => {
    const rows = sells.map(({ date, accession, transactionIndex, url }) => {
      const start = Date.parse(date) + offset * DAY;
      const shiftedDate = new Date(start).toISOString().slice(0, 10);
      const eligible = shiftedDate >= from && start <= latestStart;
      const result = eligible ? match(shiftedDate) : { sameDay: [], nextDay: [], daysToNext: null };
      return { date, accession, transactionIndex, url, shiftedDate, eligible,
        nextDate: result.nextDay[0]?.date ?? null, ...result };
    });
    const matched = rows.filter(r => r.nextDate);
    return { offset, matchedRows: matched.length, eligibleRows: rows.filter(r => r.eligible).length,
      distinctNextDates: new Set(matched.map(r => r.nextDate)).size, rows };
  });
  return { ticker, from, to, window, totalRows: sells.length,
    coveredDays: summary.coveredDays, eligibleDays: summary.eligibleDays,
    caveat: 'Counterfactual stress test on calendar days, including weekends and holidays.\n' +
      'No trading calendar or significance test. Timing cannot establish knowledge or intent.',
    scenarios };
}

export function parallelText({ ticker, from, to, window, scenarios, totalRows, coveredDays, eligibleDays, caveat }) {
  const actual = scenarios.find(s => s.offset === 0);
  const lines = [
    ticker + ' / 03    What if the same ' + totalRows + ' sales moved together?',
    from + ' to ' + to + '   ·   fixed 8-K filing dates   ·   look ahead 1–' + window + ' days',
    '',
    '  Shift   Sale rows in date order    Matches    Distinct next 8-K dates',
  ];
  for (const s of scenarios) {
    const strip = s.rows.map(r => !r.eligible ? '×' : r.nextDate ? '●' : '·').join('');
    const ratio = s.eligibleRows ? s.matchedRows + '/' + s.eligibleRows : 'n/a';
    lines.push('  ' + signed(s.offset).padStart(5) + '   ' + strip.padEnd(27) + ratio.padEnd(11) +
      (s.eligibleRows ? s.distinctNextDates : 'n/a') + (s.offset === 0 ? '   ← actual' : ''));
  }
  lines.push('  ● match   · no match   × incomplete or outside the sample, excluded');
  const changes = [];
  for (const s of scenarios) {
    const flips = s.rows.filter((r, i) => r.eligible && actual.rows[i].eligible &&
      Boolean(r.nextDate) !== Boolean(actual.rows[i].nextDate));
    if (!flips.length) continue;
    const gained = flips.filter(r => r.nextDate).length;
    const example = flips[0];
    changes.push('  ' + signed(s.offset).padStart(5) + '   ' + gained + ' gained, ' + (flips.length - gained) +
      ' lost   e.g. ' + example.date + ' → ' + example.shiftedDate +
      (example.nextDate ? '   now a match' : '   now a miss'));
  }
  if (changes.length) lines.push('', 'Changes vs actual among rows with both windows complete', ...changes);
  lines.push('', coveredDays + '/' + eligibleDays + ' possible calendar starts also had a qualifying 8-K.', caveat);
  return lines.join('\n');
}
