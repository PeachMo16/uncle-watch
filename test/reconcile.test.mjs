import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readCase } from '../lib/cases.mjs';
import { reconcile, reconcileFile } from '../lib/reconcile.mjs';
import { queue } from '../scripts/watch-cases.mjs';
import { checkSource } from '../scripts/check-source.mjs';

const file = path => fileURLToPath(new URL('../' + path, import.meta.url));
const raw = () => JSON.parse(readFileSync(file('cases/004-footnotes/evidence.json'), 'utf8'));
const [first, revised, final, ion, rigetti] = readCase('4').snapshots;

test('two filings repeat the same row gap. Neither has a rollup difference', () => {
  for (const [s, expected] of [[first,0],[revised,5530],[final,5530]]) {
    assert.deepEqual(s.rows.map(r=>r.check.gap), [0,0,0,0,0,expected,0]);
    assert.equal(s.group.rollupCheck.gap, 0);
    assert.equal(s.asOf, '2026-04-27');
  }
  assert.equal(first.outstanding.date, '2026-04-17');
  assert.deepEqual(final.rows.filter((r,i)=>r.total-first.rows[i].total===5530).map(r=>r.note),[3,4,5,6,7]);
});

test('a dash stays a dash, even when the numeric subtotal happens to equal the group total', () => {
  assert.equal(ion.group.numericCount, 13);
  assert.equal(ion.group.numericSubtotal, ion.group.total);
  assert.equal(ion.group.rollupCheck.state, 'skip');
  assert.equal(ion.rows[9].total, null);
  assert.deepEqual(ion.rows.map(r=>r.check.gap).filter(x=>x!==0), [null]);
  assert.equal(ion.group.check.gap, 700);
  assert.equal(ion.rows.reduce((s,r)=>s+(r.parts?.common??0),0), 1937455);
  assert.equal(ion.rows.reduce((s,r)=>s+(r.parts?.options??0),0), ion.group.parts.options);
});

test('all ten RGTI checks agree including group categories and warrants', () => {
  assert.ok([...rigetti.rows,rigetti.group].every(r=>r.check.gap===0));
  assert.equal(rigetti.group.rollupCheck.sum, 5436085);
  for (const [k,v] of Object.entries(rigetti.group.parts))
    assert.equal(rigetti.rows.reduce((acc,r)=>acc+(r.parts[k]??0),0),v);
});

test('a new issuer and changes to evidence drive the result. Uncertain scope is withheld', () => {
  const s = raw().snapshots.at(-1);
  s.ticker = 'TEST'; s.rows[0].total -= 10;
  assert.equal(reconcile(s).rows[0].check.gap,-10);
  assert.equal(reconcile(s).group.rollupCheck.gap,10);
  s.rows[0].basis='partial';
  assert.equal(reconcile(s).rows[0].check.gap,null);
  s.rows.pop();
  assert.equal(reconcile(s).group.rollupCheck.reason,'coverage');
  s.group.rollup='overlap';
  assert.equal(reconcile(s).group.rollupCheck.reason,'overlap');
});

test('reject unsafe counts, malformed sources, duplicate names and unsupported assumptions', () => {
  for (const change of [
    r=>r.total=-1, r=>r.total=1.5, r=>r.parts.common='12', r=>r.parts={}, r=>r.basis='guess',
    r=>r.name='Roberts', r=>r.parts.options=Number.MAX_SAFE_INTEGER
  ]) {
    const s=raw().snapshots[0]; change(s.rows[0]); assert.throws(()=>reconcile(s));
  }
  assert.throws(()=>reconcile({...first,url:'file:///example'}));
  assert.throws(()=>reconcileFile({snapshots:[first,first]}), /duplicate/);
});

test('the source checker detects transcription drift separately from arithmetic',()=>{
  const s={rows:[{name:'Lin',total:23,note:1,basis:'complete',parts:{common:5,options:18}}],
    group:{total:23,note:null,count:1}};
  const html='<td>Lin (1)</td><td>23</td> All as a group (1 persons) 23 (1) Consists of 5&nbsp;shares and 18 shares from options exercisable within 60 days.';
  assert.match(checkSource(html,s),/verified/);
  assert.throws(()=>checkSource(html.replace('18 shares','17 shares'),s),/share counts/);
  assert.throws(()=>checkSource(html.replace('>23<','>22<'),s),/total/);
});

test('review queue keeps amendments, deduplicates and reports incomplete coverage',()=>{
  const recent={form:['DEF 14A','4/A','4/A','10-Q','144'],filingDate:['2026-04-30',...Array(4).fill('2026-05-12')],
    accessionNumber:[1,2,2,3,4].map(n=>'0000123456-26-00000'+n)};
  const run=since=>queue({cik:'0001758009',filings:{recent}},['QUBT','1758009',since]);
  assert.deepEqual(run('2026-04-30').entries.map(e=>e.form),['4/A','10-Q']);
  assert.equal(run('2026-04-25').truncated,true);
  recent.filingDate[1]='2026-02-31';
  assert.throws(()=>run('2026-04-30'),/metadata/);
});

test('local JSON and named CLI work offline, and the bilingual exhibit matches the engine',()=>{
  const cli = arg => JSON.parse(execFileSync(process.execPath,[file('uncle.mjs'),'reconcile',arg,'--json'],{env:{SEC_USER_AGENT:''}}));
  assert.deepEqual(cli('ionq').snapshots,[ion]);
  assert.deepEqual(cli(file('cases/004-footnotes/evidence.json')).snapshots,readCase('4').snapshots);
  execFileSync(process.execPath,[file('scripts/footnotes.mjs'),'--check']);
  const html=readFileSync(file('docs/footnotes.html'),'utf8');
  assert.doesNotMatch(html,/<script[^>]+\bsrc=|\bfetch\(|@import|<iframe/);
  assert.deepEqual(JSON.parse(html.match(/id="evidence">([^<]+)</)[1]),readCase('4'));
});
