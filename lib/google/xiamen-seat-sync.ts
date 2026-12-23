import { flightInfo } from "../../data/xiamen";
import { flightHeader } from "./flight-header";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { sheets_v4 } from "googleapis";
import { getGoogleSheetsClient } from "./sheets";
import { withPastDepartures } from "./past-departures";
import { buildXiamenAdminSyncRequests, XIAMEN_ADMIN_SHEET_ID } from "./xiamen-admin-sync";

const SHEET_NAME = "좌석현황";
export const PRICE_LABEL = "↳ 1인 상품가";
export const XIAMEN_BLOCKS = [
  { course: "3박5일", dates: [
    "2026-12-03", "2026-12-10", "2026-12-17", "2026-12-24", "2026-12-31",
    "2027-01-07", "2027-01-14", "2027-01-21", "2027-01-28", "2027-02-04",
    "2027-02-11", "2027-02-18", "2027-02-25", "2027-03-04", "2027-03-11", "2027-03-18", "2027-03-25",
  ], variants: [{ name: "하문고품격", label: "하문고품격" }, { name: "하문골프54H", label: "골프" }] },
  { course: "4박6일", dates: [
    "2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27", "2027-01-03",
    "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31", "2027-02-07",
    "2027-02-14", "2027-02-21", "2027-02-28", "2027-03-07", "2027-03-14", "2027-03-21",
  ], variants: [{ name: "고품격관지산", label: "고품격관지산" }, { name: "고품격무이산", label: "고품격무이산" }, { name: "하문골프72H", label: "골프" }] },
] as const;
type Departure = { id: string; departure_date: string; course?: string | null; seat: number | null; variant: string | null; price: number | null };
type Reservation = { departure_id: string | null; name?: string | null; people_count: number | null; status: string | null; reservation_people?: { id: string }[] | null };
const text = (cell?: sheets_v4.Schema$CellData) => cell?.userEnteredValue?.stringValue?.trim() ?? "";
const column = (index: number) => String.fromCharCode(65 + index); // This fixed winter matrix spans A:T.

function dateValue(cell?: sheets_v4.Schema$CellData) {
  const serial = cell?.effectiveValue?.numberValue ?? cell?.userEnteredValue?.numberValue;
  if (serial !== undefined && serial !== null) return new Date(Date.UTC(1899, 11, 30) + serial * 86400000).toISOString().slice(0, 10);
  const match = cell?.userEnteredValue?.formulaValue?.match(/^=DATE\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})\)$/i);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
  return text(cell);
}

/** Read labels and dates, not fixed row offsets. Supports both the old matrix and price rows. */
export function resolveXiamenLayout(sheet: sheets_v4.Schema$Sheet) {
  const rows = sheet.data?.[0]?.rowData ?? [];
  if ((sheet.data?.[0]?.startRow ?? 0) !== 0 || (sheet.data?.[0]?.startColumn ?? 0) !== 0) throw new Error("좌석현황은 A1부터 조회해야 합니다.");
  const blocks = XIAMEN_BLOCKS.map(block => {
    const headers = rows.flatMap((r, i) => text(r.values?.[0]) === block.course && text(r.values?.[1]) === "출발일" ? [i] : []);
    if (headers.length !== 1) throw new Error(`${block.course} 출발일 제목을 확인해 주세요.`);
    const header = headers[0];
    const next = rows.findIndex((r, i) => i > header && text(r.values?.[1]) === "출발일");
    const end = next < 0 ? rows.length : next;
    const find = (label: string) => {
      const matches = rows.flatMap((r, i) => i > header && i < end && text(r.values?.[1]) === label ? [i] : []);
      if (matches.length !== 1) throw new Error(`${block.course} ${label} 행을 확인해 주세요.`);
      return matches[0];
    };
    const totalColumn = rows[header].values?.findIndex((cell, i) => i >= 2 && text(cell) === "합계") ?? -1;
    if (totalColumn < 2) throw new Error(`${block.course} 합계 열을 확인해 주세요.`);
    const dates = Array.from({length: totalColumn - 2}, (_, i) => dateValue(rows[header].values?.[i + 2]));
    const populated = dates.filter(Boolean);
    if (new Set(populated).size !== populated.length || populated.some(d => !(block.dates as readonly string[]).includes(d))) throw new Error(`${block.course} 시트 출발일이 등록 일정과 다릅니다.`);
    const variants = block.variants.map((v: { name: string; label: string }) => {
      const row = find(v.label);
      return { ...v, row, priceRow: text(rows[row + 1]?.values?.[1]) === PRICE_LABEL ? row + 1 : null };
    });
    const last = variants.at(-1)!;
    for (let row = (last.priceRow ?? last.row) + 1; row + 1 < end; row += 2) {
      const label = text(rows[row]?.values?.[1]);
      if (!label || text(rows[row + 1]?.values?.[1]) !== PRICE_LABEL) break;
      if (variants.some(v => v.label === label || v.name === label)) throw new Error(`상품명 중복: ${label}`);
      variants.push({ name: label, label, row, priceRow: row + 1 });
    }
    return { ...block, header, dates, variants, seatRow: find("보유좌석"), bookedRow: find("통합 모객석"), remainingRow: find("통합 잔여석"), totalColumn };
  });
  const priceCount = blocks.flatMap(b => b.variants).filter(v => v.priceRow !== null).length;
  const allPriceLabels = rows.filter(r => text(r.values?.[1]) === PRICE_LABEL).length;
  if ((priceCount !== 0 && priceCount !== blocks.flatMap(b => b.variants).length) || allPriceLabels !== priceCount) throw new Error("상품가 행이 일부만 있거나 위치가 다릅니다. 시트 구성을 확인해 주세요.");
  return blocks;
}

/** Build and validate everything before one atomic Sheets write; prices never enter seat totals. */
export function buildXiamenSyncRequests(departures: Departure[], reservations: Reservation[], sheet: sheets_v4.Schema$Sheet) {
  const sheetId = sheet.properties?.sheetId;
  if (sheetId === undefined || sheetId === null) throw new Error("좌석현황 탭을 찾을 수 없습니다.");
  const original = resolveXiamenLayout(sheet);
  if (!departures.length) throw new Error("하문 출발일 데이터가 없습니다.");
  const byKey = new Map<string, Departure>();
  for (const d of departures) {
    const key = `${d.departure_date}|${d.variant}`;
    if (byKey.has(key)) throw new Error(`중복 출발일: ${key}`);
    byKey.set(key, d);
  }
  const counts = new Map<string, number>();
  for (const r of reservations) {
    if (!r.departure_id || r.status === "취소") continue;
    const count = Math.max(Number(r.people_count) || 0, r.reservation_people?.length || 0, 1);
    counts.set(r.departure_id, (counts.get(r.departure_id) ?? 0) + count);
  }
  const requests: sheets_v4.Schema$Request[] = [];
  const write = (row: number, col: number, values: (string | number)[]) => values.length && requests.push({ updateCells: {
    range: { sheetId, startRowIndex: row, endRowIndex: row + 1, startColumnIndex: col, endColumnIndex: col + values.length },
    rows: [{ values: values.map(value => ({ userEnteredValue: typeof value === "number" ? { numberValue: value } : value.startsWith("=") ? { formulaValue: value } : { stringValue: value } })) }], fields: "userEnteredValue",
  } });
  // Insert inside the merged course label, copying the last pair back into
  // its original position. Sheets moves the footer and other blocks intact.
  const rows = [...sheet.data![0].rowData!];
  for (const block of [...original].reverse()) {
    const names = new Set(departures.filter(d => d.course === block.course).map(d => d.variant));
    const last = block.variants.at(-1)!;
    let row = last.row;
    for (const name of names) {
      if (name === "하문실속" || block.variants.some(v => v.name === name)) continue;
      if (!name || name.trim() !== name || name.startsWith("=") || last.priceRow === null ||
          [PRICE_LABEL, "출발일", "통합 모객석", "통합 잔여석", "보유좌석", ...block.variants.map(v => v.label)].includes(name))
        throw new Error(`${block.course} 추가 상품명과 상품가 행을 확인해 주세요.`);
      const pair = { sheetId, startColumnIndex: 1, endColumnIndex: 20 };
      requests.push({ insertDimension: { range: { sheetId, dimension: "ROWS", startIndex: row, endIndex: row + 2 } } },
        { copyPaste: { source: { ...pair, startRowIndex: row + 2, endRowIndex: row + 4 },
          destination: { ...pair, startRowIndex: row, endRowIndex: row + 2 }, pasteType: "PASTE_NORMAL" } });
      row += 2;
      write(row, 1, [name]);
      rows.splice(row, 0, { values: [{}, { userEnteredValue: { stringValue: name } }] }, rows[row - 1]);
    }
  }
  const blocks = resolveXiamenLayout({ data: [{ rowData: rows }] });
  const totals: number[] = [];
  const warnings: string[] = [];
  const periodRow = sheet.data?.[0]?.rowData?.[1];
  if (text(periodRow?.values?.[0]) === "운항기간") {
    const period = text(periodRow?.values?.[2]);
    const dates = [...new Set(departures.map(d => d.departure_date))].sort();
    const display = (date: string) => date.replace(/(\d{4})-(\d{2})-(\d{2})/, "$1년 $2월 $3일");
    if (/^\d{4}년.*?~.*?일\s*\//.test(period)) write(1, 2, [period.replace(/^.*?\//, `${display(dates[0])} ~ ${display(dates.at(-1)!)} /`)]);
  }
  for (const b of blocks) {
    const active = new Set(departures.filter(d => (!d.course || d.course === b.course) && (b.variants.some(v => v.name === d.variant) || (b.course === "3박5일" && d.variant === "하문실속"))).map(d => d.departure_date));
    if ([...active].some(date => !(XIAMEN_BLOCKS.find(block => block.course === b.course)!.dates as readonly string[]).includes(date))) throw new Error(`${b.course} 지원 범위 밖의 출발일입니다.`);
    const endRowIndex = Math.max(...b.variants.map(v => v.priceRow ?? v.row)) + 1;
    const removed = b.dates.flatMap((date, index) => active.has(date) ? [] : [index + 2]).reverse();
    for (const col of removed) requests.push({ deleteRange: { range: { sheetId, startRowIndex: b.header, endRowIndex, startColumnIndex: col, endColumnIndex: col + 1 }, shiftDimension: "COLUMNS" } });
    const kept = b.dates.filter(date => active.has(date));
    const added = [...active].filter(date => !b.dates.includes(date)).sort();
    if (added.length) {
      const col = kept.length + 2;
      requests.push({ insertRange: { range: {sheetId, startRowIndex: b.header, endRowIndex, startColumnIndex: col, endColumnIndex: col + added.length}, shiftDimension: "COLUMNS" } });
      if (kept.length) requests.push({ copyPaste: { source: { sheetId, startRowIndex: b.header, endRowIndex, startColumnIndex: col - 1, endColumnIndex: col }, destination: { sheetId, startRowIndex: b.header, endRowIndex, startColumnIndex: col, endColumnIndex: col + added.length }, pasteType: "PASTE_FORMAT" } });
    }
    const dates = [...kept, ...added];
    b.dates = dates;
    b.totalColumn = dates.length + 2;
    const totalFormula = (row: number) => dates.length ? `=SUM(C${row + 1}:${column(b.totalColumn - 1)}${row + 1})` : "=0";
    if (dates.length) {
    write(b.header, 2, dates.map(date => date ? `=DATE(${date.split("-").map(Number).join(",")})` : ""));
    write(b.header + 1, 2, dates.map(date => date ? (b.course === "3박5일" ? "3N5D" : "4N6D") : ""));
    write(b.header + 2, 2, dates.map(date => date ? `${"일월화수목금토"[new Date(date + "T00:00:00Z").getUTCDay()]}요일` : ""));
    }
    let booked = 0;
    const seats = b.dates.map(date => {
      if (!date) return "";
      const values = [...new Set(departures.filter(d => d.departure_date === date && d.seat !== null && Number.isFinite(Number(d.seat))).map(d => Number(d.seat)))];
      if (values.length !== 1) throw new Error(`${date} 상품별 보유좌석이 없거나 서로 다릅니다.`);
      return values[0];
    });
    write(b.seatRow, 2, seats);
    for (const v of b.variants) {
      const source = b.dates.map(date => {
        const d = byKey.get(`${date}|${v.name}`);
        return d;
      });
      const people = source.map(d => d ? counts.get(d.id) ?? 0 : "");
      booked += people.reduce<number>((sum, n) => sum + Number(n), 0);
      write(v.row, 2, people);
      write(v.row, b.totalColumn, [totalFormula(v.row)]);
      if (v.priceRow !== null) {
        write(v.priceRow, 2, source.map(d => {
          if (!d) return "";
          if (d.price === null || d.price === undefined) { warnings.push(`${d.departure_date} ${v.name} 상품가 미등록`); return "미등록"; }
          if (!Number.isFinite(Number(d.price)) || Number(d.price) < 0) throw new Error(`${d.departure_date} ${v.name} 상품가를 확인해 주세요.`);
          return Number(d.price);
        }));
        write(v.priceRow, b.totalColumn, [""]);
      }
    }
    const legacy = b.dates.map(date => b.course === "3박5일" ? counts.get(byKey.get(`${date}|하문실속`)?.id ?? "") ?? 0 : 0);
    booked += legacy.reduce((sum, n) => sum + n, 0);
    // Explicit references avoid summing newly inserted price rows. Legacy seat usage stays included.
    write(b.bookedRow, 2, b.dates.map((date, i) => date ? `=SUM(${b.variants.map(v => `${column(i + 2)}${v.row + 1}`).join(",")})${legacy[i] ? `+${legacy[i]}` : ""}` : ""));
    write(b.remainingRow, 2, b.dates.map((date, i) => date ? `=IF(${column(i + 2)}${b.seatRow + 1}="","",${column(i + 2)}${b.seatRow + 1}-${column(i + 2)}${b.bookedRow + 1})` : ""));
    for (const row of [b.seatRow, b.bookedRow, b.remainingRow]) write(row, b.totalColumn, [totalFormula(row)]);
    totals.push(booked);
  }
  // Google omits zero sheetId in responses. Normalise it so rules do not accumulate on every sync.
  const soldOutRule = (rule: sheets_v4.Schema$ConditionalFormatRule) => original.some(b => {
    const cell = `C${b.remainingRow + 1}`;
    const formula = rule.booleanRule?.condition?.values?.[0]?.userEnteredValue?.replace(/\s/g, "").toUpperCase();
    return formula === `=AND(ISNUMBER(${cell}),${cell}=0)` && rule.ranges?.length === 1 && rule.ranges.every(r => (r.sheetId ?? sheetId) === sheetId && r.startRowIndex === b.remainingRow && r.endRowIndex === b.remainingRow + 1 && r.startColumnIndex === 2);
  });
  requests.unshift(...(sheet.conditionalFormats ?? []).map((rule, index) => ({ rule, index })).filter(x => soldOutRule(x.rule)).reverse().map(({ index }) => ({ deleteConditionalFormatRule: { sheetId, index } })));
  for (const b of blocks) {
    if (!b.dates.length) continue;
    const range = { sheetId, startRowIndex: b.remainingRow, endRowIndex: b.remainingRow + 1, startColumnIndex: 2, endColumnIndex: b.totalColumn };
    requests.push({ repeatCell: { range, cell: { userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: '0;-0;"마감"' }, backgroundColor: { red: .85, green: .91, blue: .98 }, textFormat: { foregroundColor: { red: 0, green: .2, blue: .7 } } } }, fields: "userEnteredFormat.numberFormat,userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.foregroundColor" } });
    const cell = `C${b.remainingRow + 1}`;
    requests.push({ addConditionalFormatRule: { index: 0, rule: { ranges: [range], booleanRule: { condition: { type: "CUSTOM_FORMULA", values: [{ userEnteredValue: `=AND(ISNUMBER(${cell}),${cell}=0)` }] }, format: { backgroundColor: { red: .85, green: .1, blue: .1 }, textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 } } } } } } });
  }
  const dateBlocks = blocks.map(b => ({
    header: b.header, endRow: Math.max(...b.variants.map(v => v.priceRow ?? v.row)) + 1, endColumn: b.totalColumn,
  }));
  return { requests, dateBlocks, warnings, seatUsage: { threeNight: totals[0], fourNight: totals[1], total: totals[0] + totals[1] }, priceRowCount: blocks.flatMap(b => b.variants).filter(v => v.priceRow !== null).length };
}

export async function syncXiamenSeats(supabase: SupabaseClient) {
  const { data, error } = await supabase.from("departures").select("id,departure_date,course,seat,variant,price,products!inner(slug)")
    .eq("products.slug", "xiamen").in("course", XIAMEN_BLOCKS.map(b => b.course))
    .gte("departure_date", "2026-12-03").lte("departure_date", "2027-03-25").order("departure_date").order("variant");
  if (error) throw new Error(`하문 출발일 조회 실패: ${error.message}`);
  const departures = (data ?? []) as Departure[];
  if (!departures.length) throw new Error("하문 출발일 데이터가 없습니다.");
  const reservations: Reservation[] = [];
  for (let offset = 0; ; offset += 500) {
    const result = await supabase.from("reservations").select("id,name,departure_id,people_count,status,reservation_people(id)")
      .in("departure_id", departures.map(d => d.id)).order("id").range(offset, offset + 499);
    if (result.error) throw new Error(`하문 예약 조회 실패: ${result.error.message}`);
    reservations.push(...(result.data ?? []) as Reservation[]);
    if ((result.data?.length ?? 0) < 500) break;
  }
  const { sheets, spreadsheetId } = getGoogleSheetsClient();
  const info = await sheets.spreadsheets.get({ spreadsheetId, ranges: [`'${SHEET_NAME}'!A:T`], includeGridData: true,
    fields: "sheets(properties(sheetId,title),conditionalFormats,data(startRow,startColumn,rowData(values(userEnteredValue,effectiveValue))))" });
  const sheet = info.data.sheets?.find(s => s.properties?.title === SHEET_NAME);
  if (!sheet) throw new Error("구글시트 좌석현황 탭을 찾을 수 없습니다.");
  const plan = withPastDepartures(sheet, s => buildXiamenSyncRequests(departures, reservations, s));
  plan.requests.push(...flightHeader(sheet, flightInfo, "horizontal"));
  await sheets.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: plan.requests } });
  let adminFailure = "관리자 시트의 연동 계정 권한과 좌석현황 탭을 확인해 주세요.";
  try {
    const result = await sheets.spreadsheets.get({ spreadsheetId: XIAMEN_ADMIN_SHEET_ID, ranges: [`'${SHEET_NAME}'!A1:K1000`], fields: "sheets(properties,conditionalFormats,data(startRow,startColumn,rowData(values(userEnteredValue))))" });
    const admin = result.data.sheets?.find(s => s.properties?.title === SHEET_NAME);
    if (!admin) throw new Error("관리자 좌석현황 탭이 없습니다.");
    let adminPlan;
    try {
      adminPlan = withPastDepartures(admin, s => buildXiamenAdminSyncRequests(departures, reservations, s), 11);
    } catch (error) {
      adminFailure = error instanceof Error ? error.message : "관리자 시트 구성을 확인해 주세요.";
      throw error;
    }
    adminFailure = "관리자 시트 쓰기에 실패했습니다. 보호 범위의 연동 계정 권한을 확인해 주세요.";
    adminPlan.requests.push(...flightHeader(admin, flightInfo, "admin"));
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: XIAMEN_ADMIN_SHEET_ID, requestBody: { requests: adminPlan.requests } });
  } catch {
    throw new Error(`거래처용은 동기화 완료됐지만 하문 관리자용 동기화에 실패했습니다. ${adminFailure}`);
  }
  return { success: true, syncedAt: new Date().toISOString(), departureCount: new Set(departures.map(d => d.departure_date)).size, reservationCount: reservations.length, seatUsage: plan.seatUsage, priceRowCount: plan.priceRowCount, warnings: plan.warnings, adminSynced: true };
}
