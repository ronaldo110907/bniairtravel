// Run with Playwright installed (or NODE_PATH pointing at the desktop bundled packages).
// All data and API calls are synthetic; this never connects to Supabase.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ts = require('typescript');
const { chromium } = require('playwright');
const JSZip = require('jszip');
const root = process.cwd(), graph = {};
const mocks = {
  '@/lib/auth/client': 'exports.assertAdminSession=async()=>{if(window.failAuth)throw Error("인증 실패")};',
  '@/lib/supabase': `exports.supabase={from(){return {insert:async row=>{if(window.failInsert)return {error:{message:'test'}};window.fixtureRows.push({...row,id:String(window.fixtureRows.length+1),created_at:new Date().toISOString()});window.inserts++;return {error:null}}}}};`,
  'jszip': 'module.exports=window.JSZip;',
  'react-to-print': `exports.useReactToPrint=opts=>()=>{opts.onBeforePrint().then(()=>{window.prints.push({text:opts.contentRef.current.innerText,values:[...opts.contentRef.current.querySelectorAll('input')].map(e=>e.value)});opts.onAfterPrint();}).catch(e=>opts.onPrintError('onBeforePrint',e))};`,
};
function add(file) {
  if (graph[file]) return file;
  let code = fs.readFileSync(file, 'utf8');
  if (/\.tsx?$/.test(file)) code = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  graph[file] = { code, deps: {} };
  for (const m of code.matchAll(/require\(["']([^"']+)["']\)/g)) {
    const name = m[1];
    if (mocks[name]) { graph[name] = { code: mocks[name], deps: {} }; graph[file].deps[name] = name; continue; }
    const q = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(file), name);
    const resolved = name.startsWith('@/') || name.startsWith('.') ? ['.ts', '.tsx', '', '.js'].map(e => q + e).find(fs.existsSync) : require.resolve(name, { paths: [path.dirname(file)] });
    graph[file].deps[name] = add(resolved);
  }
  return file;
}
const modal = add(path.join(root, 'components/InvoiceModal.tsx'));
const generator = add(path.join(root, 'lib/invoiceHwpx.ts'));
const react = add(require.resolve('react')), client = add(require.resolve('react-dom/client'));
let script = 'const graph=' + JSON.stringify(graph) + ';const cache={};function load(id){if(cache[id])return cache[id];const m={exports:{}};cache[id]=m.exports;new Function("require","module","exports","process",graph[id].code)(n=>load(graph[id].deps[n]),m,m.exports,{env:{NODE_ENV:"production"}});return cache[id]=m.exports;}';
script += `window.inserts=0;window.prints=[];window.fixtureRows=[{id:'old',reservation_id:'demo',invoice_type:'deposit',amount:location.search==='?extras'?4400000:100000,created_at:'2026-10-01T00:00:00Z'}];
const realFetch=window.fetch;window.fetch=async(url,options={})=>{if(String(url).includes('/templates/'))return window.failTemplate?new Response('',{status:500}):realFetch(url,options);return Response.json({invoices:[...window.fixtureRows].reverse()})};
window.hwpx=load(${JSON.stringify(generator)});const React=load(${JSON.stringify(react)}),DOM=load(${JSON.stringify(client)}),Modal=load(${JSON.stringify(modal)}).default;
function App(){const[open,setOpen]=React.useState(true);return React.createElement('main',null,React.createElement('button',{onClick:()=>setOpen(true)},'다시 열기'),React.createElement(Modal,{open,onClose:()=>setOpen(false),reservation:{id:'demo',name:'가상단체',product:'테스트 상품',departure_date:'2027-01-17',departure_id:'demo',departure_price:999000,people:[{id:'1',name:'샘플 가'},{id:'2',name:'샘플 나'},{id:'3',name:'샘플 인솔자',is_guide:true}]}}))}DOM.createRoot(document.getElementById('root')).render(React.createElement(App));`;
const server = http.createServer((req, res) => {
  if (req.url === '/bundle.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(script); }
  else if (req.url === '/jszip.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(fs.readFileSync(require.resolve('jszip/dist/jszip.min.js'))); }
  else if (req.url === '/templates/invoice-master.hwpx') res.end(fs.readFileSync('public/templates/invoice-master.hwpx'));
  else res.end('<!DOCTYPE html><meta charset="utf-8"><style>img{display:none}table{width:100%}td{padding:3px}button,input{margin:3px}</style><div id="root"></div><script src="/jszip.js"></script><script src="/bundle.js"></script>');
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage();
    const dialogs = []; page.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const url = `http://127.0.0.1:${server.address().port}`;
    const charge = () => page.getByRole('textbox', { name: '이번 청구금액', exact: true });
    const submit = () => page.getByRole('button', { name: 'HWPX 다운로드&저장', exact: true });
    async function ready() { await page.goto(url); await submit().waitFor(); await page.waitForFunction(() => !document.querySelector('button.bg-emerald-600').disabled); }
    async function download(button) { const promise = page.waitForEvent('download'); await button.click(); const d = await promise; return fs.readFileSync(await d.path()); }
    async function inspect(bytes) { const zip = await JSZip.loadAsync(bytes); return zip.file('Contents/section0.xml').async('string'); }
    await ready();
    await charge().fill('400000');
    const bytes = await download(submit());
    const xml = await inspect(bytes);
    const invoiceZip = await JSZip.loadAsync(bytes);
    const header = await invoiceZip.file('Contents/header.xml').async('string');
    assert.match(header, /color="#2563EB"/);
    assert.equal(await page.evaluate(({xml,header})=>{
      const doc=new DOMParser().parseFromString(xml,'application/xml'), head=new DOMParser().parseFromString(header,'application/xml');
      return [...doc.getElementsByTagNameNS('*','pageBorderFill')].every(page=>{
        const border=[...head.getElementsByTagNameNS('*','borderFill')].find(b=>b.getAttribute('id')===page.getAttribute('borderFillIDRef'));
        return ['leftBorder','rightBorder','topBorder','bottomBorder'].every(side=>border?.getElementsByTagNameNS('*',side)[0]?.getAttribute('color')==='#2563EB');
      });
    },{xml,header}),true);
    assert.match(xml, /청구 2명/); assert.match(xml, /1,998,000/); assert.match(xml, /1,498,000/);
    assert.match(xml, /추후 청구 잔액/);
    assert.match(xml, /100,000/); assert.match(xml, /400,000/);
    assert.equal((xml.match(/binaryItemIDRef="invoiceStamp"/g) || []).length, 1);
    assert.equal((xml.match(/binaryItemIDRef="invoiceHeader"/g) || []).length, 3);
    assert.ok(!xml.includes('샘플고객') && !xml.includes('{{invoiceSubtitle}}'));
    await page.waitForFunction(() => window.inserts === 1);
    assert.equal(await charge().inputValue(), '');
    const again = await download(page.getByRole('button', { name: 'HWPX 다시 받기' }));
    assert.equal(await inspect(again), xml);
    await page.getByRole('button', { name: '다시 인쇄', exact: true }).click();
    await page.waitForFunction(() => window.prints.length === 1);
    assert.equal(await page.evaluate(() => window.inserts), 1);
    assert.ok((await page.evaluate(() => window.prints[0].values)).includes('400,000'));
    console.log('PASS HWPX save, guide FREE, original amounts, repeat download and print without duplicate charge');

    await page.goto(url + '?extras');
    await submit().waitFor();
    const add = () => page.getByRole('button', { name: '+ 추가비용', exact: true }).click();
    const input = name => page.getByLabel(name, { exact: true });
    await input('여행경비').fill('13520000');
    await page.getByRole('button', { name: '여행사', exact: true }).click();
    await input('커미션').fill('1440000');
    await add();
    assert.equal(await input('인원 1').inputValue(), '2');
    for (const [index, label, price] of [[1, '관광 옵션', '61'], [2, '마사지 2회', '65']]) {
      if (index === 2) await add();
      await input('항목명 ' + index).fill(label);
      await input('통화 ' + index).selectOption('USD');
      await input('단가 ' + index).fill(price);
      await input('환율 ' + index).fill('1333');
      await input('인원 ' + index).fill('8');
    }
    assert.equal(await input('합계 1').inputValue(), '650,504');
    await input('합계 1').fill('650500');
    await input('환율 1').fill('1300');
    assert.equal(await input('합계 1').inputValue(), '634,400');
    await input('환율 1').fill('1333');
    await input('합계 1').fill('650500');
    await add();
    await input('항목명 3').fill('왕복 추가금');
    await input('단가 3').fill('20000');
    await input('인원 3').fill('8');
    await add();
    await page.getByRole('button', { name: '추가비용 4 삭제' }).click();
    await page.getByRole('button', { name: '잔액 전액 입력' }).click();
    assert.equal(await charge().inputValue(), '9,183,660');
    assert.equal(await page.getByText('추후 청구 잔액', {exact:true}).count(), 0);
    const extraXml = await inspect(await download(submit()));
    assert.match(extraXml, /− 4,400,000 원/);
    assert.match(extraXml, /− 1,440,000 원/);
    assert.doesNotMatch(extraXml, /추후 청구 잔액|최종결제/);
    assert.match(extraXml, /이전 청구금액[\s\S]*커미션[\s\S]*이번 청구금액/);
    for (const expected of ['관광 옵션','650,500','마사지 2회','693,160','왕복 추가금','160,000','15,023,660','9,183,660']) {
      assert.ok(extraXml.includes(expected), expected);
    }
    assert.equal(await page.evaluate(() => window.inserts), 1);
    assert.equal(await inspect(await download(page.getByRole('button', { name: 'HWPX 다시 받기' }))), extraXml);
    console.log('PASS KRW/USD options, manual rate, adjusted totals and reissue');

    async function reopen() {
      await page.getByRole('button', {name:'닫기', exact:true}).first().click();
      await page.getByRole('button', {name:'다시 열기'}).click();
      await page.waitForFunction(() => document.querySelector('button.bg-emerald-600')?.disabled === false);
    }
    await reopen();
    assert.equal(await input('항목명 1').inputValue(), '관광 옵션');
    assert.equal(await input('환율 1').inputValue(), '1333');
    assert.equal(await input('인원 1').inputValue(), '8');
    assert.equal(await input('합계 1').inputValue(), '650,500');
    assert.equal(await input('단가 3').inputValue(), '20,000');
    await page.getByRole('button', {name:'추가비용 2 삭제'}).click();
    await add();
    await input('항목명 3').fill('공항 수송');
    await input('단가 3').fill('10000');
    await input('여행경비').fill('16000000');
    await charge().fill('100000');
    await page.getByRole('button', {name:'인쇄&저장',exact:true}).click();
    await page.waitForFunction(() => window.prints.length === 1);
    await reopen();
    assert.equal(await input('항목명 2').inputValue(), '왕복 추가금');
    assert.equal(await input('항목명 3').inputValue(), '공항 수송');
    assert.equal(await input('항목명 4').count(), 0);
    for (let n=3;n>0;n--) await page.getByRole('button', {name:'추가비용 '+n+' 삭제'}).click();
    await input('여행경비').fill('16000000');
    await charge().fill('100000');
    await download(submit());
    await reopen();
    assert.equal(await input('항목명 1').count(), 0);
    assert.deepEqual(await page.evaluate(()=>window.fixtureRows.at(-1).extra_charges), []);
    console.log('PASS reopening restores latest extras, edits and deletion of all items');

    await ready(); await charge().fill('300000');
    await page.getByRole('button', { name: '인쇄&저장', exact: true }).click();
    await page.waitForFunction(() => window.prints.length === 1);
    const printThenHwpx = await download(page.getByRole('button', { name: 'HWPX 다시 받기' }));
    assert.match(await inspect(printThenHwpx), /300,000/);
    assert.equal(await page.evaluate(() => window.inserts), 1);
    console.log('PASS print then HWPX uses saved snapshot without duplicate charge');

    for (const flag of ['failTemplate', 'failInsert', 'failAuth']) {
      await ready(); await charge().fill('400000'); await page.evaluate(f => window[f] = true, flag);
      const before = dialogs.length; await submit().click();
      await page.waitForFunction(() => !document.querySelector('button.bg-emerald-600').disabled);
      assert.equal(await page.evaluate(() => window.inserts), 0);
      assert.ok(dialogs.length > before); assert.equal(await charge().inputValue(), '400,000');
    }
    await ready(); await charge().fill('400000');
    await page.evaluate(() => window.fixtureRows.push({id:'external',invoice_type:'deposit',amount:100000}));
    await submit().click(); await page.waitForFunction(() => !document.querySelector('button.bg-emerald-600').disabled);
    assert.equal(await page.evaluate(() => window.inserts), 0);
    console.log('PASS generation/auth/save failures and changed history prevent charges');

    const fixtures = await page.evaluate(async () => {
      const result = [];
      for (const count of [0, 3, 15, 60]) {
        const data = {reservationId:'demo',name:'가상 & <단체>',product:'관지산',departureDate:'2027-01-17',people:Array.from({length:count},(_,i)=>({name:`테스트 ${i+1}`,passport_name:'SAMPLE PERSON',is_guide:i===count-1})),sender:'담당자',receiver:'테스트 수신',date:'2026-11-03',invoiceType:'deposit',customerType:'agency',unitPrice:999000,total:1998000,previous:100000,current:400000,commission:0,dueDate:'2026-11-06',notice:'첫째 줄\n둘째 줄\n셋째 줄',account:{name:'테스트은행',number:'000-000',owner:'샘플'}};
        const blob = await window.hwpx.generateInvoiceHwpx(data);
        const zip = await window.JSZip.loadAsync(blob);
        const xml = await zip.file('Contents/section0.xml').async('string');
        const doc = new DOMParser().parseFromString(xml,'application/xml');
        const tables=[...doc.getElementsByTagNameNS('*','tbl')];
        const list=tables[5];
        result.push({count,rows:list.getElementsByTagNameNS('*','tr').length,inline:list.getElementsByTagNameNS('*','pos')[0].getAttribute('treatAsChar'),split:list.getAttribute('pageBreak'),errors:doc.getElementsByTagName('parsererror').length,bytes:Array.from(new Uint8Array(await blob.arrayBuffer()))});
      }
      return result;
    });
    fs.mkdirSync('coverage/invoice-hwpx', {recursive:true});
    for(const f of fixtures){ assert.equal(f.rows, f.count+1);assert.equal(f.errors,0);assert.equal(f.inline,'0');assert.equal(f.split,'CELL');fs.writeFileSync(`coverage/invoice-hwpx/flow-${f.count}.hwpx`,Buffer.from(f.bytes)); }
    assert.deepEqual(errors, []);
    console.log('PASS native editable XML, escaped text, 0/3/15/60 people with exact row counts');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); server.close(); process.exitCode = 1; });
