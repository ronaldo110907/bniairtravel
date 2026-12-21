"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Transaction = {
  id: number;
  date: string;
  category: string | null;
  amount: number | string | null;
  memo: string | null;
};

type Kind = "입금" | "출금";

function useTransactions(reservationId: string, kind: Kind, enabled = true) {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const current = ++request.current;
    setLoading(true);
    setError(false);
    try {
      const result: Transaction[] = [];
      for (let offset = 0; ; offset += 500) {
        const query = kind === "입금"
          ? supabase.from("reservation_payments").select("id,date:payment_date,category:payment_type,amount,memo")
          : supabase.from("reservation_withdrawals").select("id,date:withdrawal_date,category:withdrawal_type,amount,memo");
        const { data, error: queryError } = await query
          .eq("reservation_id", reservationId)
          .order(kind === "입금" ? "payment_date" : "withdrawal_date", { ascending: true })
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(offset, offset + 499);
        if (current !== request.current) return;
        if (queryError) throw queryError;
        result.push(...(data || []));
        if ((data?.length || 0) < 500) break;
      }
      setRows(result);
    } catch {
      if (current === request.current) setError(true);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }, [reservationId, kind]);

  useEffect(() => {
    if (!enabled) {
      setLoading(true);
      return;
    }
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => {
      ++request.current;
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, enabled]);

  const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  return { kind, rows, total, loading, error, refresh };
}

function TransactionSection({ history }: { history: ReturnType<typeof useTransactions> }) {
  const { kind, rows, total, loading, error, refresh } = history;
  const color = kind === "입금" ? "text-blue-800" : "text-red-700";
  return (
    <section className="mt-4 rounded-lg border border-gray-200" aria-live="polite">
      <h4 className={`flex flex-wrap justify-between gap-2 rounded-t-lg px-3 py-2 font-bold ${color} ${kind === "입금" ? "bg-blue-50" : "bg-red-50"}`}>
        <span>{kind} 내역</span>
        {!loading && !error && <span>합계 {total.toLocaleString()}원</span>}
      </h4>
      {loading ? <p className="py-4 text-center">{kind} 내역 확인 중…</p> : error ? (
        <div className="py-4 text-center">
          <p className="text-red-600">{kind} 내역을 불러오지 못했습니다.</p>
          <button type="button" onClick={() => void refresh()} className="mt-3 rounded-lg border px-3 py-2">다시 시도</button>
        </div>
      ) : rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-gray-500">등록된 {kind} 내역이 없습니다.</p>
      ) : (
        <ul className="divide-y divide-gray-200 px-3">
          {rows.map(row => (
            <li key={row.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">{row.date} <span className="ml-2 text-gray-600">{row.category || "-"}</span></div>
                <strong className={color}>{Number(row.amount || 0).toLocaleString()}원</strong>
              </div>
              {row.memo && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-500">{row.memo}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ReservationPayments({ reservationId }: { reservationId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const payments = useTransactions(reservationId, "입금");
  const withdrawals = useTransactions(reservationId, "출금", open);
  const { total, loading, error, refresh } = payments;
  const status = loading ? "입금내역 확인 중…" : error ? "입금내역을 불러오지 못했습니다." : `${total.toLocaleString()}원`;

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <div aria-live="polite">
          <p className="text-sm text-gray-600">현재 입금 합계</p>
          <p className={`mt-1 font-bold ${error ? "text-red-600" : "text-blue-800"}`}>{status}</p>
        </div>
        <button type="button" className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-blue-700"
          onClick={() => { dialog.current?.showModal(); setOpen(true); void refresh(); }}>
          입출금 내역 보기
        </button>
      </div>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby="reservation-payments-title"
        className="fixed inset-0 m-auto max-h-[80dvh] w-[calc(100%_-_2rem)] max-w-xl overflow-y-auto rounded-xl border border-gray-200 bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/40">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 id="reservation-payments-title" className="text-lg font-bold">입출금 내역</h3>
          <button type="button" autoFocus onClick={() => dialog.current?.close()} className="rounded-lg border px-3 py-2 text-sm">닫기</button>
        </div>
        <p className="text-sm text-gray-500">입출금 등록과 수정은 정산 화면에서 해주세요.</p>
        <TransactionSection history={payments} />
        <TransactionSection history={withdrawals} />
      </dialog>
    </>
  );
}
