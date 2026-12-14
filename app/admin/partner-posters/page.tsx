"use client";

import { useEffect, useState } from "react";
import { posterDepartureIds } from "@/lib/partner-poster-departures";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  slug: string;
  title: string;
};

type Poster = {
  id: string;
  product_slug: string;
  title: string;
  image_url: string | null;
  is_visible: boolean;
  expires_at: string | null;
  departure_id: string | null;
  departure_ids?: string[] | null;
};

type Departure = {
  id: string;
  product_id: string;
  departure_date: string;
  course: string;
  variant: string | null;
  status: string;
};

const API = "/api/admin/partner-posters";

export default function PartnerPostersAdminPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [posters, setPosters] = useState<Poster[]>([]);
  const [departures, setDepartures] = useState<Departure[]>([]);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function init() {
      try {
        const { data, error } = await supabase
          .from("products")
          .select("id,slug,title")
          .order("sort");

        if (error) throw error;

        setProducts(data ?? []);
        setSlug(data?.[0]?.slug ?? "");
        
        const { data: departureData, error: departureError } =
  await supabase
    .from("departures")
    .select("id,product_id,departure_date,course,variant,status")
    .order("departure_date", { ascending: true });

if (departureError) throw departureError;

setDepartures(departureData ?? []);

        await loadPosters();
      } catch {
        setMessage("관리 정보를 불러오지 못했습니다.");
      } finally {
        setLoading(false);
      }
    }

    init();
  }, []);

  async function loadPosters() {
    const response = await fetch(API, {
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result.error ?? "포스터 조회 실패"
      );
    }

    setPosters(result.posters ?? []);
  }

  async function uploadPoster() {
    if (!slug || !title.trim() || !file) {
      alert("상품, 제목, 이미지 파일을 확인해 주세요.");
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      alert("이미지는 4MB 이하로 등록해 주세요.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const formData = new FormData();

      formData.append("product_slug", slug);
      formData.append("title", title.trim());
      formData.append("file", file);

      const response = await fetch(API, {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error ?? "등록 실패");
      }

      setTitle("");
      setFile(null);
      setFileKey((prev) => prev + 1);

      setMessage("특가 포스터가 비공개 상태로 등록되었습니다.");

      await loadPosters();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "포스터 등록 중 오류가 발생했습니다."
      );
    } finally {
      setBusy(false);
    }
  }

  function updateLocal(
    id: string,
    values: Partial<Poster>
  ) {
    setPosters((prev) =>
      prev.map((poster) =>
        poster.id === id
          ? { ...poster, ...values }
          : poster
      )
    );
  }

  async function savePoster(poster: Poster) {
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(API, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: poster.id,
          title: poster.title,
          is_visible: poster.is_visible,
          expires_at: poster.expires_at,
          departure_ids: posterDepartureIds(poster),
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error ?? "저장 실패");
      }

      setMessage("포스터 설정이 저장되었습니다.");

      await loadPosters();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "저장 중 오류가 발생했습니다."
      );
    } finally {
      setBusy(false);
    }
  }

  async function deletePoster(poster: Poster) {
    if (!confirm(`"${poster.title}" 포스터를 삭제하시겠습니까?`)) {
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(
        `${API}?id=${encodeURIComponent(poster.id)}`,
        {
          method: "DELETE",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error ?? "삭제 실패");
      }

      setMessage("포스터가 삭제되었습니다.");
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "삭제 중 오류가 발생했습니다."
      );
    } finally {
      try {
        await loadPosters();
      } catch {
        setMessage("포스터 목록을 다시 불러오지 못했습니다.");
      }

      setBusy(false);
    }
  }

  function getKoreanDate(value: string | null) {
    if (!value) return "";

    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(value));
  }

  if (loading) {
    return (
      <div className="p-12 text-center">
        불러오는 중...
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 p-6">
      <div className="mx-auto max-w-6xl space-y-8">

        <header>
          <p className="text-sm font-bold tracking-widest text-sky-600">
            BNI PARTNER CENTER
          </p>

          <h1 className="mt-2 text-3xl font-black text-slate-900">
            영업지원 포스터 관리
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            거래처에 제공할 특가 포스터를 등록하고 관리합니다.
          </p>
        </header>

        {message && (
          <div className="rounded-xl bg-sky-50 p-4 text-sm text-sky-800">
            {message}
          </div>
        )}

        {/* 신규 포스터 등록 */}
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold">
            ＋ 신규 특가 포스터 등록
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold">
                여행상품
              </label>

              <select
                value={slug}
                disabled={busy}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full rounded-xl border px-4 py-3"
              >
                {products.map((product) => (
                  <option
                    key={product.slug}
                    value={product.slug}
                  >
                    {product.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-bold">
                포스터 제목
              </label>

              <input
                value={title}
                disabled={busy}
                maxLength={100}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 3월 2일 출발 긴급특가"
                className="w-full rounded-xl border px-4 py-3"
              />
            </div>
          </div>

          <label className="mt-6 block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center">
            <div className="text-3xl">🖼️</div>

            <p className="mt-3 font-bold">
              {file ? file.name : "포스터 이미지 선택"}
            </p>

            <p className="mt-2 text-xs text-slate-500">
              JPG · PNG · WEBP / 최대 4MB
            </p>

            <input
              key={fileKey}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              hidden
              onChange={(e) =>
                setFile(e.target.files?.[0] ?? null)
              }
            />
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={uploadPoster}
            className="mt-6 w-full rounded-xl bg-slate-900 py-4 font-bold text-white disabled:opacity-50"
          >
            {busy ? "처리 중..." : "특가 포스터 등록"}
          </button>

          <p className="mt-3 text-center text-xs text-slate-500">
            신규 포스터는 비공개 상태로 등록됩니다.
          </p>
        </section>

        {/* 등록된 포스터 목록 */}
        <section className="rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-6 text-xl font-bold">
            등록된 특가 포스터 ({posters.length})
          </h2>

          {posters.length === 0 && (
            <p className="py-12 text-center text-slate-400">
              등록된 특가 포스터가 없습니다.
            </p>
          )}

          <div className="space-y-5">
            {posters.map((poster) => (
              <article
                key={poster.id}
                className="grid gap-6 rounded-xl border border-slate-200 p-5 md:grid-cols-[180px_1fr]"
              >
                <div className="overflow-hidden rounded-lg bg-slate-100">
                  {poster.image_url ? (
                    <img
                      src={poster.image_url}
                      alt={poster.title}
                      className="w-full object-contain"
                    />
                  ) : (
                    <p className="p-5 text-sm text-slate-500">
                      미리보기 없음
                    </p>
                  )}
                </div>

                <div className="space-y-4">
                  <p className="text-sm font-bold text-sky-600">
                    {products.find(
                      (product) =>
                        product.slug === poster.product_slug
                    )?.title ?? poster.product_slug}
                  </p>

                  <input
                    value={poster.title}
                    maxLength={100}
                    disabled={busy}
                    onChange={(e) =>
                      updateLocal(poster.id, {
                        title: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border px-4 py-3 font-bold"
                  />
                  
                                    {/* 좌석 마감 자동 노출 관리 */}
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
                    <label className="mb-2 block text-sm font-bold text-sky-900">
                      대상 출발일 · 자동 노출 관리
                    </label>

                    <p className="mb-2 text-xs text-sky-800">
                      여러 날짜 선택 가능 · {posterDepartureIds(poster).length}개 선택
                      {posterDepartureIds(poster).length === 0 && " · 미지정 시 기존 공개 설정 유지"}
                    </p>
                    <div className="max-h-48 overflow-y-auto rounded-lg border border-sky-200 bg-white p-2">
                      {departures
                        .filter(departure => departure.product_id === products.find(product => product.slug === poster.product_slug)?.id)
                        .map(departure => (
                          <label key={departure.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-sky-50">
                            <input
                              type="checkbox"
                              disabled={busy}
                              checked={posterDepartureIds(poster).includes(departure.id)}
                              onChange={e => updateLocal(poster.id, {
                                departure_ids: e.target.checked
                                  ? [...posterDepartureIds(poster), departure.id]
                                  : posterDepartureIds(poster).filter(id => id !== departure.id),
                              })}
                            />
                            {departure.departure_date} · {departure.course}
                            {departure.variant ? ` · ${departure.variant}` : ""} · {departure.status}
                          </label>
                        ))}
                      {posterDepartureIds(poster).filter(id => !departures.some(departure => departure.id === id)).map(id => (
                        <label key={id} className="flex items-center gap-2 px-2 py-2 text-sm text-gray-500">
                          <input type="checkbox" checked disabled={busy} onChange={() => updateLocal(poster.id, {
                            departure_ids: posterDepartureIds(poster).filter(selected => selected !== id),
                          })} />
                          삭제되었거나 조회할 수 없는 출발일 (판매 불가)
                        </label>
                      ))}
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-sky-800">
                      선택한 출발일 중 판매 가능한 날짜가 하나라도 있으면 노출되고, 모두 마감되면 숨겨집니다.
                      취소 등으로 좌석이 복구되면 다시 노출되도록 설정합니다.
                      판매 종료일과 수동 비공개 설정이 우선 적용됩니다.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold">
                      판매 종료일 (선택사항)
                    </label>

                    <input
                      type="date"
                      disabled={busy}
                      value={getKoreanDate(poster.expires_at)}
                      onChange={(e) =>
                        updateLocal(poster.id, {
                          expires_at: e.target.value
                            ? `${e.target.value}T23:59:59+09:00`
                            : null,
                        })
                      }
                      className="rounded-lg border px-4 py-2"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        updateLocal(poster.id, {
                          is_visible: !poster.is_visible,
                        })
                      }
                      className={`rounded-full px-5 py-2 text-sm font-bold ${
                        poster.is_visible
                          ? "bg-green-100 text-green-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {poster.is_visible
                        ? "공개 ON"
                        : "비공개 OFF"}
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => savePoster(poster)}
                        className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
                      >
                        설정 저장
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => deletePoster(poster)}
                        className="rounded-lg bg-red-50 px-5 py-2 text-sm font-bold text-red-600 disabled:opacity-50"
                      >
                        삭제
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">
                    공개 여부와 종료일 변경 후 설정 저장을 눌러주세요.
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-relaxed text-amber-800">
          정규상품 메인 포스터는 기존 홈페이지 원본을 사용합니다.
          이 화면에서는 별도로 등록한 특가 포스터만 관리합니다.
        </div>
      </div>
    </main>
  );
}
