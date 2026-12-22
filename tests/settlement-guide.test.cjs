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
