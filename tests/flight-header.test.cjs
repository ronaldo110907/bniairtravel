const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function load(file) {
  const out = {};
  const code = ts.transpile(fs.readFileSync(file, "utf8"), {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  });
  new Function("exports", code)(out);
  return out;
}

const { flightHeader } = load("lib/google/flight-header.ts");
for (const product of ["xiamen", "baekdu", "zhangjiajie-2027"]) {
  const { flightInfo } = load("data/" + product + ".ts");
  for (const admin of [false, true]) {
    test(product + (admin ? " 관리자" : " 거래처") + " 항공편 갱신", () => {
      const vertical = product === "zhangjiajie-2027";
      const layout = vertical ? "vertical" : admin ? "admin" : "horizontal";
      const rowIndex = admin || vertical ? 1 : 2;
      const columnIndex = admin && !vertical ? 0 : 2;
      const note = admin ? "직원 메모 안내" : "";
      const cell = { userEnteredValue: { stringValue: note } };
      const rowData = [{}, {}, {}];
      rowData[rowIndex] = { values: { [columnIndex]: cell } };
      const sheet = { properties: { sheetId: 0 }, data: [{ rowData }] };
      assert.deepEqual(flightHeader(sheet, flightInfo, layout), []);
      const [init] = flightHeader(sheet, flightInfo, layout, true);
      assert.deepEqual(init.updateCells.start, { sheetId: 0, rowIndex, columnIndex });
      cell.userEnteredValue = init.updateCells.rows[0].values[0].userEnteredValue;
      assert.deepEqual(flightHeader(sheet, flightInfo, layout), []);
      const changed = { ...flightInfo, inbound: { ...flightInfo.inbound, arrival: "04:59" } };
      const requests = flightHeader(sheet, changed, layout);
      assert.equal(requests.length, 1);
      const text = requests[0].updateCells.rows[0].values[0].userEnteredValue.stringValue;
      assert.ok(text.endsWith("04:59" + (note ? "\n" + note : "")));
    });
  }
}
