import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { traceBalances, traceText } from '../lib/trace.mjs';

const row = (date, sharesAfter, shares = 5, acqDisp = 'D') => ({
  securityTitle: 'Common Stock', directOrIndirect: 'D', date, shares, acqDisp, sharesAfter
});
const filing = (date, shares, props={}) => ({
  form:'4', filingDate:date, periodOfReport:date, accession:date, url:'https://example.org/'+date,
  owners:[{ cik:'008', name:'Reader' }], issuerCik:'100', transactions:[row(date, shares)], ...props
});
const a = filing('2024-12-30',0);
const b = filing('2025-01-06',7);
const c = filing('2025-01-09',2);

test('two sources, a zero close and signed openings across years', () => {
  const input = {...b,transactions:[{ ...row(b.filingDate,12,10,'A'),
    footnoteRefs:{fields:{sharesOwnedFollowingTransaction:['F1']}} },row(b.filingDate,7)],
    footnotes:[{id:'F1',text:'read me'}]};
  const r = traceBalances([c,input,a]);
  assert.deepEqual(r.checks.map(z=>z.delta), [0,2]);
  assert.equal(r.checks[1].previous.closing,0);
  assert.equal(r.checks[1].next.opening,2);
  for (const term of [a.url,b.url,'read me','gap +2']) assert.ok(traceText(r).includes(term));
  assert.equal(traceBalances([filing('2024-12-30',20),b]).checks[0].delta,-8);
});

test('filter by public filing date before replacing the original', () => {
  const fix={...b,form:'4/A',dateOfOriginalSubmission:b.filingDate,filingDate:'2025-01-10',
    transactions:[row(b.filingDate,0,5,'D')]};
  assert.equal(traceBalances([a,b,fix],{asOf:'2025-01-06'}).gaps,1);
  const r=traceBalances([a,b,fix],{asOf:'2025-01-10'});
  assert.equal(r.superseded,1);
  assert.equal(r.comparisons,1);
  assert.equal(r.checks[0].delta,5);
  assert.equal(r.checks[0].next.originals[0].url,b.url);
  assert.throws(()=>traceBalances([a],{asOf:'2024-02-31'}));
});

test('do not bridge unusable, ambiguous, joint, mixed or overlapping reports', () => {
  for (const change of [{shares:0},{shares:null},{sharesAfter:null},{shares:0.2},{date:'bad'},
    {directOrIndirect:'I'},{natureOfOwnership:'family'},{acqDisp:'?'},{securityTitle:'Class B'}]) {
    assert.equal(traceBalances([a,{...b,transactions:[{...b.transactions[0],...change}]},c]).comparisons,0);
  }
  assert.equal(traceBalances([a,{...b,owners:[...a.owners,{cik:'7'}]},c]).comparisons,0);
  assert.equal(traceBalances([a,b,{...b,accession:'2'},c]).comparisons,0);
  assert.equal(traceBalances([a,{...b,issuerCik:'101'}]).comparisons,0);
  assert.equal(traceBalances([a,{...b,owners:[{cik:'99'}]}]).comparisons,0);
  assert.equal(traceBalances([a,{...b,transactions:[]},c]).comparisons,0);
  assert.equal(traceBalances([a,{...b,holdings:[{}]},c]).comparisons,0);
});

test('offline CLI reads stale indexes and flags missing XML without network or credentials', t => {
  const dir = mkdtempSync(join(tmpdir(),'uncle-trace-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'TEST','form4'),{recursive:true});
  const dates = [a,b,c].map(x=>x.filingDate);
  const ids = dates.map((_,i)=>'0000000100-24-00000'+i);
  writeFileSync(join(dir,'tickers.json'),JSON.stringify([{ticker:'TEST',cik_str:100}]));
  const index=join(dir,'TEST','submissions.json');
  writeFileSync(index,JSON.stringify({filings:{ recent:{form:['4','4','4'],filingDate:dates,
    accessionNumber:ids,primaryDocument:dates.map(()=>'form4.xml')} }}));
  utimesSync(index,1,1);
  for (const i of [0,2]) {
    const tags = { transactionDate:dates[i],securityTitle:'Common',transactionShares:'5',
      sharesOwnedFollowingTransaction:'10',transactionAcquiredDisposedCode:'D',directOrIndirectOwnership:'D' };
    const fields = Object.entries(tags).map(([key,v])=>'<'+key+'><value>'+v+'</value></'+key+'>').join('');
    writeFileSync(join(dir,'TEST','form4',dates[i]+'_'+ids[i]+'.xml'),
      '<ownershipDocument><issuerCik>100</issuerCik><reportingOwner><rptOwnerCik>008</rptOwnerCik></reportingOwner>'+
      '<nonDerivativeTransaction>'+fields+'</nonDerivativeTransaction></ownershipDocument>');
  }
  const r=JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL('../uncle.mjs',import.meta.url)),
    'trace','TEST','--offline','--json','--data-dir',dir],{env:{SEC_USER_AGENT:''}}));
  assert.equal(r.offline,true);
  assert.equal(r.gaps,1);
  assert.equal(r.coverage.failedFiles.length,1);
  assert.deepEqual(r.checks[0].coverageIssues,['a submission index came from stale cache','1 failed XML in the comparison window']);
});

test('a partial amendment blocks both comparisons and preserves direct sources', () => {
  const original = {...b,transactions:[row('2025-01-06',12),row('2025-01-06',7)]};
  const partial = {...b,form:'4/A',url:'amended',dateOfOriginalSubmission:b.filingDate,filingDate:'2025-01-07'};
  const r=traceBalances([a,original,partial,c]);
  assert.equal(r.comparisons,0);
  assert.equal(r.superseded,0);
  assert.equal(r.skipped[0].originals[0].url,b.url);
  assert.equal(r.skipped[0].url,'amended');
  assert.match(r.skipped[0].reason,/amendment/);
  assert.equal(traceBalances([a,original,partial,c],{asOf:b.filingDate}).comparisons,1);
});

test('do not guess a corrected year, flag filing order inversions', () => {
  const conflict = {...b,transactions:[row('2024-01-06',7)]};
  const blocked=traceBalances([a,conflict,c]);
  assert.equal(blocked.comparisons,0);
  assert.match(blocked.skipped[0].reason,/predates/);
  const reverse=traceBalances([{...a,filingDate:'2025-01-07'},b]);
  assert.match(traceText(reverse),/filed 2025-01-07/);
  assert.match(traceText(reverse),/filing order differs/);
});
