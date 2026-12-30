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

export function formatMoney(value: string) {
  const numbers = value.replace(/[^\d]/g, "");

  if (!numbers) return "";

  return Number(numbers).toLocaleString();
}

export function parseMoney(value: string) {
  return Number(value.replaceAll(",", "")) || 0;
}

export function calculateExtra(row: InvoiceExtraCharge) {
  const usd = row.currency === "USD";
  const rate = usd ? parseMoney(row.rate) : 1;
  const price = parseMoney(row.price);
  const quantity = Number(row.quantity);
  const scaled = Math.round(price * 100) * Math.round(rate * 100) * quantity;
  const automatic = Number.isSafeInteger(scaled) ? Math.round(scaled / 10000) : 0;
  const amount = row.override ? parseMoney(row.override) : automatic;
  const decimal = /^\d+(?:\.\d{1,2})?$/;
  const valid = row.label.trim() && price > 0 && rate > 0 &&
    (!usd || (decimal.test(row.price) && decimal.test(row.rate))) &&
    Number.isSafeInteger(quantity) && quantity > 0 &&
    Number.isSafeInteger(scaled) && isInvoiceAmount(amount) && amount > 0;
  const unit = usd ? `$${row.price} × ${rate.toLocaleString("ko-KR")}원` : `${price.toLocaleString("ko-KR")}원`;
  const adjusted = amount !== automatic;
  return { label: row.label.trim(), amount, valid, adjusted, automatic,
    detail: `${unit} × ${row.quantity}명${adjusted ? " (금액 조정)" : ""}` };
}

export function settlementInvoiceCharges(rows: InvoiceHistoryItem[], id: string) {
  const active = rows.filter(r => r.reservation_id === id && Number(r.amount) > 0);
  if (!active.some(r => r.extra_charges != null)) return null;
  const charges = latestExtraCharges(active);
  if (charges.some(row => !calculateExtra(row).valid)) throw new Error("추가비용 확인 필요");
  return charges;
}
