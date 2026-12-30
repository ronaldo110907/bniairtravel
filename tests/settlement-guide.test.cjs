const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const XLSX = require("xlsx-js-style");

function load(name, dependencies = {}) {
  const source = fs.readFileSync("app/admin/departures/[id]/components/" + name + ".ts", "utf8");
  const exports = {};
  const code = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
  new Function("exports", "require", code)(exports, key => dependencies[key]);
  return exports;
}

const amounts = load("settlementAmounts");
for (const guideFee of [undefined, null, 510000]) {
  test("추가매출과 현지 지급액을 별도로 계산하고 엑셀에 반영 " + guideFee, () => {
    const guides = guideFee === undefined ? 0 : 1;
    const input = {
      peopleCount: 8 + guides, paidPeopleCount: 8, unitPrice: 1690000, guideFee,
      airfare: 500000, landCost: 400000, otherCost: 300000,
      salesItems: [{name:"마사지",amount:405000},{name:"관광",amount:95000}],
      costItems: [{name:"마사지 지급",amount:300000}],
      payments: [{payment_date:"2026-12-02",payment_type:"계약금",amount:6600000}],
      productName:"테스트", reservationName:"테스트", departureDate:"2026-12-31", arrivalDate:"2027-01-04",
    };
    const result = amounts.settlementAmounts(input);
    const sales = 14020000 + (guideFee ?? guides * 500000);
    assert.equal(result.totalPrice, sales);
    assert.equal(result.profit, sales - 7500000 - guides * 500000);
    assert.equal(amounts.settlementAmounts({...input,salesItems:[]}).totalPrice, sales - 500000);
    let sheet;
    load("downloadSettlementExcel", {
      "./settlementAmounts": amounts,
      "xlsx-js-style": {...XLSX,writeFile(book){
        sheet=XLSX.read(XLSX.write(book,{type:"buffer",bookType:"xlsx"})).Sheets["예약 정산"];
      }}
    }).downloadSettlementExcel(input);
    const first = guideFee ? 9 : 8;
    const row = label => Object.keys(sheet).find(k=>k.startsWith("A") && sheet[k].v===label).slice(1);
    assert.equal(sheet["B"+first].v,"마사지");
    assert.equal(sheet["D"+first].v,405000);
    const total = sheet["D"+row("총 매출")];
    assert.equal(total.v,sales);
    assert.ok(total.f.endsWith(`+SUM(D${first}:D${first+1})`));
    assert.equal(sheet["C"+row("미수금")].v, sales-6600000);
    assert.equal(sheet["D"+row("예약 수익")].v,result.profit);
    assert.equal(sheet["D"+row("예약 수익")].f,"D"+row("총 매출")+"-D"+row("총 원가"));
  });
}
for (const [guides, payments, extra] of [[0, [], 0], [1, [19500000], 0], [2, [10000000, 10500000], 90000]]) {
  test("정산 및 엑셀 인솔자 " + guides + "명", () => {
    const input = {
      peopleCount: 15 + guides, paidPeopleCount: 15, airfare: 500000,
      unitPrice: 1300000, landCost: 400000, otherCost: extra,
      payments: payments.map(amount => ({ payment_date: "2027-01-01", payment_type: "입금", amount })),
      productName: "테스트", departureDate: "2027-01-01", arrivalDate: "2027-01-05",
      reservationName: "테스트", isCompleted: false,
    };
    const sales = 19500000 + guides * 500000;
    const result = amounts.settlementAmounts(input);
    assert.equal(result.totalPrice, sales);
    assert.equal(result.profit, 6000000 - extra);
    let sheet;
    const { downloadSettlementExcel } = load("downloadSettlementExcel", {
      "./settlementAmounts": amounts,
      "xlsx-js-style": { ...XLSX, writeFile(book) {
        const bytes = XLSX.write(book, { type: "buffer", bookType: "xlsx" });
        sheet = XLSX.read(bytes).Sheets["예약 정산"];
      }},
    });
    downloadSettlementExcel(input);
    const row = label => Object.keys(sheet).find(k => k.startsWith("A") && sheet[k].v === label)?.slice(1);
    assert.equal(sheet.D7.v, 19500000);
    assert.equal(row("인솔자 항공료"), undefined);
    if (guides) {
      const flight = row("항공료");
      assert.equal(sheet.D8.f, "D7+B" + flight + "*(C" + flight + "-C7)");
      assert.equal(sheet.D8.v, sales);
      assert.equal(sheet["C" + flight].f, "C7+" + guides);
    }
    assert.equal(sheet["D" + row("항공료")].v, 7500000 + guides * 500000);
    assert.equal(sheet["D" + row("랜드비")].v, 6000000);
    assert.equal(sheet["C" + row("미수금")].v, sales - payments.reduce((a,b) => a+b, 0));
    const profit = sheet["D" + row("예약 수익")];
    assert.equal(profit.v, result.profit);
    assert.equal(profit.f, (guides ? "D8" : "D7") + "-D" + row("총 원가"));
  });
}
test("guide total replaces airfare and itemized costs flow through saved Excel formulas", () => {
  const input = {
    peopleCount: 14, paidPeopleCount: 13, airfare: 521000,
    unitPrice: 1330000, landCost: 561540, otherCost: 3356300,
    guideFee: 918000,
    costItems: [{name:"commission",amount:3000000},{name:"insurance",amount:156300},{name:"bus",amount:200000}],
    payments: [{payment_date:"2026-12-23",payment_type:"pay",amount:14874450}],
    productName:"test", departureDate:"2026-12-31",arrivalDate:"2027-01-04",reservationName:"test",isCompleted:true
  };
  const result = amounts.settlementAmounts(input);
  assert.equal(result.totalPrice, 18208000);
  assert.equal(result.totalCost, 17950320);
  assert.equal(result.profit, 257680);
  assert.equal(amounts.settlementAmounts({...input,guideFee:0}).guideSales,0);
  assert.equal(amounts.settlementAmounts({...input,paidPeopleCount:12}).guideSales,918000);
  assert.equal(amounts.settlementAmounts({...input,paidPeopleCount:14}).guideSales,0);
  assert.equal(amounts.settlementAmounts({...input,costItems:[]}).extraTotal,0);
  assert.equal(amounts.readCostItems(null, 3356300)[0].amount,3356300);
  let sheet;
  load("downloadSettlementExcel", {
    "./settlementAmounts":amounts,
    "xlsx-js-style":{...XLSX,writeFile(book){
      const bytes=XLSX.write(book,{type:"buffer",bookType:"xlsx"});
      sheet=XLSX.read(bytes).Sheets[book.SheetNames[0]];
    }}
  }).downloadSettlementExcel(input);
  assert.equal(sheet.D8.v,918000);
  assert.equal(sheet.D9.f,"D7+D8");
  assert.equal(sheet.D9.v,18208000);
  assert.equal(sheet.C14.v,3333550);
  assert.equal(sheet.C17.f,"C7+C8");
  assert.equal(sheet.B19.v,"commission");
  assert.equal(sheet.D22.f,"SUM(D19:D21)");
  assert.equal(sheet.D22.v,3356300);
  assert.equal(sheet.D23.f,"D17+D18+D22");
  assert.equal(sheet.D24.f,"D9-D23");
  assert.equal(sheet.D24.v,257680);
});

test("인보이스 한 건의 추가비용만 가져와 단가, 인원, 조정액을 엑셀에 유지", () => {
  const lib = {};
  new Function("exports",ts.transpile(fs.readFileSync("lib/invoices.ts","utf8"),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(lib);
  const rows = [
    { label:"마사지",currency:"USD",price:"30",rate:"1350",quantity:"8",override:"" },
    { label:"차량",currency:"KRW",price:"20,000",rate:"",quantity:"8",override:"155,000" },
  ];
  const invoice = {reservation_id:"a", amount:500000, extra_charges:rows};
  const latest = lib.settlementInvoiceCharges([{...invoice,reservation_id:"b",extra_charges:[]},{...invoice,amount:0,extra_charges:[]},invoice,invoice],"a");
  assert.deepEqual(latest,rows);
  assert.deepEqual(lib.settlementInvoiceCharges([{...invoice,extra_charges:[]},invoice],"a"),[]);
  assert.equal(lib.settlementInvoiceCharges([{...invoice,extra_charges:null}],"a"),null);
  assert.equal(lib.calculateExtra({...rows[0],quantity:"7"}).amount,283500);
  const salesItems = latest.map(charge => ({charge,name:charge.label,amount:lib.calculateExtra(charge).amount}));
  let sheet;
  load("downloadSettlementExcel", {
    "./settlementAmounts": amounts,
    "xlsx-js-style": {...XLSX,writeFile(book){
      sheet=XLSX.read(XLSX.write(book,{type:"buffer",bookType:"xlsx"})).Sheets["예약 정산"];
    }}
  }).downloadSettlementExcel({peopleCount:8,paidPeopleCount:8,unitPrice:1690000,airfare:0,landCost:0,
    otherCost:0,salesItems,payments:[],productName:"예약",reservationName:"테스트",departureDate:"2026-12-31",arrivalDate:"2027-01-04"});
  assert.equal(sheet.A8.v,"마사지");
  assert.equal(sheet.B8.v,"$30 × 1350원");
  assert.equal(sheet.C8.v,8);
  assert.equal(sheet.D8.f,"ROUND(30*1350*C8,0)");
  assert.equal(sheet.D8.v,324000);
  assert.equal(sheet.B9.v,20000);
  assert.equal(sheet.D9.v,155000);
  assert.equal(sheet.D9.f,undefined);
  assert.equal(sheet.D10.v,13999000);
});
