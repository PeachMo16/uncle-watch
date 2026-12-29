// Check arithmetical identities only. An absent or partial note never implies zero.
import { validDate } from './history.mjs';

function expect(test, message) {
  if (!test) throw new Error('reconcile: ' + message);
}
const validCount = v => Number.isSafeInteger(v) && v >= 0;
function sum(values) {
  const total = values.reduce((a, b) => a + b, 0);
  expect(validCount(total), 'share sum exceeds safe integer range');
  return total;
}

function compare(total, value, reason) {
  if (reason) return { state: 'skip', sum: null, gap: null, reason };
  return { state: total === value ? 'match' : 'gap', sum: value, gap: total - value };
}

function footnote(row) {
  const { total, basis, parts, note } = row;
  expect(validCount(total) || total === null, 'expected a whole share count or null');
  expect(note === null || validCount(note) && note > 0, 'expected a positive note number or null');
  expect(['complete', 'partial', 'overlap', 'unavailable'].includes(basis), 'declare the note basis');
  if (parts !== undefined) {
    expect(parts && typeof parts === 'object' && !Array.isArray(parts), 'expected named components');
    for (const [key, n] of Object.entries(parts)) {
      expect(/^[a-z][a-z0-9_-]*$/i.test(key) && validCount(n), 'invalid share component');
    }
  }
  if (basis !== 'complete') return compare(total, null, basis);
  expect(note !== null && parts && Object.keys(parts).length, 'complete notes need a number and components');
  if (total === null) return compare(total, null, 'unavailable');
  return compare(total, sum(Object.values(parts)));
}

export function reconcile(snapshot) {
  const { ticker, filed, asOf, form, url, rows, group, outstanding } = snapshot;
  expect(/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(ticker ?? ''), 'invalid ticker');
  expect(validDate(filed) && validDate(asOf), 'invalid filing or ownership date');
  expect(typeof form === 'string' && /^[A-Z0-9 /-]+$/.test(form), 'invalid form');
  expect(/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/[\w.-]+\.html?$/.test(url), 'use a direct SEC HTML link');
  if (outstanding) expect(validDate(outstanding.date) && validCount(outstanding.shares), 'invalid denominator');
  expect(Array.isArray(rows) && rows.length, 'no ownership rows');
  const names = new Set();
  const checked = rows.map(row => {
    const name = row.name;
    expect(typeof name === 'string' && name.trim() && !/[\x00-\x1f]/.test(name), 'invalid name');
    const id = name.trim().toLowerCase();
    expect(!names.has(id), 'duplicate name ' + name);
    names.add(id);
    return { ...row, check: footnote(row) };
  });
  expect(group && validCount(group.count) && group.count > 0, 'missing group size');
  expect(['sum', 'overlap', 'unknown'].includes(group.rollup), 'declare whether the group is additive');
  const groupNote = footnote(group);
  const numeric = rows.filter(r => r.total !== null);
  const numericSubtotal = sum(numeric.map(r => r.total));
  const reason = group.rollup !== 'sum' ? group.rollup : group.count !== rows.length ? 'coverage' :
    numeric.length !== rows.length || group.total === null ? 'unavailable' : null;
  const rollup = compare(group.total, numericSubtotal, reason);
  return { ...snapshot, rows: checked, group: { ...group, check: groupNote, rollupCheck: rollup,
    numericSubtotal, numericCount: numeric.length } };
}

export function reconcileFile(data) {
  expect(Array.isArray(data?.snapshots) && data.snapshots.length, 'expected snapshots[]');
  const seen = new Set();
  const snapshots = data.snapshots.map(s => {
    const result = reconcile(s);
    expect(!seen.has(s.url), 'duplicate filing');
    seen.add(s.url);
    return result;
  });
  return { snapshots, context: data.context };
}

const fmt = x => x == null ? '—' : x.toLocaleString('en-US');
function describe(label, total, check) {
  if (check.state === 'skip') return label + '   ·   skipped (' + check.reason + ')';
  return label + '   ' + fmt(total) + ' − ' + fmt(check.sum) + ' = ' + fmt(check.gap) +
    (check.gap === 0 ? '' : '   ← check source');
}

export function renderAudit({ snapshots }) {
  return snapshots.map(s => {
    const g = s.group;
    return [
      s.ticker + '   ' + s.form + '   filed ' + s.filed + '   ownership date ' + s.asOf,
      ...s.rows.map(r => describe(r.name + (r.note ? ' (' + r.note + ')' : ''), r.total, r.check)),
      describe('Group vs members', g.total, g.rollupCheck) +
        '   [' + g.numericCount + '/' + g.count + ' numeric rows, subtotal ' + fmt(g.numericSubtotal) + ']',
      describe('Group vs note' + (g.note ? ' (' + g.note + ')' : ''), g.total, g.check),
      s.url
    ].join('\n');
  }).join('\n\n') + '\nA difference is a reading prompt. Actual holdings remain unverified.';
}
