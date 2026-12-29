const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const path = require('node:path');
function load(file) {
  const output = {};
  new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
  }).outputText)(output, name => name === './sheets' ? {} : name.endsWith('.json') ? require(path.resolve(path.dirname(file),name)) : load(path.resolve(path.dirname(file),`${name}.ts`)));
  return output;
}
const { summarizeBaekdu2027Seats: summarize } = load('lib/baekdu-2027-seats.ts');
test('seat sheet accepts additional weekdays and moves totals when columns grow',()=>{
  const {buildBaekduSyncRequests:build}=load('lib/google/baekdu-sync.ts');
  const str=stringValue=>({userEnteredValue:{stringValue}});
  const rows=Array.from({length:23},()=>({values:[]}));
  rows[22].values[15]={userEnteredValue:{formulaValue:'=sum(S8+S17)'}};
  const data=[];
  for(const [start,course,dates] of [[4,'3박4일',['2027-07-03','2027-07-01']],[13,'4박5일',['2027-07-06','2027-07-04']]]){
    rows[start-1].values=[str(course),str('출발일')];
    ['보유좌석','통합 모객석','통합 잔여석','북파+서파','↳ 1인 상품가','북파+서파+남파','↳ 1인 상품가'].forEach((v,i)=>rows[start+2+i].values[1]=str(v));
    for(const date of dates)data.push({id:date,departure_date:date,course,variant:'북파+서파',seat:30,price:0});
  }
  const sheet={properties:{sheetId:0,gridProperties:{columnCount:4}},data:[{rowData:rows}]};
  const {requests}=build(data,[],sheet);
  const days=n=>requests.find(r=>r.updateCells?.range?.startRowIndex===n-1).updateCells.rows[0].values.map(c=>c.userEnteredValue.stringValue);
  assert.deepEqual(days(6),['목요일','토요일']);
  assert.deepEqual(days(15),['일요일','화요일']);
  assert.equal(requests.find(r=>r.appendDimension).appendDimension.length,1);
  assert.equal(requests.find(r=>r.updateCells?.start?.rowIndex===22).updateCells.rows[0].values[0].userEnteredValue.formulaValue,'=SUM(E8,E17)');
  assert.throws(()=>build([{...data[0],departure_date:'2027-02-30'}],[],sheet),/날짜/);
});
const { baekdu2027Dates: dates, baekdu2027Courses: courses } = load('data/baekdu-2027.ts');
const departures = [
  {id:'basic', departure_date:'2027-06-01', course:'4박5일', variant:'서파·북파',seat:30},
  {id:'south', departure_date:'2027-06-01', course:'4박5일', variant:'남파·서파·북파',seat:30},
  {id:'sat', departure_date:'2027-06-05', course:'3박4일', variant:'서파·북파',seat:30},
];
test('61 departures include summer flights and the last October departure',()=>{
  assert.equal(dates.length,61);
  assert.equal(new Set(dates.map(d=>d.date)).size,61);
  assert.equal(dates.filter(d=>d.course==='3박4일').length,30);
  assert.equal(dates.at(-1).date,'2027-10-26');
  for(const d of dates) {
    const summer=/^2027-0[78]-/.test(d.date);
    const weekdays=d.course==='3박4일' ? (summer?[4,6]:[6]) : (summer?[0,2]:[2]);
    assert(weekdays.includes(new Date(d.date).getUTCDay()));
  }
  for(const c of courses){
    const south=c.key==='south4';
    assert.equal(c.itinerary[0].schedule.includes('미인송공원'),!south);
    assert.match(c.itinerary[south?2:1].schedule,/은도리마을/);
    assert.match(c.itinerary.at(-1).schedule,/호텔 조식 후\n▶연변 조선족자치구의 심장 \[진달래광장\]\n공항으로 이동/);
    assert.match(c.itinerary[south?2:1].hotel,/파라다이스호텔/);
    assert.doesNotMatch(JSON.stringify(c),/금수학|온천욕|수영복|5D 플라잉/);
  }
  assert(dates.some(d=>d.date==='2027-08-17')); assert(!dates.some(d=>d.date==='2027-08-27'));
  assert.deepEqual(courses.map(c=>c.itinerary.length),[4,5,5]);
  assert(courses[2].itinerary[1].schedule.includes('36호'));
  for(const c of courses) for(const d of c.itinerary) assert(d.schedule.length>20);
});
test('Tuesday courses share 30 seats, cancellation and unrelated bookings do not consume seats',()=>{
  const rows=summarize(departures,[
    {departure_id:'basic',status:'대기',people_count:6},
    {departure_id:'south',status:'확정',people_count:4},
    {departure_id:'south',status:'취소',people_count:7},
    {departure_id:null,status:'확정',people_count:15},
    {departure_id:'other-product',status:'확정',people_count:15},
  ]);
  assert.deepEqual(rows.map(r=>r.remaining),[20,20,30]);
  assert.deepEqual(rows.map(r=>r.shared),[true,true,false]);
});
test('guide included, overbooking remains negative, capacity mismatch is not guessed',()=>{
  const bookings=[{departure_id:'basic',status:'확정',people_count:29,reservation_people:Array.from({length:31},(_,i)=>({id:String(i)}))}];
  assert.deepEqual(summarize(departures,bookings).map(r=>r.remaining),[-1,-1,30]);
  assert.deepEqual(summarize([departures[0],{...departures[1],seat:20}],[]).map(r=>r.remaining),[null,null]);
});
