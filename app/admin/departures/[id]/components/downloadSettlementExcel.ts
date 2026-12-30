import type { InvoiceExtraCharge } from "@/lib/invoices";
import * as XLSX from "xlsx-js-style";

import { settlementAmounts, type CostItem } from "./settlementAmounts";

type Payment = {
  payment_date: string;
  payment_type: string;
  amount: number;
  memo?: string | null;
};

type SettlementExcelParams = {
  productName: string;
  departureDate: string;
  arrivalDate: string;

  reservationName: string;
  peopleCount: number;
  paidPeopleCount: number;

  unitPrice: number;
  airfare: number;
  landCost: number;
  otherCost: number;
  guideFee?: number | null;
  costItems?: CostItem[];
  salesItems?: (CostItem & { charge?: InvoiceExtraCharge })[];

  payments: Payment[];

  isCompleted: boolean;
};

export function downloadSettlementExcel({
  productName,
  departureDate,
  arrivalDate,
  reservationName,
  peopleCount,
  paidPeopleCount,
  unitPrice,
  airfare,
  landCost,
  otherCost,
  guideFee,
  costItems,
  salesItems = [],
  payments,
  isCompleted,
}: SettlementExcelParams) {
  const { guideCount, guideSales, extraTotal, productSales, totalPrice, totalAirfare, totalLandCost, totalCost, profit } =
    settlementAmounts({ peopleCount, paidPeopleCount, unitPrice, airfare, landCost, otherCost, guideFee, costItems, salesItems });

  const totalPayment = payments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0,
  );

  const unpaid = Math.max(totalPrice - totalPayment, 0);

  // ==============================
  // 엑셀 데이터
  // ==============================

  const rows: any[][] = [
    ["예약건별 정산내역", "", "", ""],

    ["상품명", productName, "예약자", reservationName],
    ["출발일", departureDate, "도착일", arrivalDate],
    [
      "인원",
      `${peopleCount}명`,
      "정산상태",
      isCompleted ? "정산완료" : "미정산",
    ],

    ["매 출", "", "", ""],

    ["구분", "단가", "인원", "금액"],
    ["상품가", unitPrice, paidPeopleCount, productSales],
  ];
  const separateFee = guideCount > 0 && guideFee != null;
  if (separateFee) rows.push(["인솔자 경비", "항공료 포함 합계", guideCount, guideSales]);
  const firstExtraRow = rows.length;
  for (const item of salesItems) {
    const c = item.charge;
    if (!c) {
      rows.push(["추가매출", item.name, "", item.amount]);
      continue;
    }
    const unit = c.currency === "USD" ? `$${c.price} × ${c.rate}원` : Number(c.price.replaceAll(",", ""));
    rows.push([item.name + (c.override ? " (조정)" : ""), unit, Number(c.quantity), item.amount]);
  }
  const showSalesTotal = guideCount > 0 || salesItems.length > 0;
  if (showSalesTotal) {
    rows.push(["총 매출", guideCount && !separateFee ? "인솔자 항공료 포함" : "", "", totalPrice]);
  }
  const paymentTitleRow = rows.length;
  const salesCell = `D${paymentTitleRow}`;
  rows.push(
    ["입 금 내 역", "", "", ""],

    ["입금일", "구분", "입금액", "메모"],
  );

  if (payments.length === 0) {
    rows.push(["-", "등록된 입금내역 없음", 0, "-"]);
  } else {
    payments.forEach((payment) => {
      rows.push([
        payment.payment_date,
        payment.payment_type,
        Number(payment.amount || 0),
        payment.memo || "",
      ]);
    });
  }

  rows.push(
    ["총 입금액", "", totalPayment, ""],
    ["미수금", "", unpaid, ""],

    ["원 가", "", "", ""],

    ["구분", "단가", "인원", "금액"],
    ["항공료", airfare, peopleCount, totalAirfare],
    ["랜드비", landCost, paidPeopleCount, totalLandCost],
    ...(costItems ?? []).map(item => ["기타비용", item.name, "", item.amount]),
    ["기타비용 합계", "", "", extraTotal],

    ["총 원가", "", "", totalCost],
    ["예약 수익", "", "", profit],

    // 결재란
    ["", "결재", "계", "대표님"],
    ["", "", "", ""],
  );

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // ==============================
  // 셀 병합
  // ==============================

  const paymentStartRow = paymentTitleRow + 2;
  const paymentCount = Math.max(payments.length, 1);

  const totalPaymentRow = paymentStartRow + paymentCount;

  const unpaidRow = totalPaymentRow + 1;

  const costTitleRow = unpaidRow + 1;

  const costHeaderRow = costTitleRow + 1;

  const airfareRow = costHeaderRow + 1;

  const landRow = airfareRow + 1;

  const itemCount = costItems?.length ?? 0;
  const otherRow = landRow + 1 + itemCount;

  const totalCostRow = otherRow + 1;

  const profitRow = totalCostRow + 1;

  // ==============================
  // 엑셀 자동 계산 수식
  // ==============================

  // 상품가 금액 = 단가 × 유료인원
  ws["D7"] = {
    t: "n",
    f: "B7*C7",
    v: productSales,
  };
  const flight = airfareRow + 1;
  salesItems.forEach(({ charge, amount }, i) => {
    if (!charge || charge.override) return;
    const n = firstExtraRow + i + 1;
    const unit = charge.currency === "USD" ? `${Number(charge.price)}*${Number(charge.rate)}` : `B${n}`;
    ws[`D${n}`] = { t: "n", f: `ROUND(${unit}*C${n},0)`, v: amount };
  });
  if (showSalesTotal) {
    const base = !guideCount ? "D7" : separateFee ? "D7+D8" : `D7+B${flight}*(C${flight}-C7)`;
    const extras = salesItems.length ? `+SUM(D${firstExtraRow + 1}:D${paymentTitleRow - 1})` : "";
    ws[salesCell] = { t: "n", f: base + extras, v: totalPrice };
  }
  if (guideCount > 0) {
    ws["C" + flight] = { t: "n", f: separateFee ? "C7+C8" : "C7+" + guideCount, v: peopleCount };
    ws["C" + (landRow + 1)] = { t: "n", f: "C7", v: paidPeopleCount };
  }

  // 총 입금액 = 입금내역 합계
  const totalPaymentCell = XLSX.utils.encode_cell({
    r: totalPaymentRow,
    c: 2,
  });

  const paymentFirstExcelRow = paymentStartRow + 1;
  const paymentLastExcelRow = paymentStartRow + paymentCount;

  ws[totalPaymentCell] = {
    t: "n",
    f:
      payments.length > 0
        ? `SUM(C${paymentFirstExcelRow}:C${paymentLastExcelRow})`
        : "0",
    v: totalPayment,
  };

  // 미수금 = 총 매출 - 총 입금액
  const unpaidCell = XLSX.utils.encode_cell({
    r: unpaidRow,
    c: 2,
  });

  ws[unpaidCell] = {
    t: "n",
    f: `MAX(${salesCell}-${totalPaymentCell},0)`,
    v: unpaid,
  };

  // 항공료 금액 = 단가 × 전체인원
  const airfareAmountCell = XLSX.utils.encode_cell({
    r: airfareRow,
    c: 3,
  });

  ws[airfareAmountCell] = {
    t: "n",
    f: `B${airfareRow + 1}*C${airfareRow + 1}`,
    v: totalAirfare,
  };

  // 랜드비 금액 = 단가 × 유료인원
  const landAmountCell = XLSX.utils.encode_cell({
    r: landRow,
    c: 3,
  });

  ws[landAmountCell] = {
    t: "n",
    f: `B${landRow + 1}*C${landRow + 1}`,
    v: totalLandCost,
  };

  // 총 원가 = 항공료 + 랜드비 + 기타비용
  if (itemCount > 0) {
    ws["D" + (otherRow + 1)] = { t: "n", f: `SUM(D${landRow + 2}:D${otherRow})`, v: extraTotal };
  }
  const totalCostCell = XLSX.utils.encode_cell({
    r: totalCostRow,
    c: 3,
  });

  ws[totalCostCell] = {
    t: "n",
    f: `D${airfareRow + 1}+D${landRow + 1}+D${otherRow + 1}`,
    v: totalCost,
  };

  // 예약 수익 = 총 매출 - 총 원가
  const profitCell = XLSX.utils.encode_cell({
    r: profitRow,
    c: 3,
  });

  ws[profitCell] = {
    t: "n",
    f: `${salesCell}-${totalCostCell}`,
    v: profit,
  };

  const approvalHeaderRow = profitRow + 1;
  const approvalBottomRow = approvalHeaderRow + 1;

  ws["!merges"] = [
    // 제목
    {
      s: { r: 0, c: 0 },
      e: { r: 0, c: 3 },
    },

    // 매출 제목
    {
      s: { r: 4, c: 0 },
      e: { r: 4, c: 3 },
    },

    ...salesItems.flatMap((item, i) => item.charge ? [] : ({
      s: { r: firstExtraRow + i, c: 1 }, e: { r: firstExtraRow + i, c: 2 },
    })),
    // 입금내역 제목
    {
      s: { r: paymentTitleRow, c: 0 },
      e: { r: paymentTitleRow, c: 3 },
    },

    // 총 입금액
    {
      s: { r: totalPaymentRow, c: 0 },
      e: { r: totalPaymentRow, c: 1 },
    },

    // 미수금
    {
      s: { r: unpaidRow, c: 0 },
      e: { r: unpaidRow, c: 1 },
    },

    // 원가 제목
    {
      s: { r: costTitleRow, c: 0 },
      e: { r: costTitleRow, c: 3 },
    },

    ...Array.from({ length: itemCount }, (_, i) => ({
      s: { r: landRow + 1 + i, c: 1 }, e: { r: landRow + 1 + i, c: 2 },
    })),
    // 총 원가
    {
      s: { r: totalCostRow, c: 0 },
      e: { r: totalCostRow, c: 2 },
    },

    // 예약 수익
    {
      s: { r: profitRow, c: 0 },
      e: { r: profitRow, c: 2 },
    },

    // 결재 - 세로 병합
    {
      s: { r: approvalHeaderRow, c: 1 },
      e: { r: approvalBottomRow, c: 1 },
    },

    // 계 - 서명칸 세로 병합
    {
      s: { r: approvalHeaderRow + 1, c: 2 },
      e: { r: approvalBottomRow, c: 2 },
    },

    // 대표님 - 서명칸 세로 병합
    {
      s: { r: approvalHeaderRow + 1, c: 3 },
      e: { r: approvalBottomRow, c: 3 },
    },
  ];

  // ==============================
  // 열 너비
  // ==============================

  ws["!cols"] = [{ wch: 18 }, { wch: 22 }, { wch: 16 }, { wch: 24 }];

  // ==============================
  // 행 높이
  // ==============================

  ws["!rows"] = rows.map((_, index) => {
    if (index === 0) {
      return { hpt: 34 };
    }

    if (index === 4 || index === paymentTitleRow || index === costTitleRow) {
      return { hpt: 25 };
    }

    // 결재란 높이
    if (index === approvalHeaderRow) {
      return { hpt: 22 };
    }

    // 계 / 대표님 서명 공간 높이
    if (index === approvalHeaderRow + 1 || index === approvalBottomRow) {
      return { hpt: 60 };
    }
    return { hpt: 21 };
  });

  // ==============================
  // 공통 셀 스타일
  // ==============================

  const range = XLSX.utils.decode_range(ws["!ref"] || "A1:D1");

  for (let row = range.s.r; row <= range.e.r; row++) {
    for (let col = range.s.c; col <= range.e.c; col++) {
      const address = XLSX.utils.encode_cell({
        r: row,
        c: col,
      });

      if (!ws[address]) {
        ws[address] = {
          t: "s",
          v: "",
        };
      }

      ws[address].s = {
        font: {
          name: "맑은 고딕",
          sz: 10,
        },

        alignment: {
          vertical: "center",
        },

        border: {
          top: {
            style: "thin",
            color: { rgb: "BFBFBF" },
          },
          bottom: {
            style: "thin",
            color: { rgb: "BFBFBF" },
          },
          left: {
            style: "thin",
            color: { rgb: "BFBFBF" },
          },
          right: {
            style: "thin",
            color: { rgb: "BFBFBF" },
          },
        },
      };
    }
  }

  // ==============================
  // 메인 제목
  // ==============================

  ws["A1"].s = {
    font: {
      name: "맑은 고딕",
      sz: 18,
      bold: true,
    },

    alignment: {
      horizontal: "center",
      vertical: "center",
    },

    border: {
      top: {
        style: "medium",
        color: { rgb: "000000" },
      },
      bottom: {
        style: "medium",
        color: { rgb: "000000" },
      },
      left: {
        style: "medium",
        color: { rgb: "000000" },
      },
      right: {
        style: "medium",
        color: { rgb: "000000" },
      },
    },
  };
  // ==============================
  // 제목 외곽 테두리
  // ==============================

  // 제목 위/아래 굵은선
  ["A1", "B1", "C1", "D1"].forEach((address) => {
    if (!ws[address]) {
      ws[address] = { t: "s", v: "" };
    }

    ws[address].s = {
      ...ws[address].s,
      border: {
        ...ws[address].s?.border,

        top: {
          style: "medium",
          color: { rgb: "000000" },
        },

        bottom: {
          style: "medium",
          color: { rgb: "000000" },
        },
      },
    };
  });

  // 제목 왼쪽 끝
  ws["A1"].s.border.left = {
    style: "medium",
    color: { rgb: "000000" },
  };

  // 제목 오른쪽 끝
  ws["D1"].s.border.right = {
    style: "medium",
    color: { rgb: "000000" },
  };

  // 제목 아래 굵은선 전체 A:D
  ["A1", "B1", "C1", "D1"].forEach((address) => {
    if (!ws[address]) {
      ws[address] = { t: "s", v: "" };
    }

    ws[address].s = {
      ...ws[address].s,
      border: {
        ...ws[address].s?.border,
        bottom: {
          style: "medium",
          color: { rgb: "000000" },
        },
      },
    };
  });

  // ==============================
  // 기본정보 라벨
  // ==============================

  ["A2", "C2", "A3", "C3", "A4", "C4"].forEach((address) => {
    ws[address].s = {
      ...ws[address].s,

      font: {
        name: "맑은 고딕",
        sz: 10,
        bold: true,
      },

      fill: {
        fgColor: {
          rgb: "F2F2F2",
        },
      },

      alignment: {
        horizontal: "center",
        vertical: "center",
      },
    };
  });

  // ==============================
  // 구역 제목
  // ==============================

  const sectionRows = [4, paymentTitleRow, costTitleRow];

  sectionRows.forEach((row) => {
    const address = XLSX.utils.encode_cell({
      r: row,
      c: 0,
    });

    ws[address].s = {
      font: {
        name: "맑은 고딕",
        sz: 11,
        bold: true,
        color: {
          rgb: "FFFFFF",
        },
      },

      fill: {
        fgColor: {
          rgb: "4472C4",
        },
      },

      alignment: {
        horizontal: "center",
        vertical: "center",
      },

      border: {
        top: {
          style: "thin",
          color: { rgb: "4472C4" },
        },
        bottom: {
          style: "thin",
          color: { rgb: "4472C4" },
        },
        left: {
          style: "thin",
          color: { rgb: "4472C4" },
        },
        right: {
          style: "thin",
          color: { rgb: "4472C4" },
        },
      },
    };
  });

  // ==============================
  // 표 헤더
  // ==============================

  const headerRows = [5, paymentTitleRow + 1, costHeaderRow];

  headerRows.forEach((row) => {
    for (let col = 0; col <= 3; col++) {
      const address = XLSX.utils.encode_cell({
        r: row,
        c: col,
      });

      ws[address].s = {
        ...ws[address].s,

        font: {
          name: "맑은 고딕",
          sz: 10,
          bold: true,
        },

        fill: {
          fgColor: {
            rgb: "D9EAF7",
          },
        },

        alignment: {
          horizontal: "center",
          vertical: "center",
        },
      };
    }
  });

  // ==============================
  // 금액 표시
  // ==============================

  Object.keys(ws).forEach((key) => {
    if (key.startsWith("!")) return;

    const cell = ws[key];

    if (cell && typeof cell.v === "number") {
      cell.z = '#,##0"원"';

      cell.s = {
        ...cell.s,

        alignment: {
          horizontal: "right",
          vertical: "center",
        },
      };
    }
  });

  // 인원 숫자는 원 표시 제거
  const airfarePeopleCell = XLSX.utils.encode_cell({
    r: airfareRow,
    c: 2,
  });

  const landPeopleCell = XLSX.utils.encode_cell({
    r: landRow,
    c: 2,
  });

  ["C7", ...salesItems.flatMap((item, i) => item.charge ? [`C${firstExtraRow + i + 1}`] : []), ...(separateFee ? ["C8"] : []), airfarePeopleCell, landPeopleCell].forEach((address) => {
    if (ws[address]) {
      ws[address].z = '0"명"';

      ws[address].s = {
        ...ws[address].s,
        alignment: {
          horizontal: "center",
          vertical: "center",
        },
      };
    }
  });

  // ==============================
  // 총계 강조
  // ==============================

  [...(showSalesTotal ? [paymentTitleRow - 1] : []), totalPaymentRow, unpaidRow, totalCostRow, profitRow].forEach((row) => {
    for (let col = 0; col <= 3; col++) {
      const address = XLSX.utils.encode_cell({
        r: row,
        c: col,
      });

      ws[address].s = {
        ...ws[address].s,

        font: {
          name: "맑은 고딕",
          sz: 10,
          bold: true,
        },

        fill: {
          fgColor: {
            rgb: row === profitRow ? "E2F0D9" : "FFF2CC",
          },
        },
      };
    }
  });

  // ==============================
  // 결재란 최종 스타일
  // ==============================

  for (let row = approvalHeaderRow; row <= approvalBottomRow; row++) {
    for (let col = 1; col <= 3; col++) {
      const address = XLSX.utils.encode_cell({
        r: row,
        c: col,
      });

      if (!ws[address]) {
        ws[address] = {
          t: "s",
          v: "",
        };
      }

      ws[address].s = {
        ...ws[address].s,

        font: {
          name: "맑은 고딕",
          sz: 10,
          bold: true,
        },

        alignment: {
          horizontal: "center",
          vertical: "center",
        },

        border: {
          top: {
            style: "medium",
            color: { rgb: "000000" },
          },
          bottom: {
            style: "medium",
            color: { rgb: "000000" },
          },
          left: {
            style: "medium",
            color: { rgb: "000000" },
          },
          right: {
            style: "medium",
            color: { rgb: "000000" },
          },
        },
      };
    }
  }
  // ==============================
  // 결재란 왼쪽 빈칸 테두리 제거
  // ==============================

  for (let row = approvalHeaderRow; row <= approvalBottomRow; row++) {
    const address = XLSX.utils.encode_cell({
      r: row,
      c: 0, // A열
    });

    if (ws[address]) {
      ws[address].s = {
        ...ws[address].s,
        border: {},
      };
    }
  }

  // ==============================
  // A4 인쇄 설정
  // ==============================

  ws["!pageSetup"] = {
    paperSize: 9,
    orientation: "portrait",
    fitToWidth: 1,
    fitToHeight: 0,
  };

  ws["!margins"] = {
    left: 0.7,
    right: 0.7,
    top: 1.7,
    bottom: 1.7,
    header: 0.15,
    footer: 0.15,
  };

  // 인쇄 영역 - 무조건 A:D
  ws["!printArea"] = `A1:D${approvalBottomRow + 1}`;

  // 인쇄 영역 - 결재란까지 포함
  ws["!printArea"] = `A1:D${approvalBottomRow + 1}`;

  // ==============================
  // 파일 생성
  // ==============================

  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(wb, ws, "예약 정산");

  XLSX.writeFile(wb, `정산_${reservationName}_${departureDate}.xlsx`);
}
