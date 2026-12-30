export type InvoiceExtraCharge = {
  label: string;
  currency: "KRW" | "USD";
  price: string;
  rate: string;
  quantity: string;
  override: string;
};

export type InvoiceHistoryItem = {
  id: string | number;
  reservation_id: string;
  invoice_type: string;
  amount: number | string;
  created_at: string;
  extra_charges?: InvoiceExtraCharge[] | null;
};

// The API sorts newest first. Never merge snapshots across installments.
export function latestExtraCharges(rows: InvoiceHistoryItem[]) {
  const extras = rows.find(row => row.extra_charges != null)?.extra_charges ?? [];
  if (!Array.isArray(extras) || extras.some(row =>
    !row || !["KRW", "USD"].includes(row.currency) ||
    [row.label, row.price, row.rate, row.quantity, row.override].some(v => typeof v !== "string")
  )) throw new Error("지난 청구의 추가비용을 불러오지 못했습니다. 청구 내역을 확인해 주세요.");
  return extras;
}

export function isInvoiceAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function invoiceHistoryTotal(rows: InvoiceHistoryItem[]) {
  return rows.reduce((total, row) => {
    const amount = Number(row.amount);
    if (!isInvoiceAmount(amount) || !Number.isSafeInteger(total + amount)) {
      throw new Error("청구 이력의 금액을 확인해주세요.");
    }
    return total + amount;
  }, 0);
}

export const invoiceTypeLabels: Record<string, string> = {
  deposit: "계약금", interim: "중도금", balance: "잔금",
};
