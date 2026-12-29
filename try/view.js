
const $=id=>document.getElementById(id);
const pack=JSON.parse($('pack').textContent);
const samples=pack.data;
const params=new URLSearchParams(location.search);
const localServer=/^https?:$/.test(location.protocol) && ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const today=new Date().toISOString().slice(0,10);
const byTicker=t=>samples.find(s=>s.ticker===t);
let english=params.get('lang')==='en', data, result, cutoff, current, selectedForm, currentNote=3;
let staging=[],loadId=0,request=null;
const tr=(z,e)=>english?e:z;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:10}):'—';
const signed=x=>x>0?'+'+number(x):x<0?'−'+number(-x):x===0?'0':number(x);
const secUrl=u=>/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/(?:xslF345X\d+\/)?[\w.-]+\.(xml|html?)$/i.test(u||'')?u:'';
const sourceLink=(url,title)=>secUrl(url)?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ↗</a>`:esc(title);
const ownerName=f=>f.owners.map(o=>o.name||o.cik).join(' / ');
const byNumber=a=>result.forms.find(f=>f.accession===a);
function summaryText(){
  const {observed,comparisons,gaps}=result.summary;
  const count=(n,noun)=>n+' '+noun+(n===1?'':'s');
  return tr(`${observed} 份表 · ${comparisons} 对可比 · ${gaps} 对有差额`,
    [count(observed,'form'),count(comparisons,'pair'),count(gaps,'gap')].join(' · '));
}
const sourceName=()=>data.records?tr('离线样本','Sample'):data.imported?tr('本地文件','My files'):tr('查询结果','Query');
const tickRE=/^[A-Z0-9][A-Z0-9.-]{0,14}$/;
const reasons={
  'partial or ambiguous amendment':'修订版无法与原表一一对应',
  'joint or unidentified owner':'联名申报或持有人不明',
  'empty or mixed Table I':'第一张表没有交易，或另列了持仓',
  'transaction predates reported period':'交易早于报告期',
  'unclear or indirect ownership':'间接持股或归属不清',
  'missing or mixed security title':'证券名称不全或不一致',
  'ambiguous transaction chronology':'交易日期缺失或顺序不明',
  'unsupported quantity or direction':'股数或增减方向无法核实',
  'within-filing balances do not chain':'表内各行余额接不上',
  'missing issuer or owner identifier':'缺少公司或持有人编号',
  'overlapping transaction dates':'交易日期重叠',
  'security title changed since prior filing':'前后证券名称不同'
};
const action=c=>({S:tr('卖出','Sale'),P:tr('买入','Purchase'),M:tr('行权或转换','Exercise or conversion'),A:tr('获授','Award'),F:tr('抵缴税款或费用','Tax or cost withholding'),G:tr('赠与','Gift')})[c]||c;
function fileLink(f){
  const title=f.filingDate?tr(f.filingDate+' 申报','Filed '+f.filingDate):tr('未填申报日','Filing date missing');
  return f.url?sourceLink(f.url,title):`<button class="flat" data-raw="${esc(f.accession)}">${esc(title)} · XML</button>`;
}
function footnotes(f,ids,balances=[]){
  return [...new Set(ids)].map(i=>{
    const n=f.footnotes.find(x=>x.id===i);
    return `<blockquote><b>${esc(i)} · ${balances.includes(i)?tr('余额脚注','Balance note'):tr('表内脚注','Filing note')}</b>　${esc(n?.text||tr('请查原文','See filing'))}</blockquote>`;
  }).join('');
}
function rowList(f,focusRow){
  const items=f.transactions.map((row,i)=>{
    const direction=row.acqDisp==='A'?1:row.acqDisp==='D'?-1:null;
    const amount=direction && Number.isFinite(row.shares) && row.shares>0?signed(direction*row.shares):'—';
    return `<div class="deal${i+1===focusRow?' used-row':''}">
      <div class="row"><span>${i+1}. ${esc(row.date)} · ${esc(action(row.code))} (${esc(row.code)})</span><strong>${amount}</strong></div>
      <div class="row meta"><span>${esc(row.securityTitle)} · ${esc(row.directOrIndirect)}</span><span>${tr('余额','Balance')} ${number(row.sharesAfter)}</span></div>
      ${footnotes(f,row.footnoteRefs.all,row.footnoteRefs.fields.sharesOwnedFollowingTransaction||[])}
    </div>`;
  }).join('');
  const extra=f.footnotes.filter(n=>!f.transactions.some(t=>t.footnoteRefs.all.includes(n.id))).map(n=>n.id);
  return items+(!items?`<p>${tr('第一张表没有交易行','No Table I transactions')}</p>`:'')+
    (extra.length?`<details><summary>${tr('其他脚注','Other notes')}</summary>${footnotes(f,extra)}</details>`:'');
}
function formDetail(f,focusRow) {
  const a=amounts(f);
  return `<section class="spaced">
    <div class="row"><b>${esc(ownerName(f))}</b>${fileLink(f)}</div>
    <div class="small">${esc(f.form)} · ${esc(f.accession)}${f.originalLabel?' · '+esc(f.originalLabel):''}</div>
    ${a?`<div class="soft">
      <div class="row"><span>${tr('只算卖出','Sales alone')}</span><strong>${signed(a.sold==null?null:-a.sold)}</strong></div>
      <div class="row"><span>${tr('表一全部交易','All Table I rows')}</span><strong>${signed(a.net)}</strong></div>
      <div class="meta">${number(a.before)} → ${number(a.closing)} · ${esc(f.transactions[0].securityTitle)}</div>
    </div>`:`<p class="small">${tr('这些记录不能连成一笔直接持股账，请分行看。','These rows do not form one comparable direct holding. Read each separately.')}</p>`}
    ${rowList(f,focusRow)}
    ${f.raw?`<details><summary>${tr('原始 XML','Original XML')}</summary><pre>${esc(f.raw)}</pre></details>`:''}
  </section>`;
}


function gapLead(c) {
  if(!c.delta)return '';
  const clue=reviewGap(result,c);
  if(!clue)return '<p>'+tr('原因待查。可核对脚注、转股、拆股及遗漏的申报。','Cause unknown. Check notes, transfers, splits and missing filings.')+'</p>';
  if(clue.kind==='amendment'){
    const math=number(clue.before)+' → '+number(clue.after);
    return '<p class="soft">'+tr('修订表脚注','Amendment note ')+esc(clue.note)+
      tr(' 说明了等额调整。原表和修订表的期末股数为 ',' lists an adjustment of the same size. Original and revised closing balances ')+math+
      tr('。同一次修订可能影响前后两对。','. One amendment can affect both neighboring comparisons.')+
      '</p>';
  }
  return '<p class="soft">'+tr('这三张表按申报日排序，前后余额就能接上。按交易日排有两处大小相同、方向相反的差额。要核对两种顺序，原因仍待查。',
    'These three filings reconcile in filing order. In trade order there are two equal and opposite gaps. The reason is still open.')+
    '</p><div class="small">'+clue.order.map((id,i)=>fileLink(byNumber(id))+' · '+number(clue.balances[i])).join('<br>')+'</div>';
}
function pairView(c) {
  const p=c.previous,n=c.next,a=p.rows.at(-1),b=n.rows[0];
  const reverse=p.filingDate>n.filingDate;
  const gap=c.delta?tr(`${c.delta<0?'少':'多'}了 ${number(Math.abs(c.delta))} 股`,`${number(Math.abs(c.delta))} ${Math.abs(c.delta)===1?'share':'shares'} ${c.delta<0?'fewer':'more'}`):tr('两张表对上了','The balances agree');
  const through=p.filingDate>n.filingDate?p.filingDate:n.filingDate;
  const newer=result.forms.filter(f=>f.filingDate>through).sort((l,r)=>r.filingDate.localeCompare(l.filingDate));
  const same=f=>f.owners.some(o=>o.cik===c.owner.cik);
  const later=newer.filter(same);
  const others=newer.filter(f=>!same(f)&&f.owners.length&&f.owners.every(o=>o.cik));
  const showFootnote=(record,row)=>{
    const f=byNumber(record.accession);
    return footnotes(f,row.balanceNotes.map(v=>v.id),row.balanceNotes.map(v=>v.id));
  };
  // Keep the numbers intact for copying and speech. Tint only the differing suffix.
  const closing=number(p.closing), opening=number(n.opening);
  let prefix=0;
  while(prefix<closing.length && closing[prefix]===opening[prefix])prefix++;
  if(closing.length!==opening.length)prefix=0;
  const line=(record,row,previous)=>{
    const f=byNumber(record.accession), balance=previous?closing:opening;
    const label=previous?tr('上一笔交易后','After prior trade'):tr('下一笔交易前','Before next trade');
    const math=previous?tr('申报余额','Reported'):number(row.after)+(row.change>0?' − ':' + ')+number(Math.abs(row.change));
    const id=previous?'priorRows':'nextRows';
    const title=f.footnotes.length?tr('第 '+row.row+' 行和脚注','Row '+row.row+' & notes'):tr('查看第 '+row.row+' 行','See row '+row.row);
    return `<section class="calc">
      <div class="row"><span>${label}</span><strong${c.delta?' class="difference" style="--digits:'+(balance.length-prefix)+'"':''}>${balance}</strong></div>
      <div class="row meta"><span>${esc(row.date)} · ${esc(action(row.code))} ${previous?signed(row.change):''}</span><span class="basis">${math}</span></div>
      <div class="row filings">
        <button class="flat" type="button" aria-expanded="false" aria-controls="${id}" aria-label="${esc(label+' · Form '+f.form+' · '+title)}">${title}</button>
        ${fileLink(f)}
      </div>
      ${showFootnote(record,row)}
      <div id="${id}" hidden>${formDetail(f,row.row)}
      ${record.originals?.map(o=>`<p>${tr('被修订的原表','Amended original')} · ${fileLink(byNumber(o.accession))}</p>`).join('')||''}</div>
    </section>`;
  };
  return `<div><div class="meta">${esc(c.owner.name)} · ${esc(n.title)}</div><h1><mark>${gap}</mark></h1></div>
    <div>${line(p,a,true)}${line(n,b,false)}</div>
    ${reverse?`<p class="flag">${tr('申报顺序与交易顺序相反，先核对修订记录。','Filing order differs from trade order. Check amendments first.')}</p>`:''}
    ${gapLead(c)}
    ${c.coverageIssues.some(s=>!s.startsWith('filing order'))?`<p class="small">${tr('这段时间可能还有其他申报。','The interval may contain other filings.')}</p>`:''}
    ${c.delta?`<details id="followUp"><summary>${tr('后来还有申报吗？','Any later filings?')}</summary>
        <p class="small">${tr('只看 '+through+' 之后、截至 '+cutoff+' 的记录。','After '+through+' through '+cutoff+'.')}</p>
        ${others.length?`<p class="small" id="otherOwners">${tr(
          '有 '+others.length+' 份属于其他申报人，不能用来核对这笔余额。例如 ',
          others.length+' filing'+(others.length===1?' is':'s are')+' for different owners. Their balances cannot explain this gap. For example, ')}
          ${esc(ownerName(others[0]))} · ${fileLink(others[0])}</p>`:''}
        <p class="small">${tr(`此人之后的申报有 ${later.length} 份。只列本次读到的，差额仍待核实。`,`${later.length} later filings for this owner in this set. The gap remains open.`)}</p>
        ${later.map(f=>`<div class="row">${fileLink(f)}<button class="flat" data-read="${esc(f.accession)}">${tr('查这一份','Read')}</button></div>`).join('')}
        ${data.records||data.live?`<button data-live="${esc(data.ticker)}">${tr('查到今天','Check through today')}</button>`:''}
      </details>`:''}`;
}
function pairOptions(){
  const list=result.trace.checks.map((c,i)=>({c,i})).sort((a,b)=>Boolean(b.c.delta)-Boolean(a.c.delta));
  if(!list.length)return '';
  return `<label>${tr('换一对申报表','Choose a pair')}<select id="pair">
    ${current==null?'<option>—</option>':''}
    ${list.map(({c,i})=>`<option value="${i}"${current===i?' selected':''}>${c.delta?signed(c.delta):'✓'}　${esc(c.owner.name)} · ${esc(c.next.rows[0].date)}</option>`).join('')}
    </select></label>`;
}
function filingOptions(){
  const opts=result.forms.map((f,i)=>`<option value="${i}"${f===selectedForm?' selected':''}>${esc(f.filingDate||f.periodOfReport)} · ${esc(ownerName(f))} · ${esc(f.form)}</option>`).join('');
  return `<label>${tr('选一份表，查每笔交易','Inspect a single filing')}<select id="one">
    ${selectedForm?'':'<option value="">—</option>'}${opts}</select></label>`;
}
function displayCoverage(){
  const s=result.summary, groups=new Map();
  for(const row of result.trace.skipped)groups.set(row.reason,(groups.get(row.reason)||0)+1);
  return `<details id="range"><summary>${tr('查了哪些表，跳过了哪些？','Coverage and exclusions')}</summary>
    <p>${esc(data.name)} · ${esc(data.cik)}</p>
    <p>${summaryText()}</p>
    ${data.records?`<p>${tr(`缓存索引列出 ${s.listed} 份。缺 ${s.missing} 份 XML，另有 ${s.otherIssuer} 份属于其他发行人。`,
      `Index lists ${s.listed}. Missing ${s.missing} XML files. Another ${s.otherIssuer} concern other issuers.`)}
      ${data.archives?tr('更早的索引未读取。','Older indexes were not loaded.'):''}</p>`:''}
    ${data.coverage?`<p>${esc(data.coverage)}</p>`:''}
    <p class="small">${tr('只比同一公司、同一人、同名证券的直接持股。按交易日排序，按申报日截断。仅看表一整数股，期权等另算。','Pairs require the same issuer, owner and security title. Sorted by trade date and cut off by filing date. Direct, whole Table I shares only. Options stay separate.')}</p>
    ${result.trace.superseded?`<p>${tr('可完整替换原表的修订','Complete amendments')} · ${result.trace.superseded}</p>`:''}
    ${[...groups].map(([reason,count])=>`<div class="row small"><span>${esc(tr(reasons[reason]||reason,reason))}</span><b>${count}</b></div>`).join('')}
    ${result.trace.skipped.length?`<details><summary>${tr('看跳过的原表','See excluded sources')}</summary><div id="items">
      ${result.trace.skipped.map(o=>`<div class="deal">${fileLink(byNumber(o.accession))}<p class="small">${esc(o.accession)} · ${esc(tr(reasons[o.reason]||o.reason,o.reason))}</p></div>`).join('')}
    </div></details>`:''}
  </details>`;
}


function jump(id='answer'){ $(id).scrollIntoView?.({block:'start'}); }
function msg(message=''){ $('notice').textContent=message;if(message)jump('notice'); }
function draw(){
  const s=result.summary, c=result.trace.checks[current];
  let body='';
  if (c) body=pairView(c);
  else {
    if(!s.comparisons){
      body=`<h1>${!s.observed?tr('没有读到申报表','No filings loaded'):s.undated?tr('先看单张表','One filing at a time'):tr('暂时没有可比的两张表','No comparable pair')}</h1>
        <p>${s.undated?tr('申报日期未填全，补上后再跨表比较。','Add the filing dates to compare reports.'):tr('可以换日期、查其他公司，或导入同一人前后的两份表。','Try another date, company or two forms from the same owner.')}</p>`;
    }
    if(selectedForm) body+=formDetail(selectedForm);
  }
  for(const id of ['answer','watch','controls']) $(id).hidden=false;
  $('answer').innerHTML=`<article class="paper">
    <div class="row"><b>${esc(data.ticker)}</b><span class="meta">${sourceName()}${s.undated?'':' · '+tr('截至 ','Through ')+esc(cutoff)}</span></div>
    ${body}
    ${s.undated?`<button id="addDate">${tr('补填申报日期','Set filing dates')}</button>`:''}
    <div class="small">${summaryText()}</div>
    ${pairOptions()}
    ${result.forms.length?filingOptions():''}
  </article>`;
  $('controls').innerHTML=`<details id="filter"><summary>${tr('换日期或查最新申报','Change date or check for updates')}</summary>
    <div class="bar"><label>${tr('申报截止日','Filing cutoff')}<input type="date" id="date" max="${today}" value="${esc(cutoff)}"></label>
    <button id="dateGo">${tr('按日期查','Apply')}</button>
    ${!data.imported?`<button data-live="${esc(data.ticker)}">${tr('查到今天','Check through today')}</button>`:''}</div>
    ${data.records?`<p class="small">${tr('样本的最新索引记录','Latest index record in this sample')} · ${esc(data.latest)}</p>`:''}
    ${data.imported?`<button id="editDates">${tr('填写每张表的日期','Set each filing date')}</button>`:''}
  </details>`+displayCoverage();
  if(data.records&&(c||selectedForm)){
    const link=new URL(location.href);
    link.search=new URLSearchParams({ticker:data.ticker,asof:cutoff,lang:english?'en':'zh',
      ...c?{previous:c.previous.accession,next:c.next.accession}:{filing:selectedForm.accession}});
    link.hash='';
    const a=document.createElement('a');
    a.className='small';a.href=link.href;a.textContent=tr('这次核对的链接','Link to this check');
    a.style.display='inline-block';$('answer').firstElementChild.append(a);
  }
  for(const button of $('answer').querySelectorAll('.filings [aria-controls]')){
    button.onclick=()=>{
      const panel=$(button.getAttribute('aria-controls'));
      panel.hidden=!panel.hidden;
      button.setAttribute('aria-expanded',String(!panel.hidden));
    };
  }
  if($('pair'))$('pair').onchange=e=>{current=Number(e.target.value);selectedForm=null;draw();jump()};
  if($('one'))$('one').onchange=e=>readForm(result.forms[e.target.value]);
  $('dateGo').onclick=()=>{
    const d=$('date').value;
    if(!validDate(d)||d>today)return msg(tr('请选择有效的申报日期。','Choose a valid filing date.'));
    if(data.live||data.records&&d>data.latest&&localServer)query(data.ticker,d,true);
    else{useData(data,d);jump()}
  };
  if($('addDate'))$('addDate').onclick=()=>{openPane('import');jump('staging')};
  if($('editDates'))$('editDates').onclick=()=>{openPane('import');jump('staging')};
  const timeline=$('timeline');
  timeline.hidden=document.querySelector('[data-home]').hidden||!!data.imported;
  const disclosed=c?[c.previous.filingDate,c.next.filingDate].sort().at(-1):selectedForm?.filingDate||cutoff;
  const filing=selectedForm?.accession||[c?.previous,c?.next].find(x=>x?.filingDate===disclosed)?.accession;
  timeline.href='../insider/index.html?'+new URLSearchParams({ticker:data.ticker,asof:disclosed,lang:english?'en':'zh',
    ...(filing?{form:filing}:{}),...(data.live?{view:'live'}:{})});
  timeline.textContent=tr('回到披露当天','Open timeline');
  const follow=document.querySelector('[data-watch]');
  follow.href='../index.html?watch=sec&lang='+(english?'en':'zh')+(!data.imported?'&ticker='+encodeURIComponent(data.ticker)+'&asof='+encodeURIComponent(cutoff):'')+'#watch';
}
function readForm(f){
  if(!f)return;
  selectedForm=f;current=null;draw();jump();
}
function stop(){
  loadId++;
  request?.abort();request=null;
  $('go').disabled=false;
}
function useData(snapshot,d=undefined){
  stop(); msg();
  data=snapshot;
  cutoff=d||data.latest||today;
  if(data.records && cutoff>data.latest){
    cutoff=data.latest;
    msg(tr('离线样本只有截至 '+cutoff+' 的记录。','Sample ends on '+cutoff+'.'));
  }
  result=report(data,cutoff);
  const gap=result.trace.checks.findIndex(c=>c.delta);
  current=gap>=0?gap:result.summary.comparisons?0:null;
  selectedForm=current==null?result.forms[0]:null;
  $('ticker').value=data.imported?'':data.ticker;
  draw(); help();
}
function help(ticker=data.ticker){
  const t=tickRE.test(ticker)?ticker:'RGTI';
  $('help').innerHTML=`<p>${localServer?
    tr('输入股票代码即可查询。查样本公司的新文件，选「查到今天」。','Search a ticker. For a sample company, choose “Check through today” to fetch new filings.'):
    tr('离线可查五家样本公司，也可导入其他公司的 XML。按代码联网查询需要从本地服务打开。','This offline file includes five samples. Import XML for any issuer. Live ticker searches need the local service.')}</p>
    <p>${tr('也可以在 Uncle Watch 源码目录运行，联网前先在本地配置 SEC_USER_AGENT。','Or run from the Uncle Watch source directory. Set SEC_USER_AGENT locally before going online.')}</p>
    <pre>node uncle.mjs trace ${esc(t)} --history --limit all --json</pre>
    <p class="small">${tr('只查已有缓存，可在命令末尾加 --offline。','Append --offline for cached files only.')}</p>`;
}
function openPane(id){
  $(id).open=true;jump(id);
}
function getSymbol(raw){
  const q=raw.trim().toUpperCase();
  const hit=samples.filter(s=>q===s.ticker || q.length>2&&s.name.toUpperCase().includes(q));
  return hit.length===1?hit[0].ticker:q;
}
async function query(raw,asof,force=false){
  stop();msg();
  const ticker=getSymbol(raw);
  if(!tickRE.test(ticker))return msg(tr('请输入股票代码，比如 IONQ。','Enter a ticker such as IONQ.'));
  if(asof && (!validDate(asof)||asof>today))return msg(tr('截止日期无效。','Invalid cutoff.'));
  const sample=byTicker(ticker);
  $('ticker').value=ticker;
  if(sample&&!force&&(!asof||asof<=sample.latest||!localServer)){useData(sample,asof);return}
  if(!localServer){
    if(data.ticker!==ticker)for(const id of ['answer','watch','controls']) $(id).hidden=true;
    msg(tr(ticker+' 暂无联网结果。可导入 XML，或查看下方的查询命令。',ticker+' needs the local service. Import XML or see the command below.'));
    help(ticker);$('how').open=true;return;
  }
  const id=loadId;
  request=new AbortController();
  const timer=setTimeout(()=>{if(loadId===id)request?.abort()},90000);
  try {
    $('go').disabled=true;
    msg(tr('正在查 '+ticker+' 的申报…','Loading filings for '+ticker+'…'));
    const resp=await fetch('/api/filings?'+new URLSearchParams({ticker,...asof?{asof}:{}}),{signal:request.signal});
    const payload=await resp.json();
    if(id!==loadId)return;
    if(!resp.ok||payload.ticker!==ticker||!Array.isArray(payload.forms))throw Error(payload.error||tr('查不到这家公司的申报。','No filings returned.'));
    const date=asof||payload.asof||today;
    if(!validDate(date)||date>today)throw Error(tr('返回的日期无效。','Invalid filing date.'));
    const seen=new Set(),forms=[];
    for(const row of payload.forms){
      if(!validDate(row.filed)||!secUrl(row.url)||!/^\d{10}-\d{2}-\d{6}$/.test(row.accession))throw Error(tr('申报日期或原文链接无效。','Invalid filing metadata.'));
      if(row.filed>date||seen.has(row.accession))continue;
      seen.add(row.accession);
      const f=readXML(row.xml,{filingDate:row.filed,accession:row.accession,url:row.url});
      if(forms.length&&f.issuerCik!==forms[0].issuerCik)throw Error(tr('查询混入了其他发行人。','Mixed issuers in response.'));
      forms.push(f);
    }
    useData({ticker,forms,live:true,cik:forms[0]?.issuerCik,name:forms[0]?.issuerName,coverage:payload.coverage},date);
  }catch(e){
    if(id!==loadId)return;
    if(data.ticker!==ticker)for(const key of ['answer','watch','controls']) $(key).hidden=true;
    msg(tr('未能更新 '+ticker+'。','Could not update '+ticker+'.')+' '+e.message);
    help(ticker);$('how').open=true;
  }finally{
    clearTimeout(timer);
    if(id===loadId)$('go').disabled=false;
  }
}


function readXML(xml,meta) {
  const invalid=()=>{throw Error(tr('请选择原始 Form 4 或 4/A 的 XML。','Choose an original Form 4 or 4/A XML file.'))};
  if(typeof xml!=='string'||!xml.trim()||/<!DOCTYPE|<!ENTITY/i.test(xml))invalid();
  const doc=new DOMParser().parseFromString(xml.trim(),'application/xml');
  if(doc.documentElement.localName!=='ownershipDocument'||doc.getElementsByTagName('parsererror').length)invalid();
  // Canonicalize namespaced tags, escape text and discard processing instructions.
  function canonical(node){
    const name=node.localName;
    if(!/^[a-z][\w.-]*$/i.test(name))invalid();
    let attrs='';
    if(name==='footnote'||name==='footnoteId'){
      const id=node.getAttribute('id');
      if(!/^[\w.-]+$/.test(id||''))invalid();
      attrs=' id="'+id+'"';
    }
    const text=node.children.length?[...node.children].map(canonical).join(''):esc(node.textContent.trim());
    return '<'+name+attrs+'>'+text+'</'+name+'>';
  }
  const clean=canonical(doc.documentElement);
  const form=tag(clean,'documentType');
  if(!['4','4/A'].includes(form))invalid();
  const f=parseFiling(clean,{...meta,form});
  if(!/^[1-9]\d{0,9}$/.test(f.issuerCik)|| !f.owners.length ||
    f.owners.some(o=>!/^[1-9]\d{0,9}$/.test(o.cik)) || !validDate(f.periodOfReport))invalid();
  for(const o of f.owners)o.name=xmlText(o.name);
  f.issuerName=xmlText(f.issuerName);
  for(const t of f.transactions)t.securityTitle=xmlText(t.securityTitle);
  return f;
}
function stage(entries,example=false){
  if(!entries.length)return;
  const forms=[];
  for(const [i,{name,xml}] of entries.entries()){
    const named=name.match(/^(\d{4}-\d{2}-\d{2})_(\d{10}-\d{2}-\d{6})\.xml$/);
    const filingDate=named&&validDate(named[1])?named[1]:'';
    const accession=named?.[2]||'local-'+(i+1);
    const f=readXML(xml,{filingDate, accession,raw:xml,originalLabel:name});
    if(forms.length && forms[0].issuerCik!==f.issuerCik)throw Error(tr('一次请选择同一家公司的表。','Select one issuer at a time.'));
    if(forms.some(g=>g.accession===accession||g.raw.trim()===xml.trim()))throw Error(tr('同一张表被重复选中了。','Duplicate filing.'));
    if(example)f.url=byTicker('RGTI').records.find(r=>r[1]===accession)?.[5];
    forms.push(f);
  }
  staging=forms;
  drawStaging();applyStaging();
}
function drawStaging(){
  if(!staging.length)return;
  $('staging').innerHTML=`<section class="spaced soft">
  <p>${tr('按 SEC 页面上的 Filing Date 填写。文件名含日期时已预填，请核对。','Use the SEC Filing Date. Check any dates filled from filenames.')}</p>
  <div class="grid">${staging.map((f,i)=>`<label>${esc(f.originalLabel)} · ${esc(ownerName(f))}
    <input type="date" max="${today}" data-date="${i}" value="${esc(f.filingDate)}"></label>`).join('')}</div>
  <button id="compare" class="primary">${tr('重新核对','Compare again')}</button></section>`;
  $('compare').onclick=applyStaging;
}
function applyStaging(){
  const forms=staging.map((f,i)=>({...f,filingDate:document.querySelector('[data-date="'+i+'"]').value}));
  if(forms.some(f=>f.filingDate && (!validDate(f.filingDate)||f.filingDate>today||f.filingDate<f.periodOfReport))){
    return msg(tr('申报日应在报告期起始日与今天之间。','Use filing dates between the report date and today.'));
  }
  const f=forms[0];
  useData({forms,imported:true,ticker:f.issuerSymbol||f.issuerCik,cik:f.issuerCik,name:f.issuerName,
    coverage:tr('只覆盖本次导入的文件。','Only the files in this import.')});
  jump();
}
async function loadFiles(files){
  try{
    const entries=await Promise.all([...files].map(async f=>({name:f.name,xml:await f.text()})));
    stage(entries);
  }catch(e){msg(e.message)}
}
$('files').onchange=e=>{loadFiles(e.target.files);e.target.value=''};
$('paste').onclick=()=>{
  const xml=$('xml').value.trim();
  if(!xml)return msg(tr('先粘贴一份 XML。','Paste an XML file first.'));
  try{
    const entries=xml.split(/(?<=<\/ownershipDocument>)\s*(?=<\?xml|<ownershipDocument)/).map((xml,i)=>({name:'Form 4 · '+(i+1),xml}));
    stage(entries);
  }catch(e){msg(e.message)}
};
$('example').onclick=()=>{try{stage(pack.sample,true)}catch(e){msg(e.message)}};
document.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files')){e.preventDefault();$('drop').classList.add('active')}});
document.addEventListener('dragleave',()=>$('drop').classList.remove('active'));
document.addEventListener('drop',e=>{
  if(!e.dataTransfer?.files.length)return;
  e.preventDefault();$('drop').classList.remove('active');$('import').open=true;loadFiles(e.dataTransfer.files);
});
function download(name,data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function audit(){
  const full=samples.map(s=>report(s,s.latest)), sums=full.map(r=>r.summary);
  const total=key=>sums.reduce((a,s)=>a+s[key],0);
  const leads=full.flatMap(r=>r.trace.checks.filter(c=>c.delta).map(c=>{
    const clue=reviewGap(r,c);
    const label=clue?.kind==='amendment'?tr('脚注有等额调整','Matching amendment'):
      clue?.kind==='filingOrder'?tr('换成申报顺序能接上','Reconciles in filing order'):tr('待查','Open');
    const link=new URL(location.href);
    link.search=new URLSearchParams({lang:english?'en':'zh',ticker:r.summary.ticker,asof:r.summary.asOf,
      previous:c.previous.accession,next:c.next.accession});
    link.hash='';
    return '<div class="deal"><a href="'+esc(link.href)+'">'+esc(r.summary.ticker+' · '+c.owner.name)+' · '+signed(c.delta)+'</a><div class="small">'+label+'</div></div>';
  }));
  $('audit').innerHTML=`<section class="spaced">
    <p>${tr('对缓存里有索引的全部公司，用同一条规则重新核对。','The same rule was run on every issuer in this cache.')}</p>
    <p class="soft">${tr(`${total('observed')} 份表，能比 ${total('comparisons')} 对。${total('gaps')} 对有差额，其中 ${total('reversed')} 对的申报顺序与交易顺序相反。`,`${total('observed')} forms · ${total('comparisons')} pairs · ${total('gaps')} gaps, including ${total('reversed')} with reversed filing order.`)}</p>
    ${sums.map(s=>`<div class="row deal"><button data-t="${s.ticker}">${s.ticker}</button><div>
      <div>${s.comparisons?tr(`${s.comparisons} 对可比，${s.gaps} 对有差额`,`${s.comparisons} pairs · ${s.gaps} gaps`):tr('没有可比的两张表','No comparable pair')}</div>
      <div class="meta">${s.asOf} · ${tr(`读到 ${s.observed} 份，缺 ${s.missing} 份`,`${s.observed} used · ${s.missing} missing`)}</div></div></div>`).join('')}
    <p class="small">${tr('这些公司来自已有缓存。差额只表示两个数字不相等，尚无独立复核结果，误报率未知。','The cache is a selected sample. Unequal balances alone do not establish an error. False-positive rate unknown without independent review.')}</p>
    <details id="leads"><summary>${tr('逐对看差额线索','Inspect each gap')}</summary>
      <p class="small">${tr('同一份表可能影响前后两对。下面列出能复算的线索，保留全部差额。','One filing may affect two comparisons. These leads leave every gap on record.')}</p>
      ${leads.join('')}</details>
    <div id="simulate"></div><button id="all">${tr('导出全部比较和跳过原因','Export checks and exclusions')}</button>
  </section>`;
  demoOmission();
  $('all').onclick=()=>download('uncle-watch-batch.json',full.map(r=>({summary:r.summary,trace:r.trace,
    leads:r.trace.checks.filter(c=>c.delta).map(c=>({previous:c.previous.accession,next:c.next.accession,lead:reviewGap(r,c)}))})));
}


let statements=pack.notes;
function proxies(){
  const proxy=reconcile(statements[currentNote]);
  const tally=(r,label)=>{
    const calc=r.check;
    const text=calc.state==='skip'?tr('明细不足','Incomplete breakdown'):calc.state==='match'?tr('相符','Match'):tr('差额 ','Difference ')+signed(calc.gap);
    const labels={options:'期权',common:'普通股',trust:'信托',rsus:'限制性股票单位',warrants:'认股权证'};
    return `<div class="deal">
      <div class="row"><b>${esc(label)}${r.note?' · '+tr('注 ','Note ')+r.note:''}</b>
        <span class="${calc.state==='gap'?'flag':''}">${text}</span></div>
      <p>${tr('表内','Reported')} ${number(r.total)}${calc.sum==null?'':' · '+tr('明细合计 ','Sum ')+number(calc.sum)}</p>
      <p class="small">${Object.entries(r.parts||{}).map(([k,v])=>esc(tr(labels[k]||k,k))+' '+number(v)).join(' + ')}</p>
    </div>`;
  };
  const g=proxy.group;
  $('proxies').innerHTML=`<section class="spaced">
    <label>${tr('逐份核对人工摘录的持股表','Check a transcribed ownership table')}
      <select id="proxy">${statements.map((s,i)=>`<option value="${i}"${i===currentNote?' selected':''}>${esc(s.ticker+' · '+s.filed+' · '+s.form)}</option>`).join('')}</select></label>
    ${sourceLink(proxy.url,tr('查看原表','Open filing')+(proxy.pages?' · p. '+proxy.pages:''))}
    ${tally(g,tr('合计','Group'))}
    <p class="small">${tr(`有数字的 ${g.numericCount} 行加起来是 ${number(g.numericSubtotal)} 股。`,`${g.numericCount} numeric rows add up to ${number(g.numericSubtotal)} shares. `)}
    ${g.rollupCheck.state==='skip'?tr('无法核对全体成员。','Cannot verify all members.'):tr('与合计相差 ','Difference from total ')+signed(g.rollupCheck.gap)}</p>
    ${proxy.rows.filter(r=>r.check.state==='gap').map(r=>tally(r,r.name)).join('')}
    <details><summary>${tr('查看所有人','All members')}</summary>${proxy.rows.map(r=>tally(r,r.name)).join('')}</details>
    <button id="jsonSample">${tr('下载这份表作为模板','Download JSON template')}</button>
    <label>${tr('导入自己的持股表 JSON','Import your own statement JSON')}<input type="file" id="jsonProxy" accept=".json"></label>
    <div id="proxyError" class="small" role="status"></div>
  </section>`;
  $('proxy').onchange=e=>{currentNote=Number(e.target.value);proxies()};
  $('jsonSample').onclick=()=>download('proxy.json',{snapshots:[statements[currentNote]]});
  $('jsonProxy').onchange=async e=>{
    try {
      const doc=JSON.parse(await e.target.files[0].text());
      reconcileFile(doc);
      statements=[...pack.notes,...doc.snapshots];currentNote=pack.notes.length;proxies();
    }catch(err){$('proxyError').textContent=tr('请按模板填写。','Use the template format. ')+err.message}
  };
}
function language(){
  document.documentElement.lang=english?'en':'zh-CN';
  document.title='Uncle Watch · '+tr('核对持股变化','Compare two filings');
  $('lang').textContent=tr('English','中文');
  $('lang').lang=english?'zh-CN':'en';
  $('ticker').placeholder=tr('股票代码或样本公司名','Ticker or sample company');
  $('ticker').setAttribute('aria-label',$('ticker').placeholder);
  document.querySelector('[data-home]').textContent=tr('四个项目','All projects');
  document.querySelector('[data-home]').href='../index.html?lang='+(english?'en':'zh');
  document.querySelector('[data-watch]').textContent=tr('追踪新文件','Watch filings');
  for(const n of document.querySelectorAll('[data-en]')){
    n.dataset.zh??=n.textContent;
    n.textContent=tr(n.dataset.zh,n.dataset.en);
  }
  $('companies').innerHTML=samples.map(s=>`<option value="${s.ticker}">${esc(s.name)}</option>`).join('');
  if(result){if(!$('answer').hidden)draw();help(getSymbol($('ticker').value))}
  if(staging.length){
    staging.forEach((f,i)=>{f.filingDate=document.querySelector('[data-date="'+i+'"]').value});drawStaging();
  }
  proxies();audit();
}
$('lang').onclick=()=>{english=!english;language()};
$('export').onclick=()=>download('uncle-watch-'+(tickRE.test(data.ticker)?data.ticker:'files')+'-'+cutoff+'.json',{
  summary:result.summary,coverage:data.coverage,trace:result.trace,
  forms:result.forms.map(f=>({accession:f.accession,filingDate:f.filingDate,form:f.form,url:f.url,
    owner:ownerName(f),issuerCik:f.issuerCik,amounts:amounts(f),rows:f.transactions,footnotes:f.footnotes}))
});
$('search').onsubmit=e=>{e.preventDefault();query($('ticker').value)};
document.addEventListener('click',e=>{
  const d=e.target.dataset;
  if(d.t){useData(byTicker(d.t));window.scrollTo?.(0,0)}
  if(d.live)query(d.live,undefined,true);
  if(d.read)readForm(byNumber(d.read));
  if(d.raw){
    const f=byNumber(d.raw);
    if(f?.raw) {
      if($('rawView'))$('rawView').remove();
      const pre=document.createElement('pre');pre.id='rawView';pre.textContent=f.raw;
      e.target.parentElement.after(pre);
    }
  }
});
function anchor(){
  const id=location.hash.slice(1);
  if(['import','notes','batch','how'].includes(id))openPane(id);
  if(id==='search'){$('ticker').focus();$('ticker').select()}
}
$('upload').onclick=()=>openPane('import');
window.addEventListener('hashchange',anchor);
language();
useData(byTicker('RGTI'));
if(params.has('ticker')||params.has('asof')){
  query(params.get('ticker')||'RGTI',params.get('asof')).then(()=>{
    if(!data.records||$('answer').hidden)return;
    if(params.has('previous')&&params.has('next')){
      const i=result.trace.checks.findIndex(c=>c.previous.accession===params.get('previous')&&c.next.accession===params.get('next'));
      if(i>=0){current=i;selectedForm=null;draw()}
      else msg(tr('这组表不在当前样本中。','This pair is missing from the current sample.'));
    }else if(params.has('filing')){
      const f=byNumber(params.get('filing'));
      if(f){selectedForm=f;current=null;draw()}
      else msg(tr('这份表不在当前样本中。','This filing is missing from the current sample.'));
    }
    anchor();
  });
}
anchor();


function demoOmission(){
  const examples=samples.flatMap(s=>omissionTest(report(s,s.latest)));
  const count=examples.filter(x=>x.hiddenDelta!==0).length;
  const pick=examples.find(x=>x.ticker==='QUBT'&&x.hiddenDelta)||examples[0];
  if(!pick)return;
  let included=false;
  function compare(){
    const [a,b,c]=pick.endpoints;
    const show=(f,i)=>`<div class="deal row"><span>${sourceLink(f.url,f.filed)}</span><strong>${i===0?number(f.closing):i===2?number(f.opening):number(f.opening)+' → '+number(f.closing)}</strong></div>`;
    $('simulate').innerHTML=`<section class="spaced soft">
      <h3>${tr('试一次漏掉中间一张表','What if the middle filing is missing?')}</h3>
      <div>${esc(pick.ticker+' · '+pick.owner)}
      <p class="small">${tr('比较第一张的期末数和最后一张的期初数。','Compare the first closing balance to the last opening balance.')}</p>
      ${show(a,0)}${included?show(b,1):''}${show(c,2)}</div>
      <p><b>${included?tr('补回后，两次都对上了。','Both pairs reconcile.'):tr('中间差了 ','Gap ')+signed(pick.hiddenDelta)}</b></p>
      <button id="restore">${included?tr('再藏起来','Hide it again'):tr('补回中间那张表','Restore the missing filing')}</button>
      <p class="small">${tr(`把 ${examples.length} 组本来能对上的连续三张表各藏掉中间一张，${count} 组就出现了差额。这是模拟漏表，不能用来估计实际误报率。`,
        `Hiding the middle filing in each of ${examples.length} matching triples produced ${count} gaps. This simulates missing data. It cannot estimate the actual false-positive rate.`)}</p>
      <button class="flat" id="getDemo">${tr('下载模拟明细','Export simulations')}</button>
    </section>`;
    $('restore').onclick=()=>{included=!included;compare();jump('simulate')};
    $('getDemo').onclick=()=>download('missing-filing-simulation.json',examples);
  }
  compare();
}
