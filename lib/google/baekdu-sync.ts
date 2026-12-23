import { flightInfo } from "../../data/baekdu";
import { flightHeader } from "./flight-header";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { sheets_v4 } from "googleapis";
import { getGoogleSheetsClient } from "./sheets";
import { withPastDepartures } from "./past-departures";
import {
  buildBaekduAdminSyncRequests,
  BAEKDU_ADMIN_SHEET_ID,
} from "./baekdu-admin-sync";

export const BAEKDU_SHEET_ID =
  "1BfAxFSeHggt_YB98cl_4VW2xpwsPdMnW37km74cq28I";

const SHEET_NAME = "좌석현황";
const PRODUCT_SLUG = "baekdu-2027";

type Departure = {
  id: string;
  departure_date: string;
  course: string;
  seat: number | null;
  variant: string | null;
  price: number | null;
};

type Reservation = {
  departure_id: string | null;
  name?: string | null;
  people_count: number | null;
  status: string | null;
  reservation_people?: { id: string }[] | null;
};

const BLOCKS = [
  {
    course: "3박4일",
    pattern: "3N4D",
    header: 4,
    seatRow: 7,
    bookedRow: 8,
    remainingRow: 9,
    variants: [
      { name: "북파+서파", row: 10, priceRow: 11 },
    ],
  },
    {
    course: "4박5일",
    pattern: "4N5D",
    header: 13,
    seatRow: 16,
    bookedRow: 17,
    remainingRow: 18,
    variants: [
      { name: "북파+서파", row: 19, priceRow: 20 },
      { name: "북파+서파+남파", row: 21, priceRow: 22 },
    ],
  },
] as const;

function column(index: number) {
  let result = "";
  let n = index + 1;

  while (n > 0) {
    n--;
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }

  return result;
}

function reservationCount(r: Reservation) {
  return Math.max(
    Number(r.people_count) || 0,
    r.reservation_people?.length || 0,
    1
  );
}

export function buildBaekduSyncRequests(
  departures: Departure[],
  reservations: Reservation[],
  sheet: sheets_v4.Schema$Sheet
) {
  const sheetId = sheet.properties?.sheetId;
  const grid = sheet.data?.[0];
  const rows = grid?.rowData ?? [];

  if (sheetId == null) {
    throw new Error("백두산 좌석현황 탭이 없습니다.");
  }

  if (
    (grid?.startRow ?? 0) !== 0 ||
    (grid?.startColumn ?? 0) !== 0
  ) {
    throw new Error("좌석현황은 A1부터 조회해야 합니다.");
  }

  if (!departures.length) {
    throw new Error("백두산 출발일 데이터가 없습니다.");
  }

  const text = (row: number, col: number) =>
    rows[row - 1]?.values?.[col]?.userEnteredValue
      ?.stringValue?.trim() ?? "";

  for (const block of BLOCKS) {
    if (
      text(block.header, 0) !== block.course ||
      text(block.header, 1) !== "출발일" ||
      text(block.seatRow, 1) !== "보유좌석" ||
      text(block.bookedRow, 1) !== "통합 모객석" ||
      text(block.remainingRow, 1) !== "통합 잔여석" ||
      block.variants.some(
        (v) =>
          text(v.row, 1) !== v.name ||
          text(v.priceRow, 1) !== "↳ 1인 상품가"
      )
    ) {
      throw new Error(
        `${block.course} 백두산 시트 양식을 확인해 주세요.`
      );
    }
  }

  const byKey = new Map<string, Departure>();

  for (const d of departures) {
    const block = BLOCKS.find(
      (b) => b.course === d.course
    );

    if (
      !block ||
      !block.variants.some((v) => v.name === d.variant)
    ) {
      throw new Error(
        `등록되지 않은 백두산 상품: ${d.course} ${d.variant}`
      );
    }

    const date = new Date(d.departure_date + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== d.departure_date) {
      throw new Error(`${d.departure_date} 출발 날짜를 확인해 주세요.`);
    }

    const key =
      `${d.departure_date}|${d.course}|${d.variant}`;

    if (byKey.has(key)) {
      throw new Error(`중복 출발일: ${key}`);
    }

    byKey.set(key, d);
  }

  const counts = new Map<string, number>();

  for (const r of reservations) {
    if (!r.departure_id || r.status === "취소") continue;

    counts.set(
      r.departure_id,
      (counts.get(r.departure_id) ?? 0) +
        reservationCount(r)
    );
  }

  const requests: sheets_v4.Schema$Request[] = [];
  const warnings: string[] = [];

  const datesByBlock = BLOCKS.map((b) =>
    [...new Set(
      departures
        .filter((d) => d.course === b.course)
        .map((d) => d.departure_date)
    )].sort()
  );

  const currentWidth =
    sheet.properties?.gridProperties?.columnCount ?? 26;

  const requiredWidth = Math.max(
    currentWidth,
    ...datesByBlock.map((dates) => dates.length + 3)
  );

  if (requiredWidth > currentWidth) {
    requests.push({
      appendDimension: {
        sheetId,
        dimension: "COLUMNS",
        length: requiredWidth - currentWidth,
      },
    });
  }

  const allDates = datesByBlock.flat().sort();
  const day = (date: string) => new Date(date + "T00:00:00Z").getUTCDay();
  const weekday = (n: number) => "일월화수목금토"[n] + "요일";
  const days = [...new Set(allDates.map(day))].sort().map(weekday);
  const label = (date: string) => date.replace("-", "년 ").replace("-", "월 ") + "일";
  if (text(2, 2).includes("출발")) {
    requests.push({ updateCells: {
      start: { sheetId, rowIndex: 1, columnIndex: 2 },
      rows: [{ values: [{ userEnteredValue: {
        stringValue: `${label(allDates[0])} ~ ${label(allDates[allDates.length - 1])} / ${days.join("·")} 출발 (날짜별 확인)`,
      } }] }],
      fields: "userEnteredValue",
    } });
  }
  // The template's footer used fixed columns, which become individual dates as the schedule grows.
  const footerColumn = rows[22]?.values?.findIndex(cell =>
    /^=SUM\([A-Z]+8[+,][A-Z]+17\)$/i.test(cell?.userEnteredValue?.formulaValue ?? "")
  ) ?? -1;
  if (footerColumn >= 0) {
    const refs = BLOCKS.map((b, i) => column(datesByBlock[i].length + 2) + b.bookedRow);
    requests.push({ updateCells: {
      start: { sheetId, rowIndex: 22, columnIndex: footerColumn },
      rows: [{ values: [{ userEnteredValue: { formulaValue: `=SUM(${refs.join(",")})` } }] }],
      fields: "userEnteredValue",
    } });
  }
  requests.push({ updateDimensionProperties: {
    range: { sheetId, dimension: "COLUMNS", startIndex: 2, endIndex: Math.max(...datesByBlock.map(d => d.length)) + 3 },
    properties: { pixelSize: 76 }, fields: "pixelSize",
  } });

  function write(
    row: number,
    values: (string | number)[]
  ) {
    requests.push({
      updateCells: {
        range: {
          sheetId,
          startRowIndex: row - 1,
          endRowIndex: row,
          startColumnIndex: 2,
          endColumnIndex: requiredWidth,
        },
        rows: [{
          values: values.map((value) => ({
            userEnteredValue:
              typeof value === "number"
                ? { numberValue: value }
                : value.startsWith("=")
                  ? { formulaValue: value }
                  : { stringValue: value },
          })),
        }],
        fields: "userEnteredValue",
      },
    });
  }

  function formatRow(
    row: number,
    endColumn: number,
    format: sheets_v4.Schema$CellFormat,
    fields: string
  ) {
    if (endColumn <= 2) return;

    requests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: row - 1,
          endRowIndex: row,
          startColumnIndex: 2,
          endColumnIndex: endColumn,
        },
        cell: { userEnteredFormat: format },
        fields,
      },
    });
  }

  const totals: number[] = [];

  BLOCKS.forEach((block, index) => {
    const dates = datesByBlock[index];
    const totalColumn = dates.length + 2;
        const blockEndRow =
      block.variants[block.variants.length - 1].priceRow;

    // D열의 정상 서식을 현재 사용 범위 전체로 복제
    requests.push({
      copyPaste: {
        source: {
          sheetId,
          startRowIndex: block.header - 1,
          endRowIndex: blockEndRow,
          startColumnIndex: 3, // D열
          endColumnIndex: 4,
        },
        destination: {
          sheetId,
          startRowIndex: block.header - 1,
          endRowIndex: blockEndRow,
          startColumnIndex: 2, // C열부터
          endColumnIndex: totalColumn + 1, // 합계열 포함
        },
        pasteType: "PASTE_FORMAT",
      },
    });

    const totalFormula = (row: number) =>
      dates.length
        ? `=SUM(C${row}:${column(totalColumn - 1)}${row})`
        : "=0";

    write(block.header, [
      ...dates.map(
        (date) =>
          `=DATE(${date.split("-").map(Number).join(",")})`
      ),
      "합계",
    ]);

    formatRow(
      block.header,
      totalColumn,
      {
        numberFormat: {
          type: "DATE",
          pattern: 'mm"월" dd"일"',
        },
      },
      "userEnteredFormat.numberFormat"
    );

    write(block.header + 1, dates.map(() => block.pattern));
    write(block.header + 2, dates.map(date => weekday(day(date))));

    const seats = dates.map((date) => {
      const values = [...new Set(
        departures
          .filter((d) =>
            d.departure_date === date &&
            d.course === block.course
          )
          .map((d) => d.seat)
      )];

      if (
        values.length !== 1 ||
        values[0] === null ||
        !Number.isFinite(values[0]) ||
        values[0] < 0
      ) {
        throw new Error(
          `${date} 공유 보유좌석을 확인해 주세요.`
        );
      }

      return values[0];
    });

    write(block.seatRow, [
      ...seats,
      totalFormula(block.seatRow),
    ]);

    let booked = 0;

    for (const variant of block.variants) {
      const source = dates.map((date) =>
        byKey.get(
          `${date}|${block.course}|${variant.name}`
        )
      );

      const people = source.map((d) =>
        d ? counts.get(d.id) ?? 0 : ""
      );

      booked += people.reduce<number>(
        (sum, n) => sum + Number(n),
        0
      );

      write(variant.row, [
        ...people,
        totalFormula(variant.row),
      ]);

      const prices = source.map((d) => {
        if (!d) return "";

        if (d.price === null || d.price === 0) {
          warnings.push(
            `${d.departure_date} ${variant.name} 상품가 미등록`
          );
          return "미등록";
        }

        if (!Number.isFinite(d.price) || d.price < 0) {
          throw new Error(
            `${d.departure_date} 상품가를 확인해 주세요.`
          );
        }

        return d.price;
      });

      write(variant.priceRow, prices);

      formatRow(
        variant.priceRow,
        totalColumn,
        {
          numberFormat: {
            type: "NUMBER",
            pattern: '#,##0"원"',
          },
        },
        "userEnteredFormat.numberFormat"
      );
    }

    write(block.bookedRow, [
      ...dates.map((_, i) => {
        const col = column(i + 2);

        return `=SUM(${block.variants
          .map((v) => `${col}${v.row}`)
          .join(",")})`;
      }),
      totalFormula(block.bookedRow),
    ]);

    write(block.remainingRow, [
      ...dates.map((_, i) => {
        const col = column(i + 2);

        return `=${col}${block.seatRow}-${col}${block.bookedRow}`;
      }),
      totalFormula(block.remainingRow),
    ]);

    totals.push(booked);
  });

  // 기존 마감 조건부 서식 중복 방지
  const oldRules = (sheet.conditionalFormats ?? [])
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) =>
      rule.ranges?.length === 1 &&
      BLOCKS.some((b) =>
        rule.ranges?.[0].startRowIndex ===
          b.remainingRow - 1 &&
        rule.ranges?.[0].endRowIndex ===
          b.remainingRow &&
        rule.ranges?.[0].startColumnIndex === 2
      )
    )
    .reverse();

  requests.unshift(
    ...oldRules.map(({ index }) => ({
      deleteConditionalFormatRule: {
        sheetId,
        index,
      },
    }))
  );

  BLOCKS.forEach((block, index) => {
    const dates = datesByBlock[index];
    if (!dates.length) return;

    const range = {
      sheetId,
      startRowIndex: block.remainingRow - 1,
      endRowIndex: block.remainingRow,
      startColumnIndex: 2,
      endColumnIndex: dates.length + 2,
    };

    // 취소 후 잔여석 복원 시 기본 색상 복구
    requests.push({
      repeatCell: {
        range,
        cell: {
          userEnteredFormat: {
            numberFormat: {
              type: "NUMBER",
              pattern: '0;-0;"마감"',
            },
            backgroundColor: {
              red: 0.85,
              green: 0.91,
              blue: 0.98,
            },
            textFormat: {
              foregroundColor: {
                red: 0,
                green: 0.2,
                blue: 0.7,
              },
            },
          },
        },
        fields:
          "userEnteredFormat.numberFormat," +
          "userEnteredFormat.backgroundColor," +
          "userEnteredFormat.textFormat.foregroundColor",
      },
    });

    const cell = `C${block.remainingRow}`;

    requests.push({
      addConditionalFormatRule: {
        index: 0,
        rule: {
          ranges: [range],
          booleanRule: {
            condition: {
              type: "CUSTOM_FORMULA",
              values: [{
                userEnteredValue:
                  `=AND(ISNUMBER(${cell}),${cell}<=0)`,
              }],
            },
            format: {
              backgroundColor: {
                red: 0.85,
                green: 0.1,
                blue: 0.1,
              },
              textFormat: {
                foregroundColor: {
                  red: 1,
                  green: 1,
                  blue: 1,
                },
              },
            },
          },
        },
      },
    });
  });

  return {
    requests,
    dateBlocks: BLOCKS.map((block, i) => ({
      header: block.header - 1,
      endRow: block.variants.at(-1)!.priceRow,
      endColumn: datesByBlock[i].length + 2,
    })),
    warnings,
    seatUsage: {
      threeNight: totals[0],
      fourNight: totals[1],
      total: totals[0] + totals[1],
    },
  };
}

export async function syncBaekduSeats(
  supabase: SupabaseClient
) {
  const { data: product, error: productError } =
    await supabase
      .from("products")
      .select("id")
      .eq("slug", PRODUCT_SLUG)
      .maybeSingle();

  if (productError) throw productError;

  if (!product) {
    throw new Error("백두산 2027 상품을 찾을 수 없습니다.");
  }

  const { data, error } = await supabase
    .from("departures")
    .select("id,departure_date,course,seat,variant,price")
    .eq("product_id", product.id)
    .order("departure_date");

  if (error) throw error;

  const departures = (data ?? []) as Departure[];

  if (!departures.length) {
    throw new Error("백두산 출발일 데이터가 없습니다.");
  }

  const reservations: Reservation[] = [];

  for (let offset = 0; ; offset += 500) {
    const result = await supabase
      .from("reservations")
      .select(
        "id,name,departure_id,people_count,status,reservation_people(id)"
      )
      .in("departure_id", departures.map((d) => d.id))
      .order("id")
      .range(offset, offset + 499);

    if (result.error) throw result.error;

    reservations.push(
      ...(result.data ?? []) as Reservation[]
    );

    if ((result.data?.length ?? 0) < 500) break;
  }

  const { sheets, spreadsheetId } =
    getGoogleSheetsClient(BAEKDU_SHEET_ID);

  const info = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: [`'${SHEET_NAME}'!1:30`],
    includeGridData: true,
    fields:
      "sheets(properties,conditionalFormats," +
      "data(startRow,startColumn," +
      "rowData(values(userEnteredValue,effectiveValue))))",
  });

  const sheet = info.data.sheets?.find(
    (s) => s.properties?.title === SHEET_NAME
  );

  if (!sheet) {
    throw new Error("백두산 거래처용 시트가 없습니다.");
  }

  const plan = withPastDepartures(sheet, s => buildBaekduSyncRequests(departures, reservations, s));

  // 관리자용 시트도 실제 쓰기 전에 검증
  const adminInfo = await sheets.spreadsheets.get({
    spreadsheetId: BAEKDU_ADMIN_SHEET_ID,
    ranges: [`'${SHEET_NAME}'!A1:K1000`],
    includeGridData: true,
    fields:
      "sheets(properties,conditionalFormats," +
      "data(startRow,startColumn," +
      "rowData(values(userEnteredValue))))",
  });

  const admin = adminInfo.data.sheets?.find(
    (s) => s.properties?.title === SHEET_NAME
  );

  if (!admin) {
    throw new Error("백두산 관리자용 시트가 없습니다.");
  }

  const adminTitle =
    admin.data?.[0]?.rowData?.[0]?.values?.[0]
      ?.userEnteredValue?.stringValue ?? "";

  if (!adminTitle.includes("백두산")) {
    throw new Error("백두산 관리자용 시트를 먼저 초기화해 주세요.");
  }

  const adminPlan = withPastDepartures(admin, s => buildBaekduAdminSyncRequests(departures, reservations, s), 11);
  plan.requests.push(...flightHeader(sheet, flightInfo, "horizontal"));
  adminPlan.requests.push(...flightHeader(admin, flightInfo, "admin"));

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests: plan.requests },
  });

  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: BAEKDU_ADMIN_SHEET_ID,
      requestBody: { requests: adminPlan.requests },
    });
  } catch (error) {
    console.error("BAEKDU ADMIN SYNC ERROR", error);

    throw new Error(
      "거래처용은 동기화됐지만 백두산 관리자용 동기화에 실패했습니다."
    );
  }

  return {
    success: true,
    syncedAt: new Date().toISOString(),
    departureCount: new Set(
      departures.map((d) => d.departure_date)
    ).size,
    reservationCount: reservations.length,
    seatUsage: plan.seatUsage,
    priceRowCount: 3,
    warnings: plan.warnings,
    adminSynced: true,
  };
}
