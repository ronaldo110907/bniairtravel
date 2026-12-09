import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/layout/Header";
import BaekduSeasonLinks from "@/components/BaekduSeasonLinks";
import Baekdu2027Departures from "@/components/Baekdu2027Departures";
import Timeline from "@/components/Timeline";
import IncludedCard from "@/components/IncludedCard";
import { baekdu2027Courses, baekdu2027Document, baekdu2027Notice, flightInfo, mealBaseUrl, mealImages, includes, excludes } from "@/data/baekdu-2027";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "2027 백두산 | BNI AIR TRAVEL", description: "청주 출발 이스타항공 · 백두산 3박4일, 4박5일 서파·북파 / 남파·서파·북파. 2027년 6~10월 출발 예정, 상품가 미정." };

export default function Baekdu2027Page() {
  return <>
    <Header solid />
    <main className="bg-[#f7f3ec] text-slate-900">
      <section className="relative isolate overflow-hidden bg-slate-900 px-6 pb-20 pt-40 text-center text-white">
        <img src="/images/baekdu/cover.jpg" alt="백두산 천지" className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-slate-950/65" />
        <p className="tracking-[0.2em] text-amber-200">청주공항 출발 · 이스타항공</p>
        <h1 className="mt-5 text-4xl font-bold sm:text-6xl">2027 백두산</h1>
        <p className="mt-5 text-lg">민족의 영산, 천지를 만나는 세 가지 여행</p>
        <p className="mt-4">2027년 6~10월 · 화요일 4박5일 / 토요일 3박4일</p>
        <p className="mt-6 text-2xl font-bold text-amber-200">상품가 미정 · 출발 예정</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <a href="#departures" className="rounded-xl bg-white px-5 py-3 font-bold text-slate-900">출발일·좌석 보기</a>
          <a href={baekdu2027Document} download className="rounded-xl border border-white/60 px-5 py-3 font-bold">한글 일정표 다운로드</a>
        </div>
      </section>
      <BaekduSeasonLinks year={2027} />
      <Baekdu2027Departures />
      <div className="mx-auto max-w-6xl px-4">
        <p className="rounded-xl bg-white p-5 text-sm leading-7">청주공항 미팅 08:50 · ZE831 청주 11:20 → 연길 12:45<br />ZE832 연길 13:45 → 청주 18:05 (현지시간 기준)</p>
        <Timeline customTabs={baekdu2027Courses} description="3박4일과 두 가지 4박5일 코스를 선택해 상세 일정을 확인하세요." mealBaseUrl={mealBaseUrl} mealImages={mealImages} flightInfo={flightInfo} />
      </div>
      <IncludedCard includes={includes} excludes={excludes} />
      <section className="mx-auto max-w-6xl px-6 pb-14 text-sm leading-8">
        <h2 className="mb-4 text-2xl font-bold">예약 전 확인사항</h2>
        <p>최소 출발 8명 · 연합 패키지 기준 · 단독행사 및 노쇼핑은 별도 문의</p>
        <p>쇼핑: 3박4일 2곳+농산물 / 4박5일 3곳+농산물 (라텍스·콜라겐·침향·차·한약·동충하초 중)</p>
        <p>위탁수하물 15kg 1개 · 출발일 기준 여권 유효기간 6개월 이상</p>
        <p>호텔은 일정별 명시 호텔 또는 동급이며, 현지 사정으로 변경될 수 있습니다.</p>
        <p>{baekdu2027Notice}</p>
        <Link href="/partner/baekdu-2027" className="mt-6 inline-block rounded-xl bg-slate-900 px-6 py-3 font-bold text-white">여행사 파트너 판매자료 보기 →</Link>
      </section>
    </main>
  </>;
}
