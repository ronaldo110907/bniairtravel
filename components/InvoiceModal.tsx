"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import InvoiceHistoryEditor from "@/components/admin/InvoiceHistoryEditor";
import { invoiceHistoryTotal, isInvoiceAmount, latestExtraCharges, type InvoiceExtraCharge, type InvoiceHistoryItem } from "@/lib/invoices";
import CancellationSection from "@/components/sections/CancellationSection";
import { assertAdminSession } from "@/lib/auth/client";
import { supabase } from "@/lib/supabase";
import { downloadInvoiceHwpx, generateInvoiceHwpx, invoiceLabel, invoiceFilename, type InvoiceDocument } from "@/lib/invoiceHwpx";

type ReservationPeople = {
  id: string;
  name?: string | null;
  passport_name?: string | null;
  passport_sex?: string | null;
  passport_birth?: string | null;
  passport_number?: string | null;
  passport_expiry?: string | null;
  is_guide?: boolean | null;
};

type Reservation = {
  id: string;
  name: string;
  product: string;
  departure_date: string;
  people?: ReservationPeople[];
  departure_price?: number;
  departure_variant?: string | null;
  departure_id: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  reservation: Reservation | null;
  onGenerated?: () => void;
};

const accounts = [
  {
    label: "전세기계좌",
    name: "신한은행",
    number: "110-499-221610",
    owner: "송선호(비엔아이항공여행)",
  },
  {
    label: "개인계좌",
    name: "신한은행",
    number: "618-04-268807",
    owner: "송선호",
  },
  {
    label: "사업자계좌",
    name: "신한은행",
    number: "100-028-911100",
    owner: "비엔아이항공여행",
  },
];

function formatMoney(value: string) {
  const numbers = value.replace(/[^\d]/g, "");

  if (!numbers) return "";

  return Number(numbers).toLocaleString();
}

function parseMoney(value: string) {
  return Number(value.replaceAll(",", "")) || 0;
}

type ExtraCharge = InvoiceExtraCharge & { id: number };

function calculateExtra(row: ExtraCharge) {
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

export default function InvoiceModal({
  open,
  onClose,
  reservation,
  onGenerated,
}: Props) {
  const invoiceRef = useRef<HTMLDivElement>(null);
  const savedPrintRef = useRef<HTMLDivElement>(null);
  const [savedDocument, setSavedDocument] = useState<InvoiceDocument | null>(null);
  const savedHwpx = useRef<Blob | null>(null);

  const [sender, setSender] = useState("이민우 부장");
  const [receiver, setReceiver] = useState("");
  const [totalPrice, setTotalPrice] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [previousInvoiceAmount, setPreviousInvoiceAmount] = useState(0);
  const [currentInvoiceAmount, setCurrentInvoiceAmount] = useState("");
  const [invoiceLoading, setInvoiceLoading] = useState(true);
  const [invoices, setInvoices] = useState<InvoiceHistoryItem[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [editingHistory, setEditingHistory] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const printingRef = useRef(false);
  const historyRequest = useRef(0);
  const [commission, setCommission] = useState("");
  const [extras, setExtras] = useState<ExtraCharge[]>([]);
  const nextExtraId = useRef(0);
  const restoreExtras = useRef(true);
  function updateExtra(id: number, change: Partial<ExtraCharge>) {
    setExtras(rows => rows.map(row => row.id === id ? {
      ...row,
      ...change,
      override: change.override ?? (change.label !== undefined ? row.override : ""),
    } : row));
  }
  const [paymentDueDate, setPaymentDueDate] = useState("");
  const [invoiceNotice, setInvoiceNotice] = useState("");
  const [customerType, setCustomerType] = useState<"individual" | "agency">(
    "individual",
  );
  const [invoiceType, setInvoiceType] = useState<
    "deposit" | "interim" | "balance"
  >("deposit");
  const [account, setAccount] = useState("전세기계좌");

  const peopleCount = reservation?.people?.length ?? 0;
  const productName = reservation?.departure_variant?.trim() || reservation?.product || "";
  const guideCount = reservation?.people?.filter((person) => person.is_guide === true).length ?? 0;
  const payingPeopleCount = peopleCount - guideCount;
  const totalAmount = (reservation?.departure_price ?? 0) * payingPeopleCount;
  const charges = extras.map(calculateExtra);
  const extraTotal = charges.reduce((sum, item) => sum + item.amount, 0);
  const enteredTotalPrice = parseMoney(totalPrice) + extraTotal;
  const enteredCurrentInvoiceAmount = parseMoney(currentInvoiceAmount);

  const enteredCommission =
    customerType === "agency" ? parseMoney(commission) : 0;

  const remaining = Math.max(enteredTotalPrice - previousInvoiceAmount - enteredCommission, 0);
  const balance = Math.max(remaining - enteredCurrentInvoiceAmount, 0);

  const amountToPay = enteredCurrentInvoiceAmount;
  const today = new Date().toISOString().split("T")[0];
  const selectedAccount =
    accounts.find((item) => item.label === account) ?? accounts[0];

  const loadInvoices = useCallback(async () => {
    if (!reservation?.id) return [];
    const requestId = ++historyRequest.current;
    setInvoiceLoading(true);
    setHistoryError("");
    try {
      const response = await fetch(`/api/admin/invoices?reservationId=${encodeURIComponent(reservation.id)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "청구 이력을 불러오지 못했습니다.");
      const rows: InvoiceHistoryItem[] = result.invoices;
      const total = invoiceHistoryTotal(rows);
      if (requestId === historyRequest.current) {
        // Refreshes before printing and after a correction must preserve edits.
        if (restoreExtras.current) {
          const saved = latestExtraCharges(rows);
          setExtras(saved.map(row => ({ ...row, id: nextExtraId.current++ })));
          restoreExtras.current = false;
        }
        setInvoices(rows);
        setPreviousInvoiceAmount(total);
      }
      return rows;
    } catch (error) {
      if (requestId === historyRequest.current) setHistoryError(error instanceof Error ? error.message : "청구 이력을 불러오지 못했습니다.");
      throw error;
    } finally { if (requestId === historyRequest.current) setInvoiceLoading(false); }
  }, [reservation?.id]);

  useEffect(() => {
    setCurrentInvoiceAmount("");
    setCommission("");
    restoreExtras.current = true;
    setExtras([]);
    setPreviousInvoiceAmount(0);
    setInvoices([]);
    setHistoryError("");
    setEditingHistory(false);
    setSavedDocument(null);
    savedHwpx.current = null;
    savedPrintRef.current?.replaceChildren();
    if (open && reservation?.id) void loadInvoices().catch(() => {});
    const requests = historyRequest;
    return () => { requests.current++; };
  }, [open, reservation?.id, loadInvoices]);

  useEffect(() => {
    setTotalPrice(totalAmount.toLocaleString());
  }, [open, totalAmount, reservation?.id]);

  useEffect(() => {
    const price = reservation?.departure_price;
    setUnitPrice(price != null && Number.isFinite(price) && price >= 0
      ? price.toLocaleString()
      : "");
  }, [open, reservation?.id, reservation?.departure_price]);

  async function finishPrint() {
    // Only after the print snapshot is finished may this invoice enter the previous total.
    setCurrentInvoiceAmount("");
    try { await loadInvoices(); } catch { /* The history error is displayed and blocks further printing. */ }
    printingRef.current = false;
    setIsPrinting(false);
  }

  const printOptions = {
    contentRef: invoiceRef,
    onBeforePrint: assertAdminSession,
    onAfterPrint: () => {
      if (invoiceType === "balance") onGenerated?.();
      void finishPrint();
    },
    onPrintError: () => {
      alert("청구 이력은 저장되었지만 인쇄를 완료하지 못했습니다. 이력을 확인해주세요. 잘못 저장한 금액은 정정할 수 있습니다.");
      void finishPrint();
    },
    documentTitle: invoiceFilename({ departureDate: reservation?.departure_date ?? "", product: productName, name: reservation?.name ?? "", invoiceType }).replace(/\.hwpx$/, ""),
    pageStyle: `
  @page {
    size: A4 portrait;
    margin: 6mm;
  }

  @media print {
    .no-print {
  display: none !important;
}
    .invoice-extra-print { display: table-row !important; }
    .invoice-deduction-print { display: inline !important; }
    .invoice-cover > .invoice-box { margin-top: 10px; }
    .invoice-cover > .invoice-box td { padding-block: 4px; }
    .invoice-cover > .invoice-box input { padding-block: 3px; }
    .invoice-cover > .invoice-box > div { padding-block: 5px; }
    .invoice-cover .invoice-account { padding-block: 6px; }
    html,
    body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }

    .invoice-page {
      width: 100% !important;
      max-width: none !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      overflow: visible !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      zoom: 0.68;
    }

    .invoice-box,
    table,
    tbody,
    tr {
      break-inside: avoid !important;
      page-break-inside: avoid !important;
    }

    input {
      color: #111827 !important;
      background: transparent !important;
    }

    .print-page-break{
      break-before: page;
      page-break-before: always;
    }
  }
`,
  };
  const handlePrint = useReactToPrint(printOptions);
  const handleSavedPrint = useReactToPrint({
    contentRef: savedPrintRef,
    documentTitle: savedDocument ? invoiceFilename(savedDocument).replace(/\.hwpx$/, "") : "BNI_Invoice",
    pageStyle: printOptions.pageStyle,
    onBeforePrint: assertAdminSession,
    onAfterPrint: () => { printingRef.current = false; setIsPrinting(false); },
    onPrintError: () => {
      alert("인쇄를 완료하지 못했습니다. 청구이력을 추가하지 않았으니 다시 인쇄할 수 있습니다.");
      printingRef.current = false; setIsPrinting(false);
    },
  });
  const outputInvoice = async (format: "print" | "hwpx") => {
    if (printingRef.current || invoiceLoading || historyError || editingHistory) return;
    if (!reservation?.id) { alert("예약 정보를 확인할 수 없습니다."); return; }
    const invalid = charges.findIndex(item => !item.valid);
    if (invalid >= 0 || !isInvoiceAmount(enteredTotalPrice)) {
      alert(invalid >= 0 ? `추가비용 ${invalid + 1}번째 줄의 항목명, 단가, 인원, 환율과 합계를 확인해 주세요. 사용하지 않는 줄은 삭제해 주세요.` : "여행경비와 추가비용 합계를 확인해 주세요.");
      return;
    }
    const amount = parseMoney(currentInvoiceAmount);
    if (!isInvoiceAmount(amount) || amount === 0) { alert("이번 청구금액을 입력해주세요."); return; }
    if (amount > remaining) {
      alert("이번 청구금액이 이전 청구금액과 커미션을 차감한 잔액보다 큽니다."); return;
    }
    printingRef.current = true;
    setIsPrinting(true);
    let saved = false;
    const snapshot: InvoiceDocument = {
      reservationId: reservation.id, name: reservation.name, product: productName,
      departureDate: reservation.departure_date, people: (reservation.people ?? []).map(person => ({ ...person })),
      sender, receiver, date: today, invoiceType, customerType, unitPrice: parseMoney(unitPrice),
      total: enteredTotalPrice, previous: previousInvoiceAmount, current: amount, commission: enteredCommission,
      extras: charges.map(({ label, detail, amount }) => ({ label, detail, amount })),
      dueDate: paymentDueDate, notice: invoiceNotice, account: { ...selectedAccount },
    };
    const printSnapshot = invoiceRef.current?.cloneNode(true) as HTMLDivElement | undefined;
    try {
      await assertAdminSession();
      // Prepare the file before saving: template/ZIP failures must not create a charge.
      const hwpx = format === "hwpx" ? await generateInvoiceHwpx(snapshot) : null;
      const latest = await loadInvoices();
      if (invoiceHistoryTotal(latest) !== previousInvoiceAmount) {
        alert("청구 이력이 변경되어 이전 청구액을 갱신했습니다. 금액을 확인한 뒤 다시 인쇄해주세요.");
        return;
      }
      const { error } = await supabase.from("reservation_invoices").insert({
        reservation_id: reservation.id, invoice_type: invoiceType, amount,
        extra_charges: extras.map(({ label, currency, price, rate, quantity, override }) =>
          ({ label: label.trim(), currency, price, rate, quantity, override })),
      });
      if (error) throw new Error("인보이스 청구 이력을 저장하지 못했습니다.");
      saved = true;
      setSavedDocument(snapshot);
      savedHwpx.current = hwpx;
      if (printSnapshot) savedPrintRef.current?.replaceChildren(printSnapshot);
      if (format === "hwpx") {
        downloadInvoiceHwpx(hwpx!, snapshot);
        if (snapshot.invoiceType === "balance") onGenerated?.();
        await finishPrint();
        return;
      }
      // Let React render the print view without adding this charge to the previous amount.
      window.setTimeout(() => handlePrint(), 50);
    } catch (error) {
      alert(saved ? "청구이력은 저장되었습니다. 아래 ‘방금 저장한 청구서’에서 다시 받아주세요. 추가 저장은 필요하지 않습니다." : error instanceof Error ? error.message : "인보이스를 생성하지 못했습니다.");
      if (saved) await finishPrint();
    } finally {
      if (!saved) { printingRef.current = false; setIsPrinting(false); }
    }
  };

  const repeatOutput = async (format: "print" | "hwpx") => {
    if (!savedDocument || printingRef.current || editingHistory || invoiceLoading || historyError) return;
    printingRef.current = true; setIsPrinting(true);
    try {
      await assertAdminSession();
      if (format === "print") { handleSavedPrint(); return; }
      const blob = savedHwpx.current ?? await generateInvoiceHwpx(savedDocument);
      savedHwpx.current = blob;
      downloadInvoiceHwpx(blob, savedDocument);
    } catch (error) {
      alert(error instanceof Error ? error.message : "저장한 청구서를 다시 받지 못했습니다.");
    }
    printingRef.current = false; setIsPrinting(false);
  };

  if (!open || !reservation) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div style={{ display: "none" }}><div ref={savedPrintRef} /></div>
      <div className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between border-b bg-white px-6 py-4">
          <h2 className="text-2xl font-bold">📄 인보이스 생성</h2>

          <button
            type="button"
            onClick={onClose}
            disabled={isPrinting || editingHistory}
            className="rounded-lg border px-4 py-2"
          >
            닫기
          </button>
        </div>

        <div className={`min-h-0 flex-1 overflow-y-auto ${isPrinting ? "pointer-events-none" : ""}`} inert={isPrinting}>
          <div className="no-print px-6 pt-4">
            {invoiceLoading && <p role="status" className="mb-2 text-sm text-gray-600">청구 이력 불러오는 중…</p>}
            {historyError && <div role="alert" className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{historyError} <button type="button" disabled={isPrinting} onClick={() => void loadInvoices().catch(() => {})} className="underline">다시 불러오기</button></div>}
            <InvoiceHistoryEditor key={`${reservation.id}:${open}`} invoices={invoices} reservationId={reservation.id} disabled={isPrinting || invoiceLoading || !!historyError} onEditingChange={setEditingHistory} onSaved={async () => { setSavedDocument(null); savedHwpx.current = null; savedPrintRef.current?.replaceChildren(); await loadInvoices(); }} />
          </div>
          <div ref={invoiceRef} className="invoice-page invoice-cover bg-white p-6">
            <img
              src="/images/invoice/BNIheader.jpg"
              alt="Header"
              className="mb-4 w-full"
            />

            <div className="mx-auto mb-4 w-fit bg-gray-200 px-10 py-2">
              <h2 className="text-4xl font-light tracking-[0.4em]">
                청 구 서 (INVOICE)
              </h2>
            </div>

            <div className="space-y-3 text-lg">
              <div className="flex items-center">
                <span className="w-24">▶ 수 신</span>

                <input
                          disabled={isPrinting}
                  value={receiver}
                  onChange={(event) => setReceiver(event.target.value)}
                  className="flex-1 border-b border-gray-400 bg-transparent outline-none"
                />
              </div>

              <div className="mt-4 flex items-center gap-3">
                <span className="w-20 font-semibold">▶ 발신</span>

                <span className="font-medium">B.N.I(비엔아이)항공여행</span>

                {isPrinting ? (
                  <span className="rounded-lg px-3 py-2 font-medium">
                    {sender}
                  </span>
                ) : (
                  <select
                          disabled={isPrinting}
                    value={sender}
                    onChange={(event) => setSender(event.target.value)}
                    className="rounded-lg border px-3 py-2"
                  >
                    <option>송선호 대표</option>
                    <option>정서인 실장</option>
                    <option>이민우 부장</option>
                  </select>
                )}
              </div>

              <div className="flex items-center">
                <span className="w-24">▶ 발신일</span>

                <input
                          disabled={isPrinting}
                  type="date"
                  value={today}
                  readOnly
                  className="flex-1 border-b border-gray-400 bg-transparent outline-none"
                />
              </div>
            </div>

            <div className="invoice-box mt-3 rounded-lg border border-gray-300">
              <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                예약정보
              </div>

              <div className="grid grid-cols-[120px_1fr] gap-y-3 p-4 text-sm">
                <div className="font-semibold text-gray-600">예약자</div>
                <div>
                  {reservation.name}
                  {peopleCount > 1 ? ` 외 ${peopleCount - 1}명` : ""}
                </div>

                <div className="font-semibold text-gray-600">상품</div>
                <div>{productName}</div>

                <div className="font-semibold text-gray-600">출발일</div>
                <div>{reservation.departure_date}</div>

                <div className="font-semibold text-gray-600">인원</div>
                <div>{peopleCount}명{guideCount > 0 ? ` (청구 ${payingPeopleCount}명 · 인솔자 FREE ${guideCount}명)` : ""}</div>
              </div>
            </div>

            <div className="invoice-box mt-3 rounded-lg border border-gray-300">
              <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                청구설정
              </div>

              <div className="flex items-center justify-between gap-4 p-4">
                {/* 고객구분 */}
                <div className="no-print flex items-center gap-2">
                  <span className="mr-1 text-sm font-semibold text-gray-600">
                    고객
                  </span>

                  <button
                    type="button"
                    disabled={isPrinting}
                      onClick={() => setCustomerType("individual")}
                    className={`rounded-lg px-4 py-2 font-semibold ${
                      customerType === "individual"
                        ? "bg-blue-600 text-white"
                        : "border border-gray-300 bg-white"
                    }`}
                  >
                    개인고객
                  </button>

                  <button
                    type="button"
                    disabled={isPrinting}
                      onClick={() => setCustomerType("agency")}
                    className={`rounded-lg px-4 py-2 font-semibold ${
                      customerType === "agency"
                        ? "bg-blue-600 text-white"
                        : "border border-gray-300 bg-white"
                    }`}
                  >
                    여행사
                  </button>
                </div>
                {/* 청구구분 */}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="mr-1 text-sm font-semibold text-gray-600">
                      청구
                    </span>

                    <button
                      type="button"
                      disabled={isPrinting}
                      onClick={() => setInvoiceType("deposit")}
                      className={`rounded-lg px-4 py-2 font-semibold ${
                        invoiceType === "deposit"
                          ? "bg-blue-600 text-white"
                          : "border border-gray-300 bg-white"
                      }`}
                    >
                      계약금 청구
                    </button>

                    <button
                      type="button"
                      disabled={isPrinting}
                      onClick={() => setInvoiceType("balance")}
                      className={`rounded-lg px-4 py-2 font-semibold ${
                        invoiceType === "balance"
                          ? "bg-blue-600 text-white"
                          : "border border-gray-300 bg-white"
                      }`}
                    >
                      잔금 청구
                    </button>
                  </div>

                  <div className="mt-2 text-xs leading-5 text-gray-500">
                    ※ 기존 입금내역을 확인한 후 청구 구분을 선택해주세요.
                  </div>
                </div>
              </div>
            </div>

            <div className="invoice-box mt-3 rounded-lg border border-gray-300">
              <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                청구금액
              </div>

              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b">
                    <td className="w-40 bg-gray-50 px-4 py-2 font-semibold">
                      여행경비
                    </td>

                    <td className="px-4 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex flex-wrap items-center gap-2">
                          <span className="whitespace-nowrap">1인 금액</span>
                          <input
                            disabled={isPrinting}
                            aria-label="1인 금액"
                            inputMode="numeric"
                            value={unitPrice}
                            onChange={(event) => {
                              const price = formatMoney(event.target.value);
                              setUnitPrice(price);
                              setTotalPrice(price === "" ? "" : (parseMoney(price) * payingPeopleCount).toLocaleString());
                            }}
                            placeholder="직접 입력"
                            className="w-28 rounded-md border border-gray-300 px-2 py-2 text-right outline-none"
                          />
                          <span className="whitespace-nowrap">원 × {payingPeopleCount}명</span>
                        </label>
                        <div className="ml-auto flex items-center gap-2">
                          <input
                            disabled={isPrinting}
                            aria-label="여행경비"
                            value={totalPrice}
                            onChange={(event) =>
                              setTotalPrice(formatMoney(event.target.value))
                            }
                            className="w-56 rounded-md border border-gray-300 px-3 py-2 text-right outline-none"
                          />
                          <span className="font-medium">원</span>
                        </div>
                      </div>
                      <p className="no-print mt-1 text-xs text-gray-500">
                        1인 금액을 수정하면 청구 인원 기준으로 총액을 자동 계산합니다. 총액도 직접 수정할 수 있습니다.
                      </p>
                    </td>
                  </tr>

                  <tr className="no-print border-b bg-slate-50">
                    <td colSpan={2} className="px-4 py-3">
                      <fieldset disabled={isPrinting || invoiceLoading || !!historyError} className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button type="button" className="rounded-lg border border-blue-200 bg-white px-3 py-2 font-bold text-blue-700 hover:bg-blue-50"
                            onClick={() => {
                              const row: ExtraCharge = {
                                id: nextExtraId.current++, label: "", currency: "KRW", price: "",
                                rate: "", quantity: String(payingPeopleCount || 1), override: "",
                              };
                              setExtras(rows => [...rows, row]);
                            }}>
                            + 추가비용
                          </button>
                          <span className="text-xs text-slate-600">저장한 추가비용은 이 예약의 다음 청구에 그대로 불러옵니다. 취소한 항목은 삭제해 주세요.</span>
                          {extras.length > 0 && <span className="text-xs text-slate-600">달러는 환율 직접 입력 · 합계를 비우면 자동 계산</span>}
                        </div>
                        {extras.map((row, index) => {
                          const item = charges[index];
                          const usd = row.currency === "USD";
                          const field = "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-right text-sm text-slate-900";
                          return (
                            <div key={row.id} className="grid grid-cols-2 items-end gap-2 rounded-lg border bg-white p-2 text-xs text-slate-600 md:grid-cols-[minmax(0,1fr)_72px_94px_84px_60px_115px_42px]">
                              <label className="col-span-2 min-w-0 md:col-span-1">항목명
                                <input className={field.replace("text-right", "text-left")} aria-label={`항목명 ${index + 1}`} value={row.label} placeholder="예) 마사지 2회"
                                  onChange={e => updateExtra(row.id, { label: e.target.value })} />
                              </label>
                              <label className="min-w-0">통화
                                <select className={field} aria-label={`통화 ${index + 1}`} value={row.currency}
                                  onChange={e => updateExtra(row.id, { currency: e.target.value === "USD" ? "USD" : "KRW", price: "", rate: "" })}>
                                  <option value="KRW">원</option><option value="USD">달러</option>
                                </select>
                              </label>
                              <label className="min-w-0">단가 ({usd ? "$" : "원"})
                                <input className={field} aria-label={`단가 ${index + 1}`} inputMode="decimal" value={row.price}
                                  onChange={e => {
                                    const value = e.target.value.replaceAll(",", "");
                                    if ((usd ? /^\d*(?:\.\d{0,2})?$/ : /^\d*$/).test(value)) {
                                      updateExtra(row.id, { price: usd ? value : formatMoney(value) });
                                    }
                                  }} />
                              </label>
                              <label className="min-w-0">환율 (원)
                                <input className={field + " disabled:bg-gray-100"} aria-label={`환율 ${index + 1}`} inputMode="decimal" value={row.rate} disabled={!usd} placeholder={usd ? "직접 입력" : "—"}
                                  onChange={e => updateExtra(row.id, { rate: e.target.value.replaceAll(",", "") })} />
                              </label>
                              <label className="min-w-0">인원
                                <input className={field} aria-label={`인원 ${index + 1}`} inputMode="numeric" value={row.quantity}
                                  onChange={e => {
                                    if (/^\d*$/.test(e.target.value)) updateExtra(row.id, { quantity: e.target.value });
                                  }} />
                              </label>
                              <label className="min-w-0 font-bold text-blue-700">합계 (원){item.adjusted && " · 조정"}
                                <input className={field} aria-label={`합계 ${index + 1}`} inputMode="numeric" value={row.override || (item.automatic ? item.automatic.toLocaleString("ko-KR") : "")}
                                  onFocus={e => e.currentTarget.select()}
                                  onChange={e => {
                                    if (/^[\d,]*$/.test(e.target.value)) updateExtra(row.id, { override: formatMoney(e.target.value) });
                                  }} />
                              </label>
                              <button type="button" className="py-2 text-red-600" aria-label={`추가비용 ${index + 1} 삭제`}
                                onClick={() => setExtras(rows => rows.filter(r => r.id !== row.id))}>삭제</button>
                            </div>
                          );
                        })}
                      </fieldset>
                    </td>
                  </tr>
                  {charges.map((item, index) => (
                    <tr key={extras[index].id} className="invoice-extra-print border-b" style={{ display: "none" }}>
                      <td className="break-all px-4 py-1 font-semibold">{item.label}</td>
                      <td className="px-4 py-1"><div className="flex justify-between gap-2">
                        <span>{item.detail}</span><strong>{item.amount.toLocaleString()}원</strong>
                      </div></td>
                    </tr>
                  ))}
                  {charges.length > 0 && (
                    <tr className="border-b bg-blue-50 font-semibold">
                      <td className="px-4 py-2">여행경비 합계</td>
                      <td className="px-4 py-2 text-right">추가비용 {extraTotal.toLocaleString()}원 포함　{enteredTotalPrice.toLocaleString()}원</td>
                    </tr>
                  )}
                  <tr className="border-b border-gray-200 text-blue-800">
                    <td className="bg-gray-50 px-4 py-3 font-semibold">
                      이전 청구금액
                    </td>

                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-2">
                        <span className="w-56 px-3 py-2 text-right font-semibold">
                          {invoiceLoading
                            ? "불러오는 중..."
                            : `− ${previousInvoiceAmount.toLocaleString()}`}
                        </span>
                        <span className="font-medium">원</span>
                      </div>
                    </td>
                  </tr>

                  {customerType === "agency" && (
                    <tr className="border-b border-gray-200 text-blue-800">
                      <td className="bg-gray-50 px-4 py-3 font-semibold">
                        커미션
                      </td>

                      <td className="px-4 py-2">
                        <div className="flex items-center justify-end gap-2">
                          <div className="no-print flex w-56 items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-2 font-semibold focus-within:border-blue-600">
                            <span aria-hidden="true">−</span>
                            <input
                              disabled={isPrinting}
                              aria-label="커미션"
                              inputMode="numeric"
                              placeholder="0"
                              value={commission}
                              onChange={(event) => setCommission(formatMoney(event.target.value))}
                              className="min-w-0 flex-1 text-right outline-none"
                            />
                          </div>
                          <span className="invoice-deduction-print hidden px-3 font-semibold">
                            − {enteredCommission.toLocaleString()}
                          </span>
                          <span className="font-medium">원</span>
                        </div>
                      </td>
                    </tr>
                  )}
                  <tr className="border-b">
                    <td className="bg-gray-50 px-4 py-3 font-semibold">
                      이번 청구금액
                    </td>

                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-2">
                        {charges.length > 0 && <button type="button" className="no-print rounded-md border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700"
                          disabled={isPrinting || invoiceLoading || !!historyError || charges.some(item => !item.valid)}
                          onClick={() => setCurrentInvoiceAmount(remaining.toLocaleString("ko-KR"))}>잔액 전액 입력</button>}
                        <input
                          disabled={isPrinting}
                          aria-label="이번 청구금액"
                          value={currentInvoiceAmount}
                          onChange={(event) =>
                            setCurrentInvoiceAmount(
                              formatMoney(event.target.value),
                            )
                          }
                          className="w-56 rounded-md border border-gray-300 px-3 py-2 text-right outline-none"
                        />
                        <span className="font-medium">원</span>
                      </div>
                    </td>
                  </tr>
                  {balance > 0 && (
                    <tr className="text-gray-700">
                      <td className="bg-yellow-50 px-4 py-2 font-semibold">
                        추후 청구 잔액
                      </td>
                      <td className="px-4 py-2 text-right font-semibold">
                        {balance.toLocaleString()} 원
                      </td>
                    </tr>
                  )}

                  <tr className="border-t">
                    <td className="bg-red-50 px-4 py-4 text-lg font-bold">
                      입금하실 금액
                    </td>

                    <td className="px-4 py-4 text-right text-2xl font-bold text-red-600">
                      {amountToPay.toLocaleString()} 원
                    </td>
                  </tr>
                  <tr className="border-t">
                    <td className="bg-gray-50 px-4 py-2 font-semibold">
                      입금기한
                    </td>

                    <td className="px-4 py-2">
                      {isPrinting ? (
                        <div className="text-right">
                          {paymentDueDate
                            ? `${paymentDueDate}까지 입금 부탁드립니다.`
                            : ""}
                        </div>
                      ) : (
                        <div className="flex justify-end">
                          <input
                          disabled={isPrinting}
                            type="date"
                            value={paymentDueDate}
                            onChange={(event) =>
                              setPaymentDueDate(event.target.value)
                            }
                            className="rounded-md border border-gray-300 px-3 py-1 outline-none"
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                  <tr className="border-t">
                    <td className="bg-gray-50 px-4 py-2 font-semibold">
                      추가안내
                    </td>

                    <td className="px-4 py-2">
                      {isPrinting ? (
                        <div
                          className={`whitespace-pre-line text-right ${
                            invoiceNotice.split("\n").length >= 4
                              ? "text-xs leading-tight"
                              : "text-sm leading-tight"
                          }`}
                        >
                          {invoiceNotice || ""}
                        </div>
                      ) : (
                        <textarea
                          disabled={isPrinting}
                          value={invoiceNotice}
                          onChange={(event) => {
                            const value = event.target.value;
                            const lines = value.split("\n");

                            if (lines.length <= 3) {
                              setInvoiceNotice(value);
                            }
                          }}
                          placeholder="필요한 안내사항을 입력해주세요. (최대 3줄)"
                          rows={3}
                          className="w-full resize-none rounded-md border border-gray-300 px-3 py-1 outline-none"
                        />
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="invoice-box mt-4 rounded-lg border border-gray-300">
              <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                입금계좌
              </div>
              {!isPrinting && (
                <div className="border-b border-blue-100 bg-blue-50 px-4 py-2 text-xs text-blue-700">
                  ※ 예약 성격에 맞는 입금계좌를 선택해주세요.
                </div>
              )}
              <div className="space-y-4 p-4">
                {!isPrinting && (
                  <select
                          disabled={isPrinting}
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    className="w-56 rounded-md border border-gray-300 px-3 py-2"
                  >
                    {accounts.map((item) => (
                      <option key={item.number} value={item.label}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                )}

                <div className="invoice-account flex items-end justify-between rounded-lg bg-gray-50 p-4">
                  <div>
                    <div className="font-semibold">{selectedAccount.name}</div>

                    <div className="mt-2 text-2xl font-bold tracking-wider">
                      {selectedAccount.number}
                    </div>

                    <div className="mt-1 text-gray-600">
                      예금주 :{" "}
                      <span className="font-semibold">
                        {selectedAccount.owner}
                      </span>
                    </div>
                  </div>

                  <img
                    src="/images/invoice/BNIfooter.jpg"
                    alt="명판"
                    className="w-60"
                  />
                </div>
              </div>
            </div>

            <div className="print-page-break" />

            {/* 2페이지 - 예약확인서 */}
            <div className="invoice-page bg-white p-6">
              <img
                src="/images/invoice/BNIheader.jpg"
                alt="Header"
                className="mb-6 w-full"
              />

              <div className="mx-auto mb-8 w-fit bg-gray-200 px-10 py-2">
                <h2 className="text-4xl font-light tracking-[0.4em]">
                  예 약 확 인 서
                </h2>
              </div>

              {/* 예약 기본정보 */}
              <div className="mb-6 rounded-lg border border-gray-300">
                <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                  예약정보
                </div>

                <div className="grid grid-cols-[120px_1fr] gap-y-3 p-4 text-sm">
                  <div className="font-semibold text-gray-600">예약자</div>
                  <div>
                    {reservation.name}
                    {peopleCount > 1 ? ` 외 ${peopleCount - 1}명` : ""}
                  </div>

                  <div className="font-semibold text-gray-600">상품</div>
                  <div>{productName}</div>

                  <div className="font-semibold text-gray-600">출발일</div>
                  <div>{reservation.departure_date}</div>

                  <div className="font-semibold text-gray-600">총 인원</div>
                  <div>{peopleCount}명{guideCount > 0 ? ` (청구 ${payingPeopleCount}명 · 인솔자 FREE ${guideCount}명)` : ""}</div>
                </div>
              </div>

              {/* 예약자 명단 */}
              <div className="rounded-lg border border-gray-300">
                <div className="border-b bg-gray-50 px-4 py-2 font-bold">
                  예약자 명단
                </div>

                <table className="w-full table-fixed text-center text-sm">
                  <thead>
                    <tr className="border-b bg-gray-100">
                      <th className="w-[6%] px-2 py-3">No.</th>
                      <th className="w-[14%] px-2 py-3">한글명</th>
                      <th className="w-[20%] px-2 py-3">영문명</th>
                      <th className="w-[9%] px-2 py-3">성별</th>
                      <th className="w-[15%] px-2 py-3">생년월일</th>
                      <th className="w-[18%] px-2 py-3">여권번호</th>
                      <th className="w-[18%] px-2 py-3">여권만료일</th>
                    </tr>
                  </thead>

                  <tbody>
                    {reservation.people?.map((person, index) => (
                      <tr key={person.id} className="border-b last:border-b-0">
                        <td className="px-2 py-3">{index + 1}</td>

                        <td className="px-2 py-3 font-medium">
                          {person.name || "-"}
                        </td>

                        <td className="px-2 py-3">
                          {person.passport_name || "-"}
                        </td>

                        <td className="px-2 py-3">
                          {person.passport_sex || "-"}
                        </td>

                        <td className="px-2 py-3">
                          {person.passport_birth || "-"}
                        </td>

                        <td className="px-2 py-3">
                          {person.passport_number || "-"}
                        </td>

                        <td className="px-2 py-3">
                          {person.passport_expiry || "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-8 text-center text-sm text-gray-500">
                상기 내용으로 예약이 확인되었습니다.
              </div>
            </div>

            {/* 3페이지로 이동 */}
            <div className="print-page-break" />

            <div className="invoice-page bg-white p-6">
              <CancellationSection />
            </div>
          </div>
        </div>

        {savedDocument && (
          <div className="shrink-0 border-t bg-blue-50 px-4 py-3 text-center text-sm">
            <p>방금 저장한 청구서 · {invoiceLabel(savedDocument.invoiceType)} {savedDocument.current.toLocaleString()}원</p>
            <p className="mb-2 text-xs text-gray-600">다른 형식으로 다시 받아도 청구이력은 추가되지 않습니다. 이 창을 닫기 전까지 사용할 수 있습니다.</p>
            <button type="button" onClick={() => void repeatOutput("hwpx")} disabled={isPrinting || invoiceLoading || !!historyError || editingHistory} className="mx-1 rounded border bg-white px-3 py-1">HWPX 다시 받기</button>
            <button type="button" onClick={() => void repeatOutput("print")} disabled={isPrinting || invoiceLoading || !!historyError || editingHistory} className="mx-1 rounded border bg-white px-3 py-1">다시 인쇄</button>
          </div>
        )}
        <div className="flex shrink-0 flex-wrap justify-center gap-3 border-t bg-gray-50 p-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isPrinting || editingHistory}
            className="rounded-lg border bg-white px-5 py-2"
          >
            닫기
          </button>

          <button
            type="button"
            onClick={() => void outputInvoice("hwpx")}
            disabled={isPrinting || invoiceLoading || !!historyError || editingHistory}
            className="rounded-lg bg-emerald-600 px-5 py-2 text-white"
          >
            HWPX 다운로드&저장
          </button>
          <button
            type="button"
            onClick={() => void outputInvoice("print")}
            disabled={isPrinting || invoiceLoading || !!historyError || editingHistory}
            className="rounded-lg bg-blue-600 px-5 py-2 text-white"
          >
            {isPrinting ? "처리 중…" : "인쇄&저장"}
          </button>
        </div>
      </div>
    </div>
  );
}
