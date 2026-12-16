import type { sheets_v4 } from "googleapis";

type Sheet = sheets_v4.Schema$Sheet;
type Plan = {
  requests: sheets_v4.Schema$Request[];
  dateBlocks?: { header: number; endRow: number; endColumn: number }[];
};

const marker = "BNI_PAST_DEPARTURE";

// Remove our rules before planning so existing rule indices still match after
// row/column changes. Add them last at index zero, above sell-out formatting.
export function withPastDepartures<T extends Plan>(
  sheet: Sheet,
  build: (source: Sheet) => T,
  rowWidth?: 10 | 11,
): T {
  const sheetId = sheet.properties?.sheetId;
  if (sheetId == null) throw new Error("좌석현황 탭을 확인해 주세요.");
  const remove: sheets_v4.Schema$Request[] = [];
  const conditionalFormats = (sheet.conditionalFormats ?? []).filter((rule, index) => {
    const formula = rule.booleanRule?.condition?.values?.[0]?.userEnteredValue;
    if (!formula?.includes(`"${marker}"`)) return true;
    remove.unshift({ deleteConditionalFormatRule: { sheetId, index } });
    return false;
  });
  const plan = build({ ...sheet, conditionalFormats });
  const requests = [...remove, ...plan.requests];
  const highlight = (ref: string, range: sheets_v4.Schema$GridRange) => {
    requests.push({ addConditionalFormatRule: { index: 0, rule: {
      ranges: [{ sheetId, ...range }],
      booleanRule: {
        condition: { type: "CUSTOM_FORMULA", values: [{
          userEnteredValue: `=AND(ISNUMBER(${ref}),${ref}>0,${ref}<TODAY(),N("${marker}")=0)`,
        }] },
        format: { backgroundColor: { red: 1 }, textFormat: { foregroundColor: { red: 0, green: 0, blue: 0 } } },
      },
    } } });
  };
  if (rowWidth) {
    const header = sheet.data?.[0]?.rowData?.findIndex(row => {
      const cell = row.values?.[1];
      const label = cell?.formattedValue ?? cell?.userEnteredValue?.stringValue;
      return label?.trim() === (rowWidth === 10 ? "날짜" : "출발일");
    }) ?? -1;
    if (header < 0) throw new Error("좌석현황 날짜 머리글을 확인해 주세요.");
    highlight(`$B${header + 2}`, { startRowIndex: header + 1, startColumnIndex: 0, endColumnIndex: rowWidth });
  } else {
    for (const { header, endRow, endColumn } of plan.dateBlocks ?? []) {
      if (endColumn > 2) highlight(`C$${header + 1}`, {
        startRowIndex: header, endRowIndex: endRow, startColumnIndex: 2, endColumnIndex: endColumn,
      });
    }
  }
  return { ...plan, requests };
}
