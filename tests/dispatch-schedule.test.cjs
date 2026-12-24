const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const ExcelJS = require('exceljs');

function load(file) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  }).outputText;
  new Function('exports', code)(exports);
  return exports;
}
const { dispatchSchedule } = load('lib/dispatchSchedule.ts');
const { flightInfo } = load('data/xiamen.ts');

test('dispatch template retains dates and weekdays for all four local times', async () => {
  const { period, schedule } = dispatchSchedule('2027-01-17', '4박 6일', flightInfo);
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile('public/templates/dispatch-template.xlsx');
  book.worksheets[0].getCell('A5').value = schedule;
  const copy = new ExcelJS.Workbook();
  await copy.xlsx.load(await book.xlsx.writeBuffer());
  assert.equal(period, '2027.01.17(일) ~ 2027.01.22(금) 4박 6일');
  assert.equal(copy.worksheets[0].getCell('A5').value, [
    '■ 스케줄 :',
    '출발 : 2027년 1월 17일(일) ZE827 청주 21:25 → 2027년 1월 17일(일) 샤먼 23:55',
    '귀국 : 2027년 1월 22일(금) ZE828 샤먼 00:55 → 2027년 1월 22일(금) 청주 05:00',
  ].join('\n'));
});

test('overnight flights count forward from departure and back from final arrival', () => {
  const { schedule } = dispatchSchedule('2026-12-31', '3N5D', {
    outbound: { ...flightInfo.outbound, arrival: '01:20(+1)' },
    inbound: { ...flightInfo.inbound, departure: '23:30', arrival: '05:00+1' },
  });
  assert.ok(schedule.includes('2026년 12월 31일(목) ZE827 청주 21:25 → 2027년 1월 1일(금) 샤먼 01:20'));
  assert.ok(schedule.includes('2027년 1월 3일(일) ZE828 샤먼 23:30 → 2027년 1월 4일(월) 청주 05:00'));
});

test('unknown duration does not invent return dates', () => {
  const { schedule } = dispatchSchedule('2027-01-17', '', flightInfo);
  assert.match(schedule.split('\n')[2], /날짜 확인 필요/);
  assert.equal(dispatchSchedule('2027-01-17', '4박6일', null).schedule, '');
});

test('Guilin arrives the next day and Phu Quoc returns overnight', () => {
  const guilin = dispatchSchedule('2026-12-31', '3박5일', load('data/guilin.ts').flightInfo);
  assert.ok(guilin.schedule.includes('→ 2027년 1월 1일(금) 계림 00:45'));
  const phuquoc = dispatchSchedule('2027-01-05', '3박5일', load('data/phuquoc.ts').flightInfo);
  assert.ok(phuquoc.schedule.includes('2027년 1월 8일(금) VJ2866 푸꾸옥 23:30 → 2027년 1월 9일(토) 청주 06:30'));
});
