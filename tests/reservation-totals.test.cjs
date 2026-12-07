const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const exportsForTest = {};
new Function('exports', ts.transpileModule(fs.readFileSync('lib/reservationTotals.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(exportsForTest);
const { summarizeReservations } = exportsForTest;
const { summarizeDateSeats } = exportsForTest;
test('date seats share capacity across courses, include hidden bookings and preserve overbooking', () => {
  const departures = [
    {id:'tour',product_id:'xiamen',title:'샤먼',departure_date:'2027-01-17',course:'4박6일',seat:28},
    {id:'golf',product_id:'xiamen',title:'샤먼',departure_date:'2027-01-17',course:'4박6일',seat:28},
    {id:'settle',product_id:'xiamen',title:'샤먼',departure_date:'2027-01-17',course:'정산용',seat:0},
  ];
  const rows = [
    {departure_id:'tour',filter_product:'샤먼',departure_date:'2027-01-17',seat_usage:'pool',people_count:25},
    {departure_id:'golf',filter_product:'샤먼',departure_date:'2027-01-17',seat_usage:'pool',people_count:4},
    {departure_id:'settle',filter_product:'샤먼',departure_date:'2027-01-17',seat_usage:'separate',people_count:2},
    {departure_id:'golf',status:'취소',people_count:7},
  ];
  assert.deepEqual(summarizeDateSeats([rows[0]],rows,departures),{capacity:28,booked:29,remaining:-1});
  assert.equal(summarizeDateSeats(rows,rows,[...departures.slice(0,1),{...departures[1],seat:30}]).capacity,null);
  const other={id:'z',product_id:'zhang',title:'장가계',departure_date:'2027-01-17',course:'3박4일',seat:20};
  const more=[...rows,{departure_id:'z',filter_product:'장가계',departure_date:'2027-01-17',seat_usage:'pool',people_count:3}];
  assert.deepEqual(summarizeDateSeats(more,more,[...departures,other]),{capacity:48,booked:32,remaining:16});
});
test('pool totals include guides, hold, past and today but exclude cancelled bookings', () => {
  const rows = [
    { seat_usage: 'pool', status: '확정', people_count: 2, reservation_people: [{id:'1'},{id:'2'},{id:'guide'}], departure_date: '2026-12-03' },
    { seat_usage: 'pool', status: '대기', people_count: 4, departure_date: '2026-12-07' },
    { seat_usage: 'pool', status: '취소', people_count: 20, departure_date: '2026-01-01' },
    { seat_usage: 'separate', people_count: 5, departure_date: '2026-12-08' },
  ];
  const totals = summarizeReservations(rows, '2026-12-07');
  assert.deepEqual(totals, {bookings:3,total:12,pool:7,separate:5,unknown:0,departed:3,upcoming:4,undated:0,from:'2026-12-03',to:'2026-12-08'});
});
test('missing departure metadata is not silently treated as separate; undated seats stay visible', () => {
  const t = summarizeReservations([
    {departure_id:'missing', people_count:2},
    {departure_id:null, people_count:3},
    {seat_usage:'pool', people_count:4},
  ],'2026-12-07');
  assert.equal(t.unknown,2); assert.equal(t.separate,3); assert.equal(t.undated,4);
  assert.equal(t.total,t.pool+t.separate+t.unknown);
});
test('a zero-capacity pool remains a pool; settlement-only linkage stays separate', () => {
  const t = summarizeReservations([
    {departure_id:'pool',seat_usage:'pool',people_count:6},
    {departure_id:'settlement',seat_usage:'separate',people_count:7},
  ],'2026-12-07');
  assert.equal(t.pool,6); assert.equal(t.separate,7);
  assert.equal(summarizeReservations([], '2026-12-07').total,0);
});
