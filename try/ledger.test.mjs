import test from 'node:test';
import assert from 'node:assert/strict';
import {readPack} from './build.mjs';
import {amounts,expand,report,omissionTest,reviewGap} from './ledger.mjs';
import {reconcile} from '../lib/reconcile.mjs';
import {parseFiling} from '../lib/parse.mjs';

const {data,sample,notes}=readPack();
const forTicker=t=>data.find(s=>s.ticker===t);
test('Every listed filing is counted, including missing and other issuers',()=>{
  const totals=data.map(s=>report(s,s.latest).summary);
  for(const s of totals)assert.equal(s.listed,s.observed+s.missing+s.otherIssuer);
  const sum=k=>totals.reduce((n,s)=>n+s[k],0);
  assert.deepEqual(['listed','observed','missing','otherIssuer','comparisons','gaps','reversed'].map(sum),
    [966,628,329,9,243,8,2]);
  assert(totals.every(s=>s.verifiedFalsePositives===null));
  assert(totals.find(s=>s.ticker==='POET').observed===0);
});
test('Trade date cannot unlock a filing before its public date',()=>{
  const s=forTicker('RGTI');
  assert.equal(report(s,'2026-06-09').summary.gaps,0);
  const c=report(s,'2026-06-10').trace.checks.find(r=>r.delta);
  assert.deepEqual([c.previous.closing,c.next.opening,c.delta],[34675,34674,-1]);
  assert.equal(c.previous.rows.at(-1).balanceNotes.length,0);
  const forms=sample.map(({name,xml})=>parseFiling(xml,{filingDate:name.slice(0,10),form:'4',accession:name.slice(11,-4)}));
  assert.equal(report({forms},'2026-06-10').trace.checks[0].delta,-1);
  forms[0].filingDate='';
  assert.equal(report({forms},'2026-06-10').summary.comparisons,0);
});
test('Gap clues depend on public amendments and filing order, not just matching quantities',()=>{
  const s=forTicker('IONQ');
  const leads=d=>{
    const r=report(s,d);
    return r.trace.checks.filter(c=>c.delta).map(c=>reviewGap(r,c)?.kind||'open').sort();
  };
  assert.deepEqual(leads('2022-12-14'),[]);
  assert.deepEqual(leads('2023-01-13'),['amendment','amendment']);
  assert.deepEqual(leads('2025-09-25'),['amendment','amendment','open','open']);
  assert.deepEqual(leads('2026-02-27'),['amendment','amendment','filingOrder','filingOrder','open']);
  const r=report(s,'2023-01-13');
  for(const c of r.trace.checks.filter(c=>c.delta).map(c=>structuredClone(c))){
    const clue=reviewGap(r,c);
    assert.equal(clue.note,'F2');assert.equal(clue.before-clue.after,2568381);
    for(const row of [...c.next.rows,...c.previous.rows])row.balanceNotes=[];
    assert.equal(reviewGap(r,c),null);
  }
});
test('Full Table I includes exercise and sales, excluding options and broken balances',()=>{
  const r=expand(forTicker('QUBT')).find(f=>f.accession==='0001213900-26-026432');
  assert.deepEqual(amounts(r),{before:801300,closing:1123038,sold:78262,net:321738});
  const bad=structuredClone(r);bad.transactions[1].sharesAfter++;
  assert.equal(amounts(bad),null);
  const indirect=structuredClone(r);indirect.transactions[0].directOrIndirect='I';
  assert.equal(amounts(indirect),null);
});
test('Missing middle filing control, both original pairs balanced',()=>{
  const controls=data.flatMap(s=>omissionTest(report(s,s.latest)));
  assert.equal(controls.length,190);
  assert.equal(controls.filter(r=>r.hiddenDelta).length,165);
  for(const {endpoints:[a,b,c],hiddenDelta} of controls){
    assert.equal(a.closing,b.opening);
    assert.equal(b.closing,c.opening);
    assert.equal(hiddenDelta,b.closing-b.opening);
  }
});
test('Proxy note gap stays separate from incomplete member roll-up',()=>{
  const ion=reconcile(notes.find(s=>s.ticker==='IONQ'));
  assert.equal(ion.group.check.gap,700);
  assert.equal(ion.group.rollupCheck.state,'skip');
  assert.equal(reconcile(notes[2]).rows.find(r=>r.name==='Shabani').check.gap,5530);
});
