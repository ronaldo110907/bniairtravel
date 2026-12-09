"use client";

import Link from "next/link";
import { useState } from "react";
import type { summarizeBaekdu2027Seats } from "@/lib/baekdu-2027-seats";
import { baekdu2027Notice } from "@/data/baekdu-2027";

export default function Baekdu2027DepartureTable({ departures }: { departures: ReturnType<typeof summarizeBaekdu2027Seats> }) {
  const months = [...new Set(departures.map(d => d.departure_date.slice(0, 7)))];
  const [month, setMonth] = useState(months[0] ?? "전체");
  const visible = departures.filter(d => month === "전체" || d.departure_date.startsWith(month));
  return (
    <section id="departures" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-12">
      <h2 className="text-3xl font-bold">2027 출발일 · 상품가 · 좌석</h2>
      <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">{baekdu2027Notice}<br />화요일 4박5일 두 코스는 좌석을 공유합니다. 같은 날짜의 배정·모객·잔여석은 두 코스를 합산한 수치입니다.</p>
      <label className="mt-6 flex items-center gap-3 font-semibold">출발월
        <select aria-label="출발월" className="rounded-lg border bg-white px-4 py-3" value={month} onChange={event => setMonth(event.target.value)}>
          <option value="전체">전체 출발일</option>
          {months.map(value => <option key={value} value={value}>{value.replace("-", "년 ")}월</option>)}
        </select>
      </label>
      {!departures.length ? <p className="py-8">출발일 정보를 준비 중입니다. 자세한 일정은 문의해 주세요.</p> : (
        <div className="mt-6 overflow-x-auto rounded-2xl border bg-white">
          <table className="w-full min-w-[680px] text-center text-sm">
            <thead className="bg-slate-800 text-white"><tr>{["출발일", "일정 / 코스", "1인 상품가", "배정(예정)", "모객", "잔여석", "문의"].map(label => <th key={label} className="px-3 py-4">{label}</th>)}</tr></thead>
            <tbody>{visible.map(d => <tr key={d.id} className="border-t odd:bg-slate-50">
              <td className="whitespace-nowrap px-3 py-4">{d.departure_date}<br /><span className="text-slate-500">{new Intl.DateTimeFormat("ko-KR", {weekday:"long", timeZone:"UTC"}).format(new Date(`${d.departure_date}T00:00:00Z`))}</span></td>
              <td className="px-3 py-4">{d.course}<br />{d.variant}{d.shared && <span className="mt-1 block text-xs text-blue-600">두 코스 공유</span>}</td>
              <td className="px-3 py-4">{d.price_note || (d.price && d.price > 0 ? `${d.price.toLocaleString("ko-KR")}원` : "미정")}</td>
              <td className="px-3 py-4">{d.seat}석</td><td className="px-3 py-4">{d.booked}명</td>
              <td className={`px-3 py-4 font-bold ${d.remaining !== null && d.remaining <= 0 ? "text-red-600" : "text-blue-700"}`}>{d.remaining === null ? "확인 중" : `${d.remaining}석`}</td>
              <td className="px-3 py-4">{["마감", "예약마감"].includes(d.status) ? "마감" : <Link className="whitespace-nowrap font-semibold text-blue-700 underline" href={`/reservation?product=${encodeURIComponent("백두산 2027")}&departure=${d.departure_date}&departure_id=${d.id}`}>문의하기</Link>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
