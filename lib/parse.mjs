// Form 3/4/5 XML → structured filings → per-insider timelines
import { readFileSync } from 'node:fs';

const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
};
const val = (xml, name) => {
  const block = tag(xml, name);
  const m = block.match(/<value>([\s\S]*?)<\/value>/);
  return m ? m[1].trim() : '';
};

// Preserve the context that a transaction row points to. Footnotes are evidence,
// not executable markup or an automatically inferred explanation of a sale.
const xmlText = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, key) => {
    if (key.startsWith('#')) {
      const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : entity;
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[key] ?? entity;
  });
const blocks = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${name}>`, 'g'))].map((m) => m[0]);
const noteIds = (xml) => [...new Set([...xml.matchAll(/<footnoteId\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*\/?\s*>/g)].map((m) => m[1]))];
function footnoteRefs(xml) {
  const fields = ['securityTitle', 'transactionDate', 'transactionShares', 'transactionPricePerShare',
    'sharesOwnedFollowingTransaction', 'natureOfOwnership', 'directOrIndirectOwnership',
    'conversionOrExercisePrice', 'exerciseDate', 'expirationDate', 'underlyingSecurityShares'];
  return { all: noteIds(xml), fields: Object.fromEntries(fields.map((key) => [key, noteIds(tag(xml, key))]).filter(([, ids]) => ids.length)) };
}
const numberValue = (xml, name) => {
  const raw = val(xml, name);
  return raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : null;
};
function supportingRow(xml, derivative = false) {
  return {
    securityTitle: xmlText(val(xml, 'securityTitle')),
    date: val(xml, 'transactionDate') || null,
    code: tag(xml, 'transactionCode') || null,
    shares: numberValue(xml, 'transactionShares'), price: numberValue(xml, 'transactionPricePerShare'),
    acqDisp: val(xml, 'transactionAcquiredDisposedCode') || null,
    sharesAfter: numberValue(xml, 'sharesOwnedFollowingTransaction'),
    directOrIndirect: val(xml, 'directOrIndirectOwnership'),
    natureOfOwnership: xmlText(val(xml, 'natureOfOwnership')),
    ...(derivative ? { exercisePrice: numberValue(xml, 'conversionOrExercisePrice'),
      exerciseDate: val(xml, 'exerciseDate') || null, expirationDate: val(xml, 'expirationDate') || null,
      underlyingSecurityTitle: xmlText(val(xml, 'underlyingSecurityTitle')),
      underlyingShares: numberValue(xml, 'underlyingSecurityShares') } : {}),
    footnoteRefs: footnoteRefs(xml),
  };
}

// SEC's mandatory 10b5-1 checkbox applies to filings from 2023-04-01; before that
// the aff10b5One field is voluntary/absent, so a missing flag proves nothing.
const CHECKBOX_RULE = '2023-04-01';
export function planStatusOf(affirmed, filingDate) {
  if (affirmed) return '10b5-1 indicated';
  if (filingDate && filingDate >= CHECKBOX_RULE) return 'no 10b5-1 indication';
  return 'unknown';
}

export function parseFiling(xml, meta = {}) {
  const owners = [...xml.matchAll(/<reportingOwner>[\s\S]*?<\/reportingOwner>/g)].map((m) => m[0]).map((o) => ({
    name: tag(o, 'rptOwnerName'),
    cik: tag(o, 'rptOwnerCik').replace(/^0+/, ''),
    isDirector: tag(o, 'isDirector') === '1' || tag(o, 'isDirector').toLowerCase() === 'true',
    isOfficer: tag(o, 'isOfficer') === '1' || tag(o, 'isOfficer').toLowerCase() === 'true',
    isTenPercentOwner: tag(o, 'isTenPercentOwner') === '1' || tag(o, 'isTenPercentOwner').toLowerCase() === 'true',
    title: tag(o, 'officerTitle'),
  }));
  const transactions = [...xml.matchAll(/<nonDerivativeTransaction>[\s\S]*?<\/nonDerivativeTransaction>/g)].map((m) => m[0]).map((t) => {
    // Preserve a reported zero balance. Footnotes or other tables may describe
    // additional rights; this row does not establish a complete economic exit.
    const sa = val(t, 'sharesOwnedFollowingTransaction');
    return {
      securityTitle: val(t, 'securityTitle'),
      directOrIndirect: val(t, 'directOrIndirectOwnership'),
      date: val(t, 'transactionDate'),
      code: (t.match(/<transactionCode>([A-Z])<\/transactionCode>/) || [])[1] || '',
      shares: Number(val(t, 'transactionShares')) || 0,
      price: Number(val(t, 'transactionPricePerShare')) || null,
      acqDisp: val(t, 'transactionAcquiredDisposedCode'), // A / D
      sharesAfter: sa !== '' && Number.isFinite(Number(sa)) ? Number(sa) : null,
      natureOfOwnership: xmlText(val(t, 'natureOfOwnership')),
      footnoteRefs: footnoteRefs(t),
    };
  });
  return {
    ...meta,
    issuerName: tag(xml, 'issuerName'),
    issuerSymbol: tag(xml, 'issuerTradingSymbol'),
    issuerCik: tag(xml, 'issuerCik').replace(/^0+/, ''),
    periodOfReport: tag(xml, 'periodOfReport'),
    // a 4/A names the filing date of the Form 4 it corrects (no accession is given in the XML)
    dateOfOriginalSubmission: tag(xml, 'dateOfOriginalSubmission') || null,
    planStatus: planStatusOf(
      tag(xml, 'aff10b5One') === '1' || tag(xml, 'aff10b5One').toLowerCase() === 'true',
      meta.filingDate,
    ),
    owners,
    transactions,
    footnotes: [...xml.matchAll(/<footnote\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/footnote>/g)]
      .map((m) => ({ id: m[1], text: xmlText(m[2].trim()) })),
    holdings: blocks(xml, 'nonDerivativeHolding').map((t) => supportingRow(t)),
    derivativeTransactions: blocks(xml, 'derivativeTransaction').map((t) => supportingRow(t, true)),
    derivativeHoldings: blocks(xml, 'derivativeHolding').map((t) => supportingRow(t, true)),
    remarks: xmlText(tag(xml, 'remarks')),
  };
}

export function parseFiles(files) {
  return files.map((f) => parseFiling(readFileSync(f.out ?? f, 'utf8'), {
    form: f.form, filingDate: f.filingDate, accession: f.accession,
    acceptanceDateTime: f.acceptanceDateTime, url: f.url,
  }));
}

// An amended ownership form refiles (and may correct) its original form type.
// Form 3/A and 5/A are kept separate from Form 4 even for the same owner/period.
// Within a (issuer, owner set, period) group, an amendment that names its original's
// filing date (dateOfOriginalSubmission) supersedes only the originals filed that day —
// an untouched sibling Form 4 for the same period (say, a grant filed a week earlier)
// survives. An amendment that names no original date cannot be matched, so it falls
// back to the conservative rule: latest amendment supersedes the whole group.
const latest = (fs) => [...fs].sort((a, b) => a.filingDate.localeCompare(b.filingDate)).pop();
export function dedupeAmendments(filings) {
  const groups = {};
  for (const fl of filings) {
    const key = `${(fl.form ?? '4').replace(/\/A$/, '')}|${fl.issuerCik}|${fl.owners.map((o) => o.cik).sort().join('+')}|${fl.periodOfReport}`;
    (groups[key] ??= []).push(fl);
  }
  return Object.values(groups).flatMap((g) => {
    const amends = g.filter((f) => /\/A$/.test(f.form ?? ''));
    if (!amends.length) return g;
    if (amends.some((a) => !a.dateOfOriginalSubmission)) return [latest(amends)];
    const byOrigDate = {};
    for (const a of amends) (byOrigDate[a.dateOfOriginalSubmission] ??= []).push(a);
    const kept = g.filter((f) => !/\/A$/.test(f.form ?? '') && !byOrigDate[f.filingDate]);
    for (const as of Object.values(byOrigDate)) kept.push(latest(as));
    return kept.sort((a, b) => a.filingDate.localeCompare(b.filingDate));
  });
}

// aggregate filings (one issuer) into per-insider event timelines
export function aggregateInsiders(filings) {
  const insiders = {};
  for (const fl of filings) {
    for (const o of fl.owners) {
      const key = o.cik || `name:${o.name}`;
      insiders[key] ??= { name: o.name, cik: o.cik, aliases: new Set(), roles: new Set(), events: [] };
      insiders[key].aliases.add(o.name);
      if (o.title) insiders[key].roles.add(o.title);
      if (o.isDirector) insiders[key].roles.add('Director');
      if (o.isTenPercentOwner) insiders[key].roles.add('10% owner');
      for (const [transactionIndex, t] of fl.transactions.entries()) {
        insiders[key].events.push({ ...t, transactionIndex, filingDate: fl.filingDate, planStatus: fl.planStatus,
          accession: fl.accession, url: fl.url ?? null, jointOwnerCount: fl.owners.length,
          balanceNotes: balanceNotes(t, fl) });
      }
    }
  }
  return Object.values(insiders).map((i) => ({
    ...i,
    aliases: [...i.aliases],
    roles: [...i.roles],
    events: i.events.sort((a, b) => a.date.localeCompare(b.date)),
  }));
}

// Note identifiers are scoped to one filing. Price notes and notes on a
// different transaction must never be presented as explanations of a balance.
export function balanceNotes(row, filing) {
  const ids = row.footnoteRefs?.fields?.sharesOwnedFollowingTransaction ?? [];
  return ids.map(id => ({ id, text: filing.footnotes?.find(note => note.id === id)?.text ?? null }));
}
