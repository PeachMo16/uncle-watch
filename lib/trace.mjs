import { validDate, coverageIssues } from './history.mjs';
import { balanceNotes } from './parse.mjs';

const normalize = s => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
const source = f => ({ ...(f.originals ? {originals:f.originals} : {}), accession: f.accession, filingDate: f.filingDate, form: f.form, url: f.url });
const id = value => /^[0-9]+$/.test(value) ? String(value).replace(/^0+/, '') : '';
const scope = 'Observed Form 4 direct holdings only. Missing filings, transfers, splits, amendments or changes in reporting scope can explain a gap. Read both sources.';

// Infer the first opening only when the whole Table I sequence is coherent.
// Keep an unusable report in the timeline. Never jump over it to manufacture a pair.
function inspect(f) {
  if (f.unresolved) return 'partial or ambiguous amendment';
  const rows = f.transactions;
  if (f.owners.length !== 1) return 'joint or unidentified owner';
  if (!rows.length || f.holdings?.length) return 'empty or mixed Table I';
  if (validDate(f.periodOfReport) && rows.some(t => validDate(t.date) && t.date < f.periodOfReport))
    return 'transaction predates reported period';
  if (rows.some(t => t.directOrIndirect !== 'D' || t.natureOfOwnership)) return 'unclear or indirect ownership';
  const title = normalize(rows[0].securityTitle);
  if (!title || rows.some(t => normalize(t.securityTitle) !== title)) return 'missing or mixed security title';
  let opening, closing, previous;
  const evidence = [];
  for (const [index, t] of rows.entries()) {
    if (!validDate(t.date) || t.date > f.filingDate || t.date < previous) return 'ambiguous transaction chronology';
    if (!Number.isSafeInteger(t.shares) || t.shares <= 0 || !['A','D'].includes(t.acqDisp) ||
        !Number.isSafeInteger(t.sharesAfter) || t.sharesAfter < 0) return 'unsupported quantity or direction';
    const change = t.acqDisp === 'A' ? t.shares : -t.shares;
    const before = t.sharesAfter - change;
    if (before < 0 || !Number.isSafeInteger(before) || (index && before !== closing)) return 'within-filing balances do not chain';
    opening ??= before;
    closing = t.sharesAfter;
    previous = t.date;
    evidence.push({ row: index + 1, date: t.date, code: t.code, change, after: closing, balanceNotes: balanceNotes(t, f) });
  }
  return { ...source(f), title: rows[0].securityTitle, opening, closing, rows: evidence };
}

// An amendment can restate just one of several trades. Only substitute a
// uniquely identified, fully repeated row sequence. Otherwise keep a barrier
// across every candidate transaction date and show all sources for review.
function resolveVersions(filings) {
  const identity = f => id(f.issuerCik) + '/' + f.owners.map(o => id(o.cik)).sort().join('+');
  const signature = f => JSON.stringify(f.transactions.map(t =>
    [t.date, normalize(t.securityTitle), t.code, t.acqDisp, t.shares, t.directOrIndirect]));
  const groups = new Map();
  for (const f of filings) {
    const key = identity(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  const result = [];
  for (const group of groups.values()) {
    const originals = group.filter(f => f.form === '4');
    const amendments = group.filter(f => f.form === '4/A');
    const affected = new Set();
    const matches = amendments.map(a => {
      const candidates = originals.filter(f => validDate(a.dateOfOriginalSubmission)
        ? f.filingDate === a.dateOfOriginalSubmission : f.periodOfReport === a.periodOfReport);
      for (const f of candidates) affected.add(f);
      return { a, candidates };
    });
    result.push(...originals.filter(f => !affected.has(f)));
    for (const { a, candidates } of matches) {
      const original = candidates[0];
      const complete = candidates.length === 1 && matches.filter(m => m.candidates.includes(original)).length === 1 &&
        a.dateOfOriginalSubmission === original.filingDate && original.filingDate <= a.filingDate &&
        a.periodOfReport === original.periodOfReport && !original.holdings?.length && signature(original) === signature(a);
      result.push({ ...a, unresolved: !complete, originals: candidates.map(source),
        originalDates: candidates.flatMap(f => [f.periodOfReport, ...f.transactions.map(t => t.date)]) });
    }
  }
  return result;
}

export function traceBalances(input, { asOf = new Date().toISOString().slice(0,10), coverage } = {}) {
  if (!validDate(asOf)) throw new Error('invalid trace cutoff');
  const eligible = input.filter(f => ['4','4/A'].includes(f.form) && validDate(f.filingDate) && f.filingDate <= asOf);
  const filings = resolveVersions(eligible);
  const groups = new Map(), checks = [], skipped = [];
  for (const f of filings) {
    const issuer = id(f.issuerCik), owners = [...new Set(f.owners.map(o => id(o.cik)).filter(Boolean))];
    if (!issuer || !owners.length) {
      skipped.push({ ...source(f), reason: 'missing issuer or owner identifier' });
      continue;
    }
    const record = inspect(f);
    const dates = f.transactions.map(t => t.date).filter(validDate);
    if (typeof record === 'string') dates.push(...[f.periodOfReport, ...(f.originalDates ?? [])].filter(validDate));
    dates.sort();
    const start = dates[0] ?? (validDate(f.periodOfReport) ? f.periodOfReport : f.filingDate);
    const end = dates.at(-1) ?? start;
    if (typeof record === 'string') skipped.push({ ...source(f), reason: record });
    for (const owner of owners) {
      const key = issuer + '/' + owner;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ f, start, end, record });
    }
  }
  for (const group of groups.values()) {
    group.sort((a,b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    let previous, latestEnd = '';
    for (let i = 0; i < group.length; i++) {
      const { f, start, end, record } = group[i];
      const overlap = start <= latestEnd || group[i+1]?.start <= end;
      if (typeof record === 'string' || overlap) {
        if (overlap && typeof record !== 'string') skipped.push({ ...source(f), reason: 'overlapping transaction dates' });
        previous = null;
      } else if (previous && normalize(record.title) === normalize(previous.title)) {
        const delta = record.opening - previous.closing;
        const from = previous.rows.at(-1).date;
        const through = [record.filingDate, previous.filingDate].sort().at(-1);
        const issues = coverageIssues(coverage, from, through);
        if (record.filingDate < previous.filingDate) issues.push('filing order differs from transaction order');
        checks.push({ issuerCik: id(f.issuerCik), owner: { cik: id(f.owners[0].cik), name: f.owners[0].name },
          previous, next: record, delta, coverageIssues: issues });
        previous = record;
      } else {
        if (previous) skipped.push({ ...source(f), reason: 'security title changed since prior filing' });
        previous = record;
      }
      if (end > latestEnd) latestEnd = end;
    }
  }
  checks.sort((a,b) => b.next.rows[0].date.localeCompare(a.next.rows[0].date));
  return { asOf, scope, filings: filings.length, sourceFilings: eligible.length, superseded: filings.filter(f => f.originals && !f.unresolved).length, comparisons: checks.length,
    gaps: checks.filter(c => c.delta !== 0).length, checks, skipped };
}

export function traceText(report) {
  const lines = [report.comparisons + ' comparisons · ' + report.gaps + ' gaps to review · ' + report.skipped.length + ' exclusions',
    report.scope];
  for (const { owner, previous, next, delta, coverageIssues: issues } of report.checks) {
    if (!delta) continue;
    const row = next.rows[0];
    lines.push('', owner.name + ' · ' + next.title + ' · gap ' + (delta > 0 ? '+' : '') + delta,
      '  ' + previous.rows.at(-1).date + ' (filed ' + previous.filingDate + ') · prior close ' + previous.closing + ' · ' + previous.url,
      '  ' + row.date + ' (filed ' + next.filingDate + ') · opening ' + row.after + ' − (' + row.change + ') = ' + next.opening + ' · ' + next.url);
    for (const r of [previous.rows.at(-1), row])
      for (const n of r.balanceNotes) lines.push('  [' + n.id + '] ' + (n.text ?? 'read filing'));
    for (const issue of issues) lines.push('  ⚠ ' + issue);
  }
  return lines.join('\n');
}
