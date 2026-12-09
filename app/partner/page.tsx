import Header from "@/components/layout/Header";
import Image from "next/image";
import Link from "next/link";
import { partnerProducts } from "@/data/partner-products";

export default function PartnerPage() {
  return (
    <>
      <Header />

      <main className="min-h-screen bg-slate-50">
        <section className="bg-slate-900 px-6 pb-16 pt-32 text-center text-white">
          <p className="mb-4 text-sm tracking-[0.3em] text-sky-300">
            BNI AIR TRAVEL
          </p>

          <h1 className="text-3xl font-bold md:text-5xl">
            BNI PARTNER CENTER
          </h1>

          <p className="mt-4 text-lg text-slate-300">
            여행사 파트너 전용 영업지원센터
          </p>

          <p className="mt-3 text-sm text-slate-400">
            파트너의 성공을 함께 만들어갑니다.
          </p>
        </section>

                {/* 판매상품 목록 */}
        <section
  id="partner-products"
  className="mx-auto max-w-6xl scroll-mt-28 px-6 py-12"
>
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-slate-900">
              판매상품 선택
            </h2>

            <p className="mt-2 text-slate-500">
              영업자료가 필요한 여행상품을 선택해 주세요.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {partnerProducts.map((product) => (
              <article
                key={product.slug}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-lg"
              >
                <div className="relative h-64 overflow-hidden">
                  <Image
                    src={product.image}
                    alt={product.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover transition duration-500 hover:scale-105"
                  />
                </div>

                <div className="p-6">
                  <p className="text-sm font-medium text-sky-700">
                    {product.subtitle}
                  </p>

                  <h3 className="mt-2 text-2xl font-bold text-slate-900">
                    {product.title}
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    {product.period}
                  </p>

                  <div className="mt-6 grid grid-cols-2 gap-3">
                    {["zhangjiajie-2027", "xiamen", "baekdu-2027"].includes(product.slug)? (
  <Link
    href={`/partner/${product.slug}`}
    className="rounded-xl bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-slate-700"
  >
    📂 판매자료 보기
  </Link>
) : (
  <button
    disabled
    className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-500"
  >
    📂 준비 중
  </button>
)}
                    {["zhangjiajie-2027", "xiamen", "baekdu-2027"].includes(product.slug) ? (
  <Link
    href={`/partner/${product.slug}/poster`}
    className="rounded-xl bg-sky-600 px-4 py-3 text-center text-sm font-semibold text-white transition hover:bg-sky-700"
  >
    🎨 맞춤 포스터 제작
  </Link>
) : (
  <button
    disabled
    className="cursor-not-allowed rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-500"
  >
    🎨 준비 중
  </button>
)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

      </main>
    </>
  );
}
