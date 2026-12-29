import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { parseFiling } from '../lib/parse.mjs';
import { submissionRows, normalizeCik } from '../lib/edgar.mjs';
import { traceBalances } from '../lib/trace.mjs';
import { compact, expand, report } from './ledger.mjs';

const here=name=>new URL(name,import.meta.url);
const read=name=>readFileSync(here(name),'utf8');
const root=here('../data/');
export function scanCache() {
  const names=readdirSync(root).filter(x=>/^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(x)
    && existsSync(new URL(x+'/submissions.json',root))).sort();
  assert(names.length,'No company indexes found');
  return names.map(ticker=>{
    const path='../data/'+ticker+'/';
    const sub=JSON.parse(read(path+'submissions.json'));
    const cik=normalizeCik(sub.cik), all=submissionRows(sub.filings.recent);
    const latest=all.map(r=>r.filingDate).sort().at(-1);
    const snapshot={ticker,cik,name:sub.name,latest,archives:sub.filings.files?.length||0,
      records:[],missing:[],others:[]};
    const originals=[];
    const seen=new Set();
    for(const row of all) {
      const {form,filingDate,accession}=row;
      if (!['4','4/A'].includes(form)||seen.has(accession))continue;
      seen.add(accession);
      assert.match(accession,/^\d{10}-\d{2}-\d{6}$/);
      assert.match(filingDate,/^\d{4}-\d{2}-\d{2}$/);
      const fname=path+'form4/'+filingDate+'_'+accession+'.xml';
      const doc=row.primaryDocument.replace(/^xslF345X\d+\//,'');
      if (!existsSync(here(fname)) || !/^[\w.-]+\.xml$/i.test(doc)) {
        snapshot.missing.push(filingDate); continue;
      }
      const xml=read(fname);
      assert.match(xml,/<ownershipDocument[\s>]/);
      const url='https://www.sec.gov/Archives/edgar/data/'+cik+'/'+accession.replaceAll('-','')+'/'+doc;
      const f=parseFiling(xml,{url,accession,form,filingDate});
      if (f.issuerCik!==cik){ snapshot.others.push(filingDate); continue; }
      snapshot.records.push(compact(f));
      originals.push(f);
    }
    assert.deepEqual(traceBalances(originals,{asOf:latest}),traceBalances(expand(snapshot),{asOf:latest}));
    return snapshot;
  });
}
export function readPack() {
  const source=read('index.html').match(/<script type="application\/json" id="pack">([^]*?)<\/script>/);
  assert(source,'Missing data bundle. Run node try/build.mjs --refresh from a populated cache.');
  return JSON.parse(source[1]);
}

function browserCore(){
  const inline=name=>read(name).replace(/^import .*?;$/gm,'').replace(/^export /gm,'');
  const history=inline('../lib/history.mjs');
  const parse=inline('../lib/parse.mjs');
  const parts=[
    history.slice(history.indexOf('function validDate'),history.indexOf('const shift')),
    history.slice(history.indexOf('function coverageIssues'),history.indexOf('function periodStats')),
    parse.slice(0,parse.indexOf('function parseFiles')),
    parse.slice(parse.indexOf('function balanceNotes')),
    inline('../lib/trace.mjs').split('function traceText')[0],
    inline('../lib/reconcile.mjs').split('const fmt =')[0],
    inline('ledger.mjs'),read('view.js')
  ];
  const code=parts.join('\n');
  new Function(code);
  assert(!/<\/script|node:fs|readFileSync|^import /mi.test(code));
  return code;
}
function build(){
  const data=process.argv.includes('--refresh')?scanCache():readPack().data;
  const notes=JSON.parse(read('../cases/004-footnotes/evidence.json')).snapshots;
  const sample=['2026-01-05_0001123292-26-000023.xml','2026-06-10_0001123292-26-000855.xml']
    .map(name=>({name,xml:read(name)}));
  const pack=JSON.stringify({data,notes,sample}).replaceAll('<','\\u003c');
  const page=read('template.html')
  .replace('</style>', () => read('theme.css') + '</style>').replace('/* PACK */',()=>pack).replace('/* JS */',browserCore);
  assert(!/\/Users\/|file:\/\/|@localhost/.test(page));
  const batch=data.map(s=>report(s,s.latest).summary);
  const csv=[Object.keys(batch[0]).join(','),...batch.map(row=>Object.values(row).join(','))].join('\n')+'\n';
  for (const [name,body] of [['index.html',page],['coverage.csv',csv]]) {
    if(process.argv.includes('--check')) assert(read(name)===body,'Rebuild '+name);
    else writeFileSync(here(name),body);
  }
  console.log(csv);
}
if (process.argv[1]===fileURLToPath(import.meta.url)) build();
