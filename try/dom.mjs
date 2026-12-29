import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {readPack} from './build.mjs';
const {JSDOM,VirtualConsole}=createRequire(import.meta.url)(process.env.JSDOM_MODULE||'jsdom');
const source=readFileSync(new URL('index.html',import.meta.url),'utf8');
const samples=readPack().sample;
const errors=[],downloads=[],calls=[];
function open(url){
  const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e));
  const {window}=new JSDOM(source,{url,runScripts:'dangerously',virtualConsole:vc,beforeParse(w){
    w.scrollTo=()=>{};
    w.HTMLElement.prototype.scrollIntoView=()=>{};
    w.URL.createObjectURL=blob=>{downloads.push(blob);return 'blob:local'};
    w.HTMLAnchorElement.prototype.click=()=>{};
    w.fetch=async path=>{
      calls.push(path);
      return {ok:true,json:async()=>({ticker:'RGTI',asof:'2026-06-10',coverage:'Mock response',
        forms:samples.map(s=>({filed:s.name.slice(0,10),accession:s.name.slice(11,-4),xml:s.xml,
          url:'https://www.sec.gov/Archives/edgar/data/1838359/'+s.name.slice(11,-4).replaceAll('-','')+'/form4.xml'}))})};
    };
  }});
  return {w:window,q:s=>window.document.querySelector(s),txt:s=>window.document.querySelector(s).textContent};
}
{
  const {w,q,txt}=open('file:///index.html');
  assert.match(txt('#answer h1'),/少了 1 股/);
  assert.match(txt('#answer'),/34,675/);
  assert.match(txt('#answer'),/34,674/);
  assert.match(txt('#followUp'),/2026-06-10.*2026-08-20/);
  assert.match(txt('#otherOwners'),/属于其他申报人/);
  assert.ok(!txt('#otherOwners').includes('Fitzgerald'));
  assert.ok(q('#otherOwners a').href.startsWith('https://www.sec.gov/Archives/'));
  assert.deepEqual([...w.document.querySelectorAll('.calc .difference')].map(el=>
    [el.textContent,el.style.getPropertyValue('--digits')]),[['34,675','1'],['34,674','1']]);
  assert.equal(txt('.calc:last-child .basis'),'43,882 − 9,208');
  for(const [i,id] of ['priorRows','nextRows'].entries()){
    const toggle=q('[aria-controls="'+id+'"]'),panel=q('#'+id);
    assert.equal(panel.hidden,true);
    assert.equal(toggle.getAttribute('aria-expanded'),'false');
    assert.equal(toggle.nextElementSibling.href,q('#'+id+' a').href);
    assert(toggle.nextElementSibling.href.startsWith('https://www.sec.gov/Archives/'));
    toggle.click();
    assert.equal(panel.hidden,false);
    assert.equal(toggle.getAttribute('aria-expanded'),'true');
    assert.match(txt('#'+id+' .used-row'),i?/9,208/:/59,316/);
    assert(q('#'+id+' .used-row blockquote'));
    toggle.click();
    assert.equal(panel.hidden,true);
  }
  q('#pair').selectedIndex=1;q('#pair').dispatchEvent(new w.Event('change'));
  assert.equal(q('#followUp'),null);
  assert.equal(q('.calc .difference'),null);
  q('#pair').selectedIndex=0;q('#pair').dispatchEvent(new w.Event('change'));
  assert.match(txt('#answer'),/只算卖出0/);
  assert.equal(q('#pair').options.length,109);
  assert.match(txt('#proxies'),/700/);
  const leads=[...w.document.querySelectorAll('#leads a')];
  assert.equal(leads.length,8);
  for(const link of leads){
    const check=open(link.href);
    await new Promise(resolve=>setImmediate(resolve));
    assert.match(check.txt('#answer h1'),/股/);
    if(link.href.includes('003292'))assert.match(check.txt('#answer'),/等额调整/);
    if(link.href.includes('205323'))assert.match(check.txt('#answer'),/三张表按申报日/);
    check.w.close();
  }
  q('#lang').click();
  assert.match(txt('#answer h1'),/1 share fewer/);
  q('[data-t="QUBT"]').click();
  q('#pair').selectedIndex=1;q('#pair').dispatchEvent(new w.Event('change'));
  assert.match(txt('#answer'),/727,876 shares/);
  q('#restore').click();
  assert.match(txt('#simulate'),/Both pairs reconcile/);
  q('#upload').click();
  q('#example').click();
  assert.equal(q('#pair').options.length,1);
  q('#xml').value=samples.map(v=>v.xml).join('\n');
  q('#paste').click();
  assert.match(txt('#answer'),/Add the filing dates/);
  q('#addDate').click();
  samples.forEach((s,i)=>q('[data-date="'+i+'"]').value=s.name.slice(0,10));
  q('#compare').click();
  assert.match(txt('#answer h1'),/1 share fewer/);
  assert.equal(q('#answer a'),null);
  assert(!q('[data-watch]').href.includes('asof='));
  q('.calc:last-child .filings [data-raw]').click();
  assert(txt('#rawView').includes('<value>9208</value>'));
  q('#xml').value=samples[0].xml.replace('Fitzgerald Alissa','&lt;img src=bad /&gt;');
  q('#paste').click();
  assert.equal(q('#answer img'),null);
  q('#xml').value='<broken>';q('#paste').click();
  assert.match(txt('#notice'),/XML/);
  q('#xml').value='<!DOCTYPE data [<!ENTITY x "abc">]>'+samples[1].xml;q('#paste').click();
  assert.match(txt('#notice'),/XML/);
  q('#export').click();
  assert.equal(downloads.length,1);
  const drop=new w.Event('drop',{bubbles:true});
  drop.dataTransfer={files:samples.map(s=>({name:s.name,text:async()=>s.xml}))};
  q('#drop').dispatchEvent(drop);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(txt('#answer h1'),/1 share fewer/);
  q('#ticker').value='TEST';q('#go').click();
  assert.match(txt('#notice'),/TEST/);
  assert(q('#answer').hidden);
  q('[data-t="RGTI"]').click();
  assert(!q('#answer').hidden);
  assert.equal(calls.length,0);
  w.close();
}
{
  const {w,q,txt}=open('file:///index.html?ticker=QUBT&asof=2026-03-11&lang=en#import');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(txt('#answer'),/Through 2026-03-11/);
  assert(q('[data-watch]').href.endsWith('&ticker=QUBT&asof=2026-03-11#watch'));
  q('#pair').selectedIndex=3;q('#pair').dispatchEvent(new w.Event('change'));
  const saved=open(q('#answer a.small').href);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(saved.q('#pair').value,q('#pair').value);
  saved.w.close();
  assert(q('#import').open);
  assert.equal(q('#ticker').value,'QUBT');
  q('#ticker').value='Rigetti';q('#go').click();
  assert.match(txt('#answer h1'),/1 share fewer/);
  w.close();
}
{
  const {w,q,txt}=open('http://localhost:8099/uncle/index.html?lang=en');
  q('[data-live]').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,['/api/filings?ticker=RGTI']);
  assert.match(txt('#answer h1'),/1 share fewer/);
  assert.match(txt('#range'),/Mock response/);
  w.close();
}
assert.deepEqual(errors,[]);
console.log('DOM checks passed for offline page, bilingual query, local XML, drop, export and mock API.');
