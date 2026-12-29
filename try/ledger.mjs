import { traceBalances } from '../lib/trace.mjs';
import { validDate } from '../lib/history.mjs';

// Keep the order and ownership fields needed to reproduce traceBalances.
// Table II never contributes to the Table I sums. Do not pack the address block.
export function compact(f) {
  return [
    f.filingDate, f.accession, f.form, f.periodOfReport, f.dateOfOriginalSubmission, f.url,
    f.owners.map(o=>[o.cik, o.name]),
    f.transactions.map(t=>[t.date,t.code,t.acqDisp,t.shares,t.sharesAfter,t.securityTitle,
      t.directOrIndirect, t.natureOfOwnership,t.footnoteRefs?.all ?? [],
      t.footnoteRefs?.fields?.sharesOwnedFollowingTransaction ?? []]),
    f.footnotes.map(n=>[n.id,n.text]), f.holdings.length
  ];
}
export function expand(snapshot) {
  return snapshot.records.map(([filingDate, accession, form, periodOfReport,
    dateOfOriginalSubmission, url, owners, rows, notes, count])=>({
    issuerCik:snapshot.cik, issuerSymbol:snapshot.ticker, issuerName:snapshot.name,
    filingDate, accession, form, periodOfReport, dateOfOriginalSubmission, url,
    owners:owners.map(([cik,name])=>({cik,name})),
    transactions:rows.map(([date,code,acqDisp,shares,sharesAfter,securityTitle,
      directOrIndirect,natureOfOwnership,all,refs])=>({
      date,code,acqDisp,shares,sharesAfter,securityTitle,directOrIndirect,natureOfOwnership,
      footnoteRefs:{all,fields:{sharesOwnedFollowingTransaction:refs}}
    })), footnotes:notes.map(([id,text])=>({id,text})),holdingCount:count, holdings:{length:count}
  }));
}
export function report(data, asOf) {
  if (!validDate(asOf)) throw Error('Invalid filing date');
  const forms = (data.forms || expand(data)).filter(f=>!f.filingDate || f.filingDate<=asOf);
  const missingDates = forms.some(f=>!validDate(f.filingDate));
  // An undated amendment could sit between two reports. Block the entire chain.
  const coverage = !data.records ? undefined : {
    history: {requested:false,archivesAdvertised:data.archives},
    failedFiles:data.missing.filter(d=>d<=asOf).map(filingDate=>({filingDate}))
  };
  const trace=traceBalances(missingDates ? [] : forms,{asOf,coverage});
  const missing=data.missing?.filter(d=>d<=asOf).length;
  const others=data.others?.filter(d=>d<=asOf).length;
  const count=data.records?forms.length+missing+others:null;
  const summary={ticker:data.ticker, asOf, listed:count, missing, otherIssuer:others,
    observed:forms.length, undated:forms.filter(f=>!validDate(f.filingDate)).length,
    comparisons:trace.comparisons,gaps:trace.gaps, exclusions:trace.skipped.length,
    reversed:trace.checks.filter(c=>c.delta && c.next.filingDate<c.previous.filingDate).length,
    verifiedFalsePositives:null};
  return {summary,forms,trace};
}

// Only net a single, coherent sequence of directly owned whole shares.
// Undated forms can be inspected in isolation without inventing a public date.
export function amounts(f) {
  if (f.owners.length!==1 || !f.transactions.length || f.holdings?.length) return null;
  let before, closing, sold=0, previous;
  const title=t=>t.securityTitle.trim().replace(/\s+/g,' ').toLowerCase();
  for (const row of f.transactions) {
    if (!validDate(row.date) || (f.filingDate && row.date>f.filingDate) || row.date<previous ||
      (validDate(f.periodOfReport) && row.date<f.periodOfReport) ||
      !title(row) || title(row)!==title(f.transactions[0]) || row.directOrIndirect!=='D' ||
      row.natureOfOwnership || !Number.isSafeInteger(row.shares) || row.shares<=0 ||
      !Number.isSafeInteger(row.sharesAfter) || row.sharesAfter<0 || !['A','D'].includes(row.acqDisp)) return null;
    const start=row.sharesAfter-(row.acqDisp==='A'?1:-1)*row.shares;
    if (start<0 || !Number.isSafeInteger(start) || (closing!=null && closing!==start)) return null;
    before??=start;
    closing=row.sharesAfter;
    previous=row.date;
    if(row.code==='S' && row.acqDisp==='D') sold+=row.shares;
  }
  return {before,closing,sold:Number.isSafeInteger(sold)?sold:null,net:closing-before};
}

// The same revision or late report may touch more than one comparison.
// These tests provide leads. Neither one removes an observed difference.
export function reviewGap(set,check) {
  if(!check.delta)return null;
  const size=Math.abs(check.delta);
  for(const revised of [check.previous,check.next]){
    if(revised.form!=='4/A'||revised.originals?.length!==1)continue;
    const original=set.forms.find(f=>f.accession===revised.originals[0].accession);
    if(!original)continue;
    const before=amounts(original)?.closing;
    if(Math.abs(before-revised.closing)!==size)continue;
    const note=revised.rows.flatMap(r=>r.balanceNotes).find(n=>{
      const quantity=/adjustment of ([\d,]+) shares/i.exec(n.text);
      return quantity&&Number(quantity[1].replaceAll(',',''))===size;
    });
    if(note)return {kind:'amendment',before,after:revised.closing,note:note.id,
      original:original.accession,amendment:revised.accession};
  }
  for(const other of set.trace.checks){
    if(other.delta!==-check.delta||other.owner.cik!==check.owner.cik)continue;
    const [first,last]=other.next.accession===check.previous.accession?[other,check]:[check,other];
    if(first.next.accession!==last.previous.accession)continue;
    const rows=[first.previous,first.next,last.next].sort((a,b)=>a.filingDate.localeCompare(b.filingDate));
    if(rows.some(f=>f.form!=='4')||new Set(rows.map(f=>f.filingDate)).size!==3)continue;
    if(rows[0].closing===rows[1].opening&&rows[1].closing===rows[2].opening)
      return {kind:'filingOrder',order:rows.map(f=>f.accession),balances:rows.map(f=>f.closing)};
  }
  return null;
}

// A missing-file stress test on real, overlapping triples. Each triple must
// already reconcile both ways in the original run. Re-run with the middle
// filing hidden, then put it back to show how an apparent gap can disappear.
export function omissionTest(set) {
  const filings=new Map(set.forms.map(f=>[f.accession,f]));
  const rows=set.trace.checks.filter(c=>c.delta===0);
  const outgoing=new Map(rows.map(c=>[c.previous.accession,c]));
  const results=[];
  for(const first of rows) {
    const second=outgoing.get(first.next.accession);
    if(!second)continue;
    const triple=[first.previous,first.next,second.next];
    if(triple.some(f=>f.form!=='4'))continue;
    const [a,b,c]=triple.map(x=>filings.get(x.accession));
    const hidden=traceBalances([a,c],{asOf:set.summary.asOf});
    if(hidden.checks.length!==1)continue;
    const endpoints=triple.map(f=>({accession:f.accession,filed:f.filingDate,url:f.url,opening:f.opening,closing:f.closing}));
    results.push({ticker:set.summary.ticker,owner:first.owner.name,endpoints,hiddenDelta:hidden.checks[0].delta});
  }
  return results;
}
