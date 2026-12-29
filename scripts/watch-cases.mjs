// Read-only review queue. A filing is a lead, never an automatic correction.
import { getSubmissions, submissionRows, normalizeCik } from '../lib/edgar.mjs';
import { validDate } from '../lib/history.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const targets = [
  ['QUBT', '1758009', '2026-04-30'],
  ['IONQ', '1824920', '2026-04-30'],
  ['RGTI', '1838359', '2026-04-24']
];
const proxy = /^(?:(?:PRE |DEF |PRER|DEFR|DEFA)14A|10-K)(?:\/A)?$/;
const follow = /^(?:3|4|5|8-K|10-Q)(?:\/A)?$/;
export function queue(sub, [ticker, cik, since]) {
  if (normalizeCik(sub.cik) !== cik) throw new Error(ticker + ' CIK mismatch');
  const rows = submissionRows(sub.filings.recent);
  if (!rows.length || rows.some(r => !validDate(r.filingDate) || !/^\d{10}-\d{2}-\d{6}$/.test(r.accession))) {
    throw new Error(ticker + ' incomplete index metadata');
  }
  const entries = new Map();
  for (const r of rows) {
    if (r.filingDate <= since || !(proxy.test(r.form) || (ticker === 'QUBT' && follow.test(r.form)))) continue;
    const url = 'https://www.sec.gov/Archives/edgar/data/' + cik + '/' + r.accession.replaceAll('-', '') + '/' + r.accession + '-index.html';
    entries.set(r.accession, { date: r.filingDate, form: r.form, url, accession: r.accession });
  }
  return { ticker, since, latest: rows.map(r => r.filingDate).sort().at(-1),
    truncated: rows.every(r => r.filingDate > since), entries: [...entries.values()].sort((a,b) => b.date.localeCompare(a.date)) };
}

async function main() {
  const [, , option, dir] = process.argv;
  if (option && (option !== '--offline' || !dir)) throw new Error('usage: node scripts/watch-cases.mjs [--offline folder]');
  console.log('# Revisit the footnotes\n\n' + (dir ? 'Local snapshots' : 'EDGAR recent indexes') +
    ' · Documents after each case cutoff. Previously listed documents stay here for review.\n');
  let incomplete = false;
  for (const target of targets) {
    const [ticker, cik] = target;
    try {
      const sub = dir ? JSON.parse(readFileSync(join(dir, ticker, 'submissions.json'), 'utf8')) : await getSubmissions(cik);
      const q = queue(sub, target);
      console.log('## ' + ticker + ' · after ' + q.since + ' · latest index entry ' + q.latest + '\n');
      if (q.truncated) {
        incomplete = true;
        console.log('Recent index does not reach the cutoff. Review older indexes too.\n');
      }
      for (const f of q.entries) console.log('- ' + f.date + ' [' + f.form + ' · ' + f.accession + '](' + f.url + ')');
      if (!q.entries.length) console.log('No matching forms in this index window.');
      console.log('');
    } catch (e) {
      incomplete = true;
      console.error(ticker + ' index failed: ' + e.message);
      console.log('## ' + ticker + ' · index unavailable, review incomplete\n');
    }
    if (!dir) await new Promise(resolve => setTimeout(resolve, 300));
  }
  if (incomplete) process.exitCode = 1;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
