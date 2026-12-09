const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const path = require('node:path');
function load(file) {
  const output = {};
  new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},
  }).outputText)(output, name => name.endsWith('.json') ? require(path.resolve(path.dirname(file),name)) : load(path.resolve(path.dirname(file),`${name}.ts`)));
  return output;
}
const { summarizeBaekdu2027Seats: summarize } = load('lib/baekdu-2027-seats.ts');
const { baekdu2027Dates: dates, baekdu2027Courses: courses } = load('data/baekdu-2027.ts');
const departures = [
  {id:'basic', departure_date:'2027-06-01', course:'4박5일', variant:'서파·북파',seat:30},
  {id:'south', departure_date:'2027-06-01', course:'4박5일', variant:'남파·서파·북파',seat:30},
  {id:'sat', departure_date:'2027-06-05', course:'3박4일', variant:'서파·북파',seat:30},
];
test('42 distinct departures follow the source; corrected August 17 is Tuesday',()=>{
  assert.equal(dates.length,42);
  assert.equal(new Set(dates.map(d=>d.date)).size,42);
  for(const course of ['3박4일','4박5일']) assert.equal(dates.filter(d=>d.course===course).length,21);
  for(const d of dates) assert.equal(new Date(`${d.date}T00:00:00Z`).getUTCDay(),d.course==='3박4일'?6:2);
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
