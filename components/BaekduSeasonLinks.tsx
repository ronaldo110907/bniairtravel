import Link from "next/link";
export default function BaekduSeasonLinks({ year }: { year: 2026 | 2027 }) {
  return <nav aria-label="백두산 시즌 선택" className="flex flex-wrap justify-center gap-3 bg-slate-800 px-4 py-4 text-sm text-white">
    <Link href="/">홈</Link>
    <Link href="/baekdu-2027" aria-current={year === 2027 ? "page" : undefined} className={year === 2027 ? "font-bold text-amber-300" : ""}>2027 백두산</Link>
    <Link href="/baekdu" aria-current={year === 2026 ? "page" : undefined}>기존 백두산 상품</Link>
    <Link href="/partner/baekdu-2027">파트너 판매자료</Link>
  </nav>;
}
