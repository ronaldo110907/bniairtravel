import { calculateExtra, formatMoney, type InvoiceExtraCharge } from "@/lib/invoices";

export default function ChargeRow({ row, index, update, remove, label = "추가비용" }: {
  row: InvoiceExtraCharge;
  index: number;
  update: (patch: Partial<InvoiceExtraCharge>) => void;
  remove: () => void;
  label?: string;
}) {
  const item = calculateExtra(row);
  const usd = row.currency === "USD";
  const field = "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-right text-sm text-slate-900";
  return (
    <div className="grid grid-cols-2 items-end gap-2 rounded-lg border bg-white p-2 text-xs text-slate-600 md:grid-cols-[minmax(0,1fr)_72px_94px_84px_60px_115px_42px]">
      <label className="col-span-2 min-w-0 md:col-span-1">항목명
        <input className={field.replace("text-right", "text-left")} aria-label={`항목명 ${index + 1}`} value={row.label} placeholder="예) 마사지 2회"
          onChange={e => update({ label: e.target.value })} />
      </label>
      <label className="min-w-0">통화
        <select className={field} aria-label={`통화 ${index + 1}`} value={row.currency}
          onChange={e => update({ currency: e.target.value === "USD" ? "USD" : "KRW", price: "", rate: "" })}>
          <option value="KRW">원</option><option value="USD">달러</option>
        </select>
      </label>
      <label className="min-w-0">단가 ({usd ? "$" : "원"})
        <input className={field} aria-label={`단가 ${index + 1}`} inputMode="decimal" value={row.price}
          onChange={e => {
            const value = e.target.value.replaceAll(",", "");
            if ((usd ? /^\d*(?:\.\d{0,2})?$/ : /^\d*$/).test(value)) {
              update({ price: usd ? value : formatMoney(value) });
            }
          }} />
      </label>
      <label className="min-w-0">환율 (원)
        <input className={field + " disabled:bg-gray-100"} aria-label={`환율 ${index + 1}`} inputMode="decimal" value={row.rate} disabled={!usd} placeholder={usd ? "직접 입력" : "—"}
          onChange={e => update({ rate: e.target.value.replaceAll(",", "") })} />
      </label>
      <label className="min-w-0">인원
        <input className={field} aria-label={`인원 ${index + 1}`} inputMode="numeric" value={row.quantity}
          onChange={e => {
            if (/^\d*$/.test(e.target.value)) update({ quantity: e.target.value });
          }} />
      </label>
      <label className="min-w-0 font-bold text-blue-700">합계 (원){item.adjusted && " · 조정"}
        <input className={field} aria-label={`합계 ${index + 1}`} inputMode="numeric" value={row.override || (item.automatic ? item.automatic.toLocaleString("ko-KR") : "")}
          onFocus={e => e.currentTarget.select()}
          onChange={e => {
            if (/^[\d,]*$/.test(e.target.value)) update({ override: formatMoney(e.target.value) });
          }} />
      </label>
      <button type="button" className="py-2 text-red-600" aria-label={`${label} ${index + 1} 삭제`}
        onClick={remove}>삭제</button>
    </div>
  );
}
