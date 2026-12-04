// Browser DOM + synthetic data only. Set NODE_PATH to bundled Playwright packages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const ts = require('typescript');
const { chromium } = require('playwright');
const JSZip = require('jszip');
const compiled = ts.transpileModule(fs.readFileSync('lib/estimateHwpx.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const compile = file => ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const bundle = `const cleaner={exports:{}};new Function('module','exports',${JSON.stringify(compile('lib/estimateText.ts'))})(cleaner,cleaner.exports);const border={exports:{}};new Function('module','exports',${JSON.stringify(compile('lib/hwpxPageBorder.ts'))})(border,border.exports);const module={exports:{}};new Function('require','module','exports',${JSON.stringify(compiled)})(id=>id==='jszip'?window.JSZip:id==='./estimateText'?cleaner.exports:border.exports,module,module.exports);window.estimate=module.exports;const importer={exports:{}};new Function('require','module','exports',${JSON.stringify(compile('lib/importEstimateHwpx.ts'))})(id=>id==='jszip'?window.JSZip:cleaner.exports,importer,importer.exports);window.importer=importer.exports;`;
const server = http.createServer((req, res) => {
  if (req.url === '/generator.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(bundle); }
  else if (req.url === '/jszip.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(fs.readFileSync(require.resolve('jszip/dist/jszip.min.js'))); }
  else if (req.url === '/templates/invoice-master.hwpx') res.end(fs.readFileSync('public/templates/invoice-master.hwpx'));
  else { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!DOCTYPE html><meta charset="utf-8"><script src="/jszip.js"></script><script src="/generator.js"></script>'); }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const page = await browser.newPage();
    page.on('pageerror', error => console.error(error));
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    const fixtures = await page.evaluate(async () => {
      const f = { recipient: '테스트 여행사', sender: '담당자', sentDate: '2026-11-18', productName: '하문고품격 테스트', travelPeriod: '2026-12-24 ~ 2026-12-28',
        includes: '✈ 왕복항공료\n호텔 / 식사 / 가이드', excludes: '개인경비 & <선택관광>', shopping: '쇼핑 2회', options: '선택관광 없음', remarks: '원문을 그대로 보존합니다.\n두 번째 줄',
        combinedPrice: '1299000', combinedCurrency: 'KRW', airfare: '500000', airfareCurrency: 'KRW', landCost: '400', landCurrency: 'USD' };
      const d = { region: '청주\n하문', transport: '이스타항공 ZE123\n전용차량', time: '09:00\n13:00', schedule: '✈ 청주공항 출발\n현지 도착 후 가이드 미팅\n▶ 관광 후 호텔 투숙', breakfast: '불포함', lunch: '기내식', dinner: '현지식', hotel: '테스트호텔 ★★★★ 또는 동급' };
      // Regression: pasted spreadsheet rows had 14 invisible trailing tabs each.
      const cleanSchedule = Array.from({ length: 38 }, (_, i) => `트레킹 ${i + 1} 🚌 A\tB`).join('\n');
      const pastedSchedule = cleanSchedule.split('\n').map(line => line + '\t'.repeat(14)).join('\r\n');
      const pasted = { form: { ...f, includes: f.includes + '\t'.repeat(14) }, priceMode: 'combined', days: [{ ...d, schedule: pastedSchedule }] };
      const snapshot = JSON.stringify(pasted);
      const repaired = await window.estimate.generateEstimateHwpx(pasted);
      const baseline = await window.estimate.generateEstimateHwpx({ ...pasted, form: f, days: [{ ...d, schedule: cleanSchedule }] });
      const repairedZip = await window.JSZip.loadAsync(repaired), baselineZip = await window.JSZip.loadAsync(baseline);
      for (const file of ['Contents/section0.xml', 'Contents/header.xml', 'Preview/PrvText.txt']) {
        if (await repairedZip.file(file).async('string') !== await baselineZip.file(file).async('string')) throw Error(`Pasted trailing tabs changed layout/content: ${file}`);
      }
      if (JSON.stringify(pasted) !== snapshot) throw Error('Export mutated the editing draft');
      const oldXml = (await baselineZip.file('Contents/section0.xml').async('string')).replaceAll('</hp:t>', '\t'.repeat(14) + '</hp:t>');
      const oldDraft = window.importer.parseEstimateHwpxSections([oldXml]);
      const cleanDraft = window.importer.parseEstimateHwpxSections([await baselineZip.file('Contents/section0.xml').async('string')]);
      if (JSON.stringify(oldDraft) !== JSON.stringify(cleanDraft)) throw Error('Legacy pasted-tab import changed content');
      const spacing = '  앞\t중간  \t \r\n\t\t\r끝\t';
      if (window.estimate.estimateTextChunks(spacing).join('') !== '  앞\t중간   \n\n끝') throw Error('Spaces, internal tabs or blank lines changed');
      const result = [];
      for (const [name, priceMode, days] of [['combined', 'combined', [d, d, d]], ['split', 'split', [d]], ['compact-five-days', 'combined', Array.from({ length: 5 }, () => ({ ...d, schedule: ['호텔 조식 후 출발', '전용차량으로 이동', '오전 주요 관광지 방문', '현지식으로 중식', '오후 관광 및 자유시간', '석식 후 호텔 투숙'].join('\n') }))], ['long', 'combined', Array.from({ length: 8 }, (_, i) => ({ ...d, schedule: `DAY-${i + 1}-START\n` + '긴 일정 원문 보존 🚌 '.repeat(100) + `\nDAY-${i + 1}-END` }))]]) {
        const data = { form: f, priceMode, days };
        const blob = await window.estimate.generateEstimateHwpx(data);
        const zip = await window.JSZip.loadAsync(blob);
        const xml = await zip.file('Contents/section0.xml').async('string');
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        const headerDoc = new DOMParser().parseFromString(await zip.file('Contents/header.xml').async('string'), 'application/xml');
        for (const pageBorder of doc.getElementsByTagNameNS('*','pageBorderFill')) {
          const border = [...headerDoc.getElementsByTagNameNS('*','borderFill')].find(b => b.getAttribute('id') === pageBorder.getAttribute('borderFillIDRef'));
          for (const side of ['leftBorder','rightBorder','topBorder','bottomBorder']) {
            if (border?.getElementsByTagNameNS('*',side)[0]?.getAttribute('color') !== '#2563EB') throw Error('Missing blue page border');
          }
        }
        const imported = await window.importer.importEstimateHwpx(new File([blob], 'sample.hwpx'));
        if (imported.days.length !== days.length || imported.form.includes !== f.includes || imported.form.excludes !== f.excludes) throw Error('Import roundtrip lost content');
        for (const key of ['combinedPrice','airfare','landCost','recipient','sender','sentDate']) if (key in imported.form) throw Error('Financial/contact field leaked into content import');
        for (let i=0;i<days.length;i++) {
          for (const key of ['transport','time','breakfast','lunch','dinner','hotel']) if(imported.days[i][key] !== days[i][key]) throw Error(`Roundtrip mismatch ${name} ${i} ${key}: ${imported.days[i][key]}`);
        }
        for (const face of headerDoc.getElementsByTagNameNS('*', 'fontface')) {
          const lang = face.getAttribute('lang').toLowerCase();
          for (const ref of headerDoc.getElementsByTagNameNS('*', 'fontRef')) {
            const font = [...face.children].find(f => f.getAttribute('id') === ref.getAttribute(lang));
            if (font?.getAttribute('face') !== '맑은 고딕') throw Error(`Incorrect default font: ${lang}`);
          }
        }
        const all = name => [...doc.getElementsByTagNameNS('*', name)];
        result.push({name, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())), text: all('t').map(t => t.textContent).join('\n'), errors: all('parsererror').length,
          tables: all('tbl').map(t => ({declared: Number(t.getAttribute('rowCnt')), actual: [...t.children].filter(c => c.localName === 'tr').length, inline: t.getElementsByTagNameNS('*', 'pos')[0].getAttribute('treatAsChar'), split: t.getAttribute('pageBreak')})),
          pics: all('pic').length, prices: window.estimate.estimatePriceRows(data), filename: window.estimate.estimateFilename(data),
          tableHeight: all('tbl').reduce((sum,t)=>sum+Number([...t.children].find(c=>c.localName==='sz').getAttribute('height')),0),
          pictureHeight: all('pic').reduce((sum,p)=>sum+Number([...p.children].find(c=>c.localName==='sz').getAttribute('height')),0),
          font: Number(new DOMParser().parseFromString(await zip.file('Contents/header.xml').async('string'),'application/xml').querySelector('charPr[id="38"]').getAttribute('height')) });
      }
      const sameCurrency = window.estimate.estimatePriceRows({form: {...f,landCost:'200000',landCurrency:'KRW'},priceMode:'split',days:[]});
      const original = '🚌特殊&<文字>'.repeat(400);
      if (window.estimate.estimateTextChunks(original).join('') !== original) throw Error('Truncated long text');
      if (sameCurrency[2][1] !== '700,000원') throw Error('Incorrect same-currency total');
      const p = t => `<hp:p><hp:run><hp:t>${t}</hp:t></hp:run></hp:p>`;
      const row = cells => '<hp:tr>'+cells.map((t,i)=>`<hp:tc><hp:subList>${p(t)}</hp:subList><hp:cellAddr colAddr="${i}"/></hp:tc>`).join('')+'</hp:tr>';
      const table = rows => p('').replace('<hp:t></hp:t>', '<hp:tbl>'+rows.map(row).join('')+'</hp:tbl>');
      const supplier = `<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">${table([['포함사항','불포함사항'],['✈ 항공 / 호텔','개인경비']])}${table([['일자','지역','교통편','시간','일정','조식','중식','석식','호텔'],['1일차','다낭','ZE777','09:00','🚌 공항 미팅','기내식','현지식','호텔식','A호텔'],['','호이안','','13:00','관광 계속','','','',''],['2일차','다낭','전용차량','전일','자유시간','호텔식','현지식','불포함','B호텔']])}</hs:sec>`;
      const supplierDraft=window.importer.parseEstimateHwpxSections([supplier]);
      const varied = `<hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph">${table([
        ['상품명','테스트 관광+골프','적용기간:2027년2월04일~2월08일'],
        ['호텔명','테스트호텔(5성)'],
        ['일자','지역','교통편','시간','세 부 일 정','식 사'],
        ['목\n2/04','청주\n하문','ZE827','21:40\n23:55','✈ 도착\nA:관광\nB:골프','석:기내식'],
        ['금\n2/05','하문','BUS','전일','원문 일정','조:호텔식\n중:현지식\n석:호텔식'],
        ['상기 일정은 현지 사정에 따라 변경됩니다.'],
        ['포함 사항:호텔\n전용차량 / 가이드'],
        ['불포함사항:개인경비 / 클럽중식'],
        ['호텔 금액:535$/인'],
      ])}</hs:sec>`;
      const v=window.importer.parseEstimateHwpxSections([varied]);
      if(v.days.length!==2 || !v.days[0].schedule.includes('A:관광\nB:골프') || v.days[0].dinner!=='기내식' || v.form.includes!=='호텔\n전용차량 / 가이드' || v.form.excludes!=='개인경비 / 클럽중식' || v.form.productName!=='테스트 관광+골프' || v.form.travelPeriod!=='2027년2월04일~2월08일' || !v.form.remarks.includes('테스트호텔')) throw Error('Supplier variation lost content');
      const missing=window.importer.parseEstimateHwpxSections([supplier.replace('✈ 항공 / 호텔','-').replace('개인경비','-')]);
      if ('includes' in missing.form || 'excludes' in missing.form) throw Error('Missing fields would overwrite existing input');
      if(supplierDraft.form.includes!=='✈ 항공 / 호텔'||supplierDraft.form.excludes!=='개인경비'||supplierDraft.days[0].transport!=='ZE777'||supplierDraft.days[0].schedule!=='🚌 공항 미팅\n관광 계속'||supplierDraft.days[1].hotel!=='B호텔') throw Error('Supplier table mismatch');
      for (const bad of [supplier.replace('2일차','4일차'), '<broken>']) {
        let rejected=false;try{window.importer.parseEstimateHwpxSections([bad]);}catch{rejected=true;}if(!rejected)throw Error('Ambiguous/malformed input accepted');
      }
      try { await window.importer.importEstimateHwpx(new File(['old binary'], 'sample.hwp')); throw Error('Legacy HWP accepted'); } catch(error) { if(!error.message.includes('hwpx')) throw error; }
      return result;
    });
    fs.mkdirSync('coverage/estimate-hwpx', { recursive: true });
    if (process.argv[2]) {
      const bytes = Array.from(fs.readFileSync(process.argv[2]));
      const real = await page.evaluate(async bytes => {
        const blob = new File([new Uint8Array(bytes)], 'supplier.hwpx');
        const draft = await window.importer.importEstimateHwpx(blob);
        const zip = await window.JSZip.loadAsync(blob);
        const doc = new DOMParser().parseFromString(await zip.file('Contents/section0.xml').async('string'),'application/xml');
        const rows = [...doc.getElementsByTagNameNS('*','tr')];
        const text = cell => [...cell.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n').trim();
        const cells = row => Object.fromEntries([...row.children].filter(c=>c.localName==='tc').map(c=>[c.getElementsByTagNameNS('*','cellAddr')[0].getAttribute('colAddr'),text(c)]));
        const originalDays=rows.map(cells).filter(r=>/^[월화수목금토일]\s*2\/0[4-8]$/.test((r[0]||'').trim()));
        if(draft.days.length!==5 || originalDays.length!==5) throw Error('Actual supplier day count mismatch');
        originalDays.forEach((r,i)=>{
          for(const [col,field] of [[1,'region'],[3,'transport'],[4,'time']]) if(draft.days[i][field]!==r[col]) throw Error(`Actual supplier ${field} mismatch ${i}`);
          if(!draft.days[i].schedule.endsWith(r[5])) throw Error(`Actual supplier schedule lost text ${i}`);
        });
        const all=rows.map(cells);
        for(const [prefix,field] of [['포함 사항:','includes'],['불포함사항:','excludes']]) {
          const original=all.find(r=>(r[0]||'').startsWith(prefix))[0].slice(prefix.length).trim();
          if(draft.form[field]!==original) throw Error(`Actual supplier ${field} mismatch`);
        }
        return {days:draft.days.length, warnings:draft.warnings, meals:draft.days.map(d=>[d.breakfast,d.lunch,d.dinner]), hotelPreserved: draft.form.remarks.includes('호텔')};
      },bytes);
      console.log('PASS actual supplier original schedule, flights, includes/excludes', JSON.stringify(real));
    }
    for (const f of fixtures) {
      assert.equal(f.errors, 0); assert.equal(f.pics, 1);
      for (const t of f.tables) { assert.equal(t.declared, t.actual); assert.equal(t.inline, '0'); assert.equal(t.split, 'CELL'); }
      for (const text of ['테스트 여행사', '하문고품격 테스트', '2026-12-24 ~ 2026-12-28', '개인경비 & <선택관광>', '테스트호텔 ★★★★ 또는 동급', '두 번째 줄']) assert.ok(f.text.includes(text), text);
      assert.ok(!f.text.includes('{{') && !f.text.includes('CANCELLATION POLICY'));
      if (f.name === 'combined') assert.deepEqual(f.prices, [['입금가', '1,299,000원']]);
      if (f.name === 'split') assert.deepEqual(f.prices, [['항공료','500,000원'],['지상비','$400']]);
      if (f.name === 'long') for (let i = 1; i <= 8; i++) { assert.ok(f.text.includes(`DAY-${i}-START`)); assert.ok(f.text.includes(`DAY-${i}-END`)); }
      assert.ok(f.font >= 800 && f.font <= 950);
      if (f.name !== 'long') assert.ok(f.tableHeight + f.pictureHeight + 9000 + f.tables.length * 180 <= 84188 - 3402, `${f.name} exceeds the one-page layout budget`);
      fs.writeFileSync(`coverage/estimate-hwpx/${f.name}.hwpx`, Buffer.from(f.bytes));
    }
    await page.route('**/templates/invoice-master.hwpx', route => route.fulfill({ status: 500, body: '' }));
    assert.equal(await page.evaluate(async () => { try { await window.estimate.generateEstimateHwpx({}); return false; } catch { return true; } }), true);
    console.log('PASS editable HWPX, header, all fields, emoji, combined/split currencies, long text flow, filenames and failed template handling');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
