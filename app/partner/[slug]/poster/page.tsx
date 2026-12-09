"use client";

import { useEffect, useState } from "react";
import Header from "@/components/layout/Header";
import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import {
  zhangjiajie2027Assets,
  xiamenAssets,
  baekdu2027Assets,
} from "@/data/partner-assets";
import html2canvas from "html2canvas";

export default function PartnerPosterPage() {
  const params = useParams<{ slug: string }>();
  const isXiamen = params.slug === "xiamen";
const isBaekdu = params.slug === "baekdu-2027";

const productTitle = isXiamen
  ? "하문"
  : isBaekdu
    ? "백두산 2027"
    : "장가계 2027";

const assets = isXiamen
  ? xiamenAssets
  : isBaekdu
    ? baekdu2027Assets
    : zhangjiajie2027Assets;

  const [agency, setAgency] = useState("");
  const [phone, setPhone] = useState("");
  const [departureDate, setDepartureDate] = useState("");
const [regularPrice, setRegularPrice] = useState("");
const [isPriceEdited, setIsPriceEdited] = useState(false);
const [editedPrice, setEditedPrice] = useState("");
const [isSaving, setIsSaving] = useState(false);
const [departures, setDepartures] = useState<
  {
    id: string;
    departure_date: string;
    course: string;
    variant: string | null;
    price: number;
    status: string;
  }[]
>([]);

const [selectedDepartureId, setSelectedDepartureId] = useState("");
const [departureLoading, setDepartureLoading] = useState(true);
const [departureError, setDepartureError] = useState("");

    const [specialPosters, setSpecialPosters] = useState<
    {
      id: string;
      title: string;
      image_url: string;
    }[]
  >([]);

  const [selectedPoster, setSelectedPoster] = useState("main");
  const [posterError, setPosterError] = useState("");
  const [posterLoading, setPosterLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadPosters() {
      try {
        const response = await fetch(
          `/api/partner/posters?slug=${encodeURIComponent(params.slug)}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error("포스터 조회 실패");
        }

        if (!active) return;

        setSpecialPosters(result.posters ?? []);

        setSelectedPoster((current) =>
          current === "main" ||
          result.posters?.some(
            (poster: { id: string }) => poster.id === current
          )
            ? current
            : "main"
        );

        setPosterError("");
      } catch {
        if (!active) return;

        setSpecialPosters([]);
        setSelectedPoster("main");
        setPosterError("특가 포스터를 불러오지 못했습니다.");
      } finally {
        if (active) setPosterLoading(false);
      }
    }

    if (!["zhangjiajie-2027", "xiamen", "baekdu-2027"].includes(params.slug)) return;

    loadPosters();

    const timer = window.setInterval(loadPosters, 60000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [params.slug]);
  
    useEffect(() => {
    let active = true;

    async function loadDepartures() {
      setDepartureLoading(true);
      setDepartureError("");

      try {
        const response = await fetch(
          `/api/partner/departures?slug=${encodeURIComponent(params.slug)}`,
          { cache: "no-store" }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error("출발일 조회 실패");
        }

        if (!active) return;

        setDepartures(result.departures ?? []);
      } catch {
        if (!active) return;

        setDepartures([]);
        setDepartureError("출발일 정보를 불러오지 못했습니다.");
      } finally {
        if (active) setDepartureLoading(false);
      }
    }

    loadDepartures();

    return () => {
      active = false;
    };
  }, [params.slug]);

  function selectDeparture(id: string) {
    setSelectedDepartureId(id);
    setEditedPrice("");
    setIsPriceEdited(false);

    const departure = departures.find(
      (item) => item.id === id
    );

    setDepartureDate(departure?.departure_date ?? "");
    setRegularPrice(
      departure ? String(departure.price) : ""
    );
  }

  if (!["zhangjiajie-2027", "xiamen", "baekdu-2027"].includes(params.slug)) {
    notFound();
  }

  const posterOptions = [
  {
    id: "main",
    title: `${productTitle} 정규상품 메인 포스터`,
    image_url: assets.documents[0].src,
  },
  ...specialPosters,
];

  const currentPoster =
    posterOptions.find(
      (poster) => poster.id === selectedPoster
    ) ?? posterOptions[0];

  const posterUrl = currentPoster.image_url;
  
    async function downloadPoster() {
    if (isSaving) return;

    if (!agency.trim() || !phone.trim()) {
      alert("여행사 상호와 예약 문의 전화번호를 입력해 주세요.");
      return;
    }

    if (
      isPriceEdited &&
      (
        !regularPrice ||
        !editedPrice ||
        Number(editedPrice) <= 0 ||
        Number(editedPrice) >= Number(regularPrice)
      )
    ) {
      alert("변경 판매가격을 확인해 주세요.");
      return;
    }

    const element = document.getElementById(
      "partner-poster-preview"
    );

    if (!element) return;

    setIsSaving(true);

    try {
      await document.fonts.ready;

      const images = Array.from(
        element.querySelectorAll("img")
      );

      await Promise.all(
        images.map((image) => image.decode())
      );

            const canvas = await html2canvas(element, {
        scale: Math.max(3, 2400 / element.offsetWidth),
        useCORS: true,
        allowTaint: false,
        backgroundColor: "#ffffff",
        logging: false,

        onclone: (clonedDoc) => {
          const colorCanvas = clonedDoc.createElement("canvas");

          colorCanvas.width = 1;
          colorCanvas.height = 1;

          const ctx = colorCanvas.getContext("2d");

          if (!ctx) {
            throw new Error("색상 변환 초기화 실패");
          }

          const colorProperties = [
            "color",
            "background-color",
            "border-top-color",
            "border-right-color",
            "border-bottom-color",
            "border-left-color",
            "text-decoration-color",
            "outline-color",
          ];

          const elements =
            clonedDoc.querySelectorAll<HTMLElement>("*");

          elements.forEach((el) => {
            const computed =
              clonedDoc.defaultView!.getComputedStyle(el);

            colorProperties.forEach((property) => {
              const value = computed.getPropertyValue(property);

              if (
                /oklch\(|oklab\(|lab\(|lch\(|color\(|color-mix\(/i.test(value)
              ) {
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = "#000000";
                ctx.fillStyle = value;
                ctx.fillRect(0, 0, 1, 1);

                const [r, g, b, a] =
                  ctx.getImageData(0, 0, 1, 1).data;

                el.style.setProperty(
                  property,
                  `rgba(${r}, ${g}, ${b}, ${a / 255})`,
                  "important"
                );
              }
            });
          });
        },
      });


      const blob = await new Promise<Blob>(
        (resolve, reject) => {
          canvas.toBlob((result) => {
            if (result) {
              resolve(result);
            } else {
              reject(new Error("이미지 생성 실패"));
            }
          }, "image/png");
        }
      );

      const filename = [
        agency.trim(),
        currentPoster.title,
        departureDate || "홍보용",
      ]
        .join("_")
        .replace(/[\\/:*?"<>|]/g, "_");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${filename}.png`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (error) {
      console.error("POSTER DOWNLOAD ERROR", error);
      alert("포스터 저장에 실패했습니다. 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  }


  return (
    <>
      <Header />

      <main className="min-h-screen bg-slate-50 pb-20">
        <section className="bg-slate-900 px-6 pb-12 pt-32 text-center text-white">
          <p className="mb-3 text-sm tracking-[0.3em] text-sky-300">
            BNI PARTNER CENTER
          </p>

          <h1 className="text-3xl font-bold md:text-5xl">
            맞춤 포스터 제작소
          </h1>

          <p className="mt-4 text-slate-300">
            우리 여행사만의 홍보 포스터를 만들어 보세요.
          </p>
        </section>

        <div className="mx-auto max-w-7xl px-6 py-10">
          <Link
            href="/partner"
            className="mb-8 inline-block text-sm font-semibold text-slate-600 hover:text-sky-600"
          >
            ← 판매상품 목록으로 돌아가기
          </Link>
          
                    {/* 사용할 포스터 선택 */}
          <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold tracking-widest text-sky-600">
              POSTER COLLECTION
            </p>

            <h2 className="mt-2 text-2xl font-bold text-slate-900">
              사용할 포스터 선택
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              정규상품 또는 현재 판매 중인 특가 포스터를 선택하세요.
            </p>

            {posterLoading && (
              <p className="mt-4 text-sm text-slate-400">
                특가 포스터 확인 중...
              </p>
            )}

            {posterError && (
              <p className="mt-4 text-sm text-amber-600">
                {posterError}
              </p>
            )}

            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {posterOptions.map((poster) => (
                <button
                  key={poster.id}
                  type="button"
                  aria-pressed={selectedPoster === poster.id}
                  onClick={() => setSelectedPoster(poster.id)}
                  className={`relative overflow-hidden rounded-xl border-2 p-2 text-left transition ${
                    selectedPoster === poster.id
                      ? "border-sky-600 bg-sky-50 ring-2 ring-sky-200"
                      : "border-slate-200 bg-white hover:border-sky-300"
                  }`}
                >
                  <div className="relative">
                    <img
                      src={poster.image_url}
                      alt={poster.title}
                      className="h-44 w-full rounded-lg bg-slate-100 object-contain"
                    />

                    {selectedPoster === poster.id && (
                      <span className="absolute right-2 top-2 rounded-full bg-sky-600 px-3 py-1 text-xs font-bold text-white">
                        ✓ 선택
                      </span>
                    )}
                  </div>

                  <div className="px-1 py-3">
                    <span
                      className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                        poster.id === "main"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-red-100 text-red-600"
                      }`}
                    >
                      {poster.id === "main" ? "정규상품" : "특가상품"}
                    </span>

                    <div className="mt-2 text-sm font-bold text-slate-800">
                      {poster.title}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <div className="grid items-start gap-8 lg:grid-cols-[380px_1fr]">
            {/* 포스터 편집 영역 */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <p className="text-xs font-semibold tracking-widest text-sky-600">
                POSTER EDITOR
              </p>

              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                여행사 정보 입력
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                입력한 내용이 포스터에 실시간으로 반영됩니다.
              </p>

              <div className="mt-8 space-y-6">
                                {/* 출발일 및 판매가격 설정 */}
                <div className="space-y-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h3 className="font-bold text-slate-900">
                    📅 출발일 및 판매가격
                  </h3>

                  <div>
                    <label
                      htmlFor="departureDate"
                      className="mb-2 block text-sm font-bold text-slate-700"
                    >
                      출발일 지정
                    </label>

                                        <select
                      id="departureDate"
                      value={selectedDepartureId}
                      disabled={departureLoading}
                      onChange={(e) =>
                        selectDeparture(e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"
                    >
                      <option value="">
                        {departureLoading
                          ? "출발일 불러오는 중..."
                          : "출발일 및 상품 선택"}
                      </option>

                      {departures.map((departure) => (
                        <option
                          key={departure.id}
                          value={departure.id}
                        >
                          {departure.departure_date}
                          {" · "}
                          {departure.course}
                          {departure.variant
                            ? ` · ${departure.variant}`
                            : ""}
                        </option>
                      ))}
                    </select>

                    {departureError && (
                      <p className="mt-2 text-xs text-red-600">
                        {departureError}
                      </p>
                    )}

                    {!departureLoading &&
                      !departureError &&
                      departures.length === 0 && (
                        <p className="mt-2 text-xs text-slate-500">
                          현재 선택 가능한 출발일이 없습니다.
                        </p>
                      )}

                  </div>

                  <div>
                    <label
                      htmlFor="regularPrice"
                      className="mb-2 block text-sm font-bold text-slate-700"
                    >
                      정규 판매가격
                    </label>

                    <div className="relative">
                      <input
  id="regularPrice"
  type="text"
  inputMode="numeric"
  value={
    regularPrice
      ? Number(regularPrice).toLocaleString("ko-KR")
      : ""
  }
  readOnly
  placeholder="출발일 선택 시 자동 입력"
  className="w-full rounded-xl border border-slate-200 bg-slate-100 py-3 pl-4 pr-12 text-right font-bold"
/>

                      <span className="absolute right-4 top-3 text-slate-500">
                        원
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isPriceEdited}
                    onClick={() => setIsPriceEdited((prev) => !prev)}
                    className={`w-full rounded-xl border py-3 text-sm font-bold transition ${
                      isPriceEdited
                        ? "border-red-500 bg-red-50 text-red-600"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {isPriceEdited
                      ? "✓ 판매금액 수정 적용"
                      : "판매금액 수정"}
                  </button>

                  {isPriceEdited && (
                    <div>
                      <label
                        htmlFor="editedPrice"
                        className="mb-2 block text-sm font-bold text-red-600"
                      >
                        변경 판매가격
                      </label>

                      <div className="relative">
                        <input
                          id="editedPrice"
                          type="text"
                          inputMode="numeric"
                          value={
                            editedPrice
                              ? Number(editedPrice).toLocaleString("ko-KR")
                              : ""
                          }
                          onChange={(e) =>
                            setEditedPrice(
                              e.target.value.replace(/[^0-9]/g, "").slice(0, 9)
                            )
                          }
                          placeholder="변경 판매가격 입력"
                          className="w-full rounded-xl border border-red-200 bg-white py-3 pl-4 pr-12 text-right text-lg font-black text-red-600"
                        />

                        <span className="absolute right-4 top-3.5 text-red-500">
                          원
                        </span>
                      </div>

                      {regularPrice &&
                        editedPrice &&
                        Number(editedPrice) >= Number(regularPrice) && (
                          <p className="mt-2 text-xs font-semibold text-red-600">
                            특가 판매가격은 정규가격보다 낮아야 합니다.
                          </p>
                        )}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="agency"
                    className="mb-2 block text-sm font-bold text-slate-700"
                  >
                    여행사 상호
                  </label>

                  <input
                    id="agency"
                    type="text"
                    value={agency}
                    maxLength={24}
                    onChange={(e) => setAgency(e.target.value)}
                    placeholder="예: 행복여행사"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="mb-2 block text-sm font-bold text-slate-700"
                  >
                    예약 문의 전화번호
                  </label>

                  <input
                    id="phone"
                    type="tel"
                    value={phone}
                    maxLength={24}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="예: 043-123-4567"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-sky-500"
                  />
                </div>

                <div className="rounded-xl bg-sky-50 p-4 text-sm leading-relaxed text-sky-800">
                  기존 상품 포스터는 변경되지 않습니다.
                  여행사 정보는 제작하는 포스터에만 적용됩니다.
                </div>

                <button
                  type="button"
                  onClick={() => {
  setAgency("");
  setPhone("");
  setSelectedDepartureId("");
  setDepartureDate("");
  setRegularPrice("");
  setEditedPrice("");
  setIsPriceEdited(false);
}}
                  className="w-full rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  입력 내용 초기화
                </button>

                <button
  type="button"
  disabled={isSaving}
  onClick={downloadPoster}
  className="w-full rounded-xl bg-slate-900 py-4 font-bold text-white shadow-sm transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
>
  {isSaving
    ? "고해상도 포스터 생성 중..."
    : "↓ 완성 포스터 이미지 저장"}
</button>
              </div>
            </section>

            {/* 포스터 미리보기 영역 */}
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">
                  실시간 미리보기
                </h2>

                <span className="text-sm font-medium text-sky-600">
                  PREVIEW
                </span>
              </div>

              <div className="overflow-hidden rounded-2xl bg-white shadow-xl">
                <div id="partner-poster-preview">
                  <img
                    src={posterUrl}
                    alt={`${productTitle} 홍보 포스터`}
                    className="block h-auto w-full"
                  />
                  
                                    {/* 출발일 및 판매가격 표시 */}
                  {(departureDate || regularPrice) && (
                    <div className="bg-[#fff8e7] px-6 py-6 text-center">
                      {departureDate && (
                        <div className="mb-4 text-xl font-black text-[#082d4b] md:text-3xl">
                          {Number(departureDate.slice(5, 7))}월{" "}
                          {Number(departureDate.slice(8, 10))}일 출발
                        </div>
                      )}

                      {regularPrice && (
                        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                          {isPriceEdited &&
                          editedPrice &&
                          Number(editedPrice) > 0 &&
                          Number(editedPrice) < Number(regularPrice) ? (
                            <>
                              <span className="text-xl font-bold text-slate-500 line-through decoration-red-600 decoration-[3px] md:text-3xl">
                                {Number(regularPrice).toLocaleString("ko-KR")}원
                              </span>

                              <span className="text-3xl font-black text-red-600 md:text-5xl">
                                {Number(editedPrice).toLocaleString("ko-KR")}원
                              </span>
                            </>
                          ) : (
                            <span className="text-3xl font-black text-[#082d4b] md:text-5xl">
                              {Number(regularPrice).toLocaleString("ko-KR")}원
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="border-t-4 border-[#d4af37] bg-[#082d4b] px-6 py-6 text-center text-white">
                    <p className="text-xs font-medium tracking-[0.3em] text-amber-200">
                      RESERVATION &amp; INFORMATION
                    </p>

                    <h3 className="mt-2 break-words text-2xl font-black md:text-4xl">
                      {agency.trim() || "여행사 상호"}
                    </h3>

                    <p className="mt-2 break-words text-lg font-semibold md:text-2xl">
                      예약문의 {phone.trim() || "000-000-0000"}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
