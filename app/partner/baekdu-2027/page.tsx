import Link from "next/link";
import Header from "@/components/layout/Header";
import Baekdu2027Departures from "@/components/Baekdu2027Departures";
import { baekdu2027Courses, baekdu2027Document, baekdu2027Notice } from "@/data/baekdu-2027";

export const dynamic = "force-dynamic";
export default function Baekdu2027PartnerPage() {
  return <>
    <Header solid />
    <main className="min-h-screen bg-slate-50 pb-20">
      <section className="bg-slate-900 px-6 pb-12 pt-32 text-center text-white">
        <p className="text-sm tracking-[0.3em] text-sky-300">BNI PARTNER CENTER</p>
        <h1 className="mt-4 text-3xl font-bold md:text-5xl">백두산 2027 판매자료실</h1>
        <p className="mt-5 text-slate-300">청주 출발 · 이스타항공 · 2027년 6~10월</p>
      </section>
      <div className="mx-auto max-w-6xl space-y-8 px-6 py-10">
        <Link href="/partner" className="font-semibold text-slate-600">← 판매상품 목록</Link>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-5 leading-7">{baekdu2027Notice}<br />홍보 포스터와 맞춤 포스터 제작은 자료 준비 후 제공됩니다.</p>
        <section className="rounded-2xl border bg-white p-6">
          <h2 className="text-2xl font-bold">한글 일정표</h2>
          <p className="mt-3 leading-7 text-slate-600">3박4일, 4박5일 기본, 4박5일 남파 포함 — 세 코스의 상세 일정·식사·호텔·포함 및 불포함사항이 들어 있습니다.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href={baekdu2027Document} download className="rounded-xl bg-slate-900 px-5 py-3 font-bold text-white">한글(HWPX) 다운로드</a>
            <Link href="/baekdu-2027" className="rounded-xl border px-5 py-3 font-bold">상품 상세페이지 보기</Link>
          </div>
        </section>
        <div className="grid gap-4 md:grid-cols-3">{baekdu2027Courses.map(course => <article key={course.key} className="rounded-2xl border bg-white p-6">
          <h2 className="text-lg font-bold">{course.label}</h2>
          <p className="mt-3 text-slate-600">{course.weekday === 6 ? "토요일 출발" : "화요일 출발 · 두 코스 좌석 공유"}</p>
          <p className="mt-2 font-semibold text-amber-700">상품가 미정</p>
          <p className="mt-3 text-sm leading-7 text-slate-600">{course.itinerary.map(day => day.title).join(" → ")}</p>
        </article>)}</div>
      </div>
      <Baekdu2027Departures />
    </main>
  </>;
}
