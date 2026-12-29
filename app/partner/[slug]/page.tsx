import Header from "@/components/layout/Header";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  zhangjiajie2027Assets,
  xiamenAssets,
  baekdu2027Assets,
  type PartnerAsset,
} from "@/data/partner-assets";
import PartnerZipDownload from "@/components/PartnerZipDownload";

export const dynamic = "force-dynamic";

export default async function PartnerProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  if (!["zhangjiajie-2027", "xiamen", "baekdu-2027"].includes(slug)) {
  notFound();
}

const isXiamen = slug === "xiamen";
const isBaekdu = slug === "baekdu-2027";

  const { data: product } = await supabase
    .from("products")
    .select("id, title")
    .eq("slug", slug)
    .eq("is_visible", true)
    .single();

  if (!product) notFound();

  const galleryPath = isXiamen
  ? "gallery/destinations/xiamen"
  : isBaekdu ? "gallery/destinations/baekdu" : "gallery/destinations/zhangjiajie";

const { data: galleryFiles, error: galleryError } =
  await supabase.storage
    .from("gallery")
    .list(galleryPath, {
      limit: 1000,
      sortBy: {
        column: "name",
        order: "asc",
      },
    });

const galleryImages = (galleryFiles ?? [])
  .filter(
    (file) =>
      /\.(jpg|jpeg|png|webp)$/i.test(file.name) &&
      !/^(cover|hero|zhangjiajiemap|baekdumap)\./i.test(file.name)
  )
  .map((file) => ({
    id: file.name,
    title: file.name.replace(/\.[^.]+$/, ""),
    desc: "",
    src: supabase.storage
      .from("gallery")
      .getPublicUrl(`${galleryPath}/${file.name}`).data.publicUrl,
  }));

  if (galleryError) {
  console.log(
    "판매자료실 관광지 조회 오류:",
    JSON.stringify(galleryError)
  );
}

  const assets = isXiamen
  ? xiamenAssets
  : isBaekdu ? baekdu2027Assets : zhangjiajie2027Assets;
  const documents: PartnerAsset[] = assets.documents;
  const extraCategories = isXiamen ? [
    { title: "🛏️ 호텔 객실 사진", filename: "호텔객실사진", files: xiamenAssets.hotelRooms },
    { title: "⛳ 골프장 자료", filename: "골프장자료", files: xiamenAssets.golfCourses },
  ] : isBaekdu ? [
    { title: "🛏️ 호텔 객실 사진", filename: "호텔객실사진", files: baekdu2027Assets.hotelRooms },
  ] : [];

  return (
    <>
      <Header />

      <main className="min-h-screen bg-slate-50 pb-20">
        <section className="bg-slate-900 px-6 pb-12 pt-32 text-center text-white">
          <p className="mb-3 text-sm tracking-[0.3em] text-sky-300">
            BNI PARTNER CENTER
          </p>

          <h1 className="text-3xl font-bold md:text-5xl">
            {product.title} 판매자료실
          </h1>

          <p className="mt-4 text-slate-300">
            영업에 필요한 상품 자료를 한곳에서 확인하세요.
          </p>
        </section>

        <div className="mx-auto max-w-6xl space-y-12 px-6 py-10">
          <Link
            href="/partner"
            className="inline-block text-sm font-semibold text-slate-600 hover:text-sky-600"
          >
            ← 판매상품 목록으로 돌아가기
          </Link>

          {/* 기본 판매자료 */}
          {isBaekdu && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-900">
              3박4일은 토요일, 4박5일은 화요일 출발하며 7~8월에는 목요일과 일요일도 운항합니다. 남파 포함 코스는 9월까지 운영합니다.
              <br />예정 호텔은 이도백하 파라다이스호텔(준5성), 연길 국제호텔(5성), 남파 코스의 송강하 란호텔(준5성) 또는 동급입니다.
              {" "}<Link href="/baekdu-2027" className="font-semibold underline">세 가지 일정 및 출발일 보기 →</Link>
            </p>
          )}
          {assets.documents.length > 0 && (
          <section>
            <h2 className="mb-5 text-2xl font-bold text-slate-900">
              📂 기본 판매자료
            </h2>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {documents.map((item) => (
                <div
                  key={item.src}
                  className="rounded-2xl border bg-white p-5 shadow-sm"
                >
                  <h3 className="font-bold text-slate-900">
                    {item.title}
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    {item.description}
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-2">
  <a
    href={item.previewHref ?? item.src}
    target="_blank"
    rel="noopener noreferrer"
    className="rounded-xl border border-slate-200 py-3 text-center text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
  >
    미리보기
  </a>

  <a
    href={
      item.src.startsWith("https://")
        ? `${item.src}?download`
        : item.src
    }
    download
    className="rounded-xl bg-slate-900 py-3 text-center text-sm font-semibold text-white transition hover:bg-sky-700"
  >
    다운로드
  </a>
</div>
                </div>
              ))}
            </div>
          </section>
          )}

          {/* 호텔 사진 */}
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-2xl font-bold text-slate-900">
    🏨 호텔 사진
  </h2>

  <PartnerZipDownload
    files={assets.hotels}
    filename={`${product.title}_호텔사진`}
    label="호텔 사진 전체 다운로드"
  />
</div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {assets.hotels.map((hotel) => (
                <article
                  key={hotel.src}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  <img
                    src={hotel.src}
                    alt={hotel.title}
                    className="h-52 w-full object-cover"
                  />

                  <div className="p-5">
                    <h3 className="font-bold">{hotel.title}</h3>

                    <p className="mt-1 text-sm text-amber-500">
                      {hotel.grade}
                    </p>

                    <p className="mt-2 text-sm text-slate-500">
                      {hotel.description}
                    </p>
                    <a
  href={`${hotel.src}?download`}
  download
  className="mt-4 block rounded-xl bg-slate-900 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-sky-700"
>
  ↓ 사진 다운로드
</a>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 관광지 사진 */}
          {/* 상품별 객실 및 골프장 자료 */}
          {extraCategories.map((category) => (
              <section key={category.filename}>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-2xl font-bold text-slate-900">
                    {category.title}
                  </h2>

                  <PartnerZipDownload
                    files={category.files}
                    filename={`${product.title}_${category.filename}`}
                    label="전체 다운로드"
                  />
                </div>

                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {category.files.map((item) => (
                    <article
                      key={item.src}
                      className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                    >
                      <img
                        src={item.src}
                        alt={item.title}
                        loading="lazy"
                        className="h-52 w-full bg-slate-100 object-contain"
                      />

                      <div className="p-5">
                        <h3 className="font-bold">
                          {item.title}
                        </h3>

                        <a
                          href={`${item.src}?download`}
                          download
                          className="mt-4 block rounded-xl bg-slate-900 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-sky-700"
                        >
                          ↓ 사진 다운로드
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ))}

          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-2xl font-bold text-slate-900">
    🏔️ 관광지 사진
  </h2>

  <PartnerZipDownload
    files={galleryImages ?? []}
    filename={`${product.title}_관광지사진`}
    label="관광지 사진 전체 다운로드"
  />
</div>

            {galleryError && (
              <p className="text-sm text-red-600">
                관광지 사진을 불러오지 못했습니다.
              </p>
            )}

            {!galleryError && !galleryImages?.length && (
              <p className="text-sm text-slate-500">
                등록된 관광지 사진이 없습니다.
              </p>
            )}

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {(galleryImages ?? []).map((item) => (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  <img
                    src={item.src}
                    alt={item.title}
                    loading="lazy"
                    className="h-52 w-full object-cover"
                  />

                  <div className="p-5">
                    <h3 className="font-bold">{item.title}</h3>

                    <p className="mt-2 text-sm text-slate-500">
                      {item.desc}
                    </p>
                    <a
  href={
    item.src.includes("/storage/v1/object/public/")
      ? `${item.src}${item.src.includes("?") ? "&" : "?"}download`
      : item.src
  }
  download
  className="mt-4 block rounded-xl bg-slate-900 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-sky-700"
>
  ↓ 사진 다운로드
</a>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* 식사 사진 */}
          {assets.meals.length > 0 && (
          <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-2xl font-bold text-slate-900">
    🍽️ 식사 사진
  </h2>

  <PartnerZipDownload
    files={assets.meals}
    filename={`${product.title}_식사사진`}
    label="식사 사진 전체 다운로드"
  />
</div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {assets.meals.map((meal) => (
                <article
                  key={meal.title}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  <img
                    src={meal.src}
                    alt={meal.title}
                    loading="lazy"
                    className="h-40 w-full object-cover"
                  />

                  <div className="p-4 text-center">
                    <h3 className="text-sm font-bold">
                      {meal.title}
                    </h3>
                    <a
  href={`${meal.src}?download`}
  download
  className="mt-3 block rounded-lg bg-slate-900 py-2 text-center text-xs font-semibold text-white transition hover:bg-sky-700"
>
  ↓ 사진 다운로드
</a>
                  </div>
                </article>
              ))}
            </div>
          </section>
          )}
        </div>
      </main>
    </>
  );
}
