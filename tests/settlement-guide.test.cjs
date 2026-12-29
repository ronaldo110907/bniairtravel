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
