import type { sheets_v4 } from "googleapis";

type Leg = {
  airline: string; flight: string; from: string; to: string;
  departure: string; arrival: string;
};

// Only refresh the designated banner. Never insert rows or overwrite a custom header.
export function flightHeader(
  sheet: sheets_v4.Schema$Sheet,
  flights: { outbound: Leg; inbound: Leg },
  layout: "horizontal" | "vertical" | "admin",
  initialize = false,
): sheets_v4.Schema$Request[] {
  const sheetId = sheet.properties?.sheetId;
  const horizontal = layout === "horizontal";
  const rowIndex = horizontal ? 2 : 1;
  const columnIndex = layout === "admin" ? 0 : 2;
  const row = sheet.data?.[0]?.rowData?.[rowIndex];
  const cell = row?.values?.[columnIndex]?.userEnteredValue;
  const prefix = "✈ 항공 스케줄";
  const existing = cell?.stringValue ?? "";
  if (sheetId == null || (cell && cell.stringValue == null)) return [];
  if (!initialize && !existing.startsWith(prefix)) return [];
  const note = existing.startsWith(prefix) ? existing.split("\n").slice(1).join("\n") : existing;
  const leg = (f: Leg) => `${f.flight}  ${f.from} ${f.departure} → ${f.to} ${f.arrival}`;
  const line = `${prefix}  ·  ${flights.outbound.airline}    ${leg(flights.outbound)}    │    ${leg(flights.inbound)}`;
  const stringValue = note ? line + "\n" + note : line;
  if (existing === stringValue) return [];
  const textFormatRuns = [{ startIndex: 0, format: { bold: true, fontSize: 11 } }];
  if (note) textFormatRuns.push({ startIndex: line.length + 1, format: { bold: false, fontSize: 10 } });
  return [{ updateCells: {
    start: { sheetId, rowIndex, columnIndex },
    rows: [{ values: [{ userEnteredValue: { stringValue }, textFormatRuns }] }],
    fields: "userEnteredValue,textFormatRuns",
  } }];
}
