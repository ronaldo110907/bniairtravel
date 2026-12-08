import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
};

// 실제 잔여좌석 및 판매 가능 여부 확인
async function isDepartureAvailable(
  departureId: string,
  productId: string
): Promise<boolean> {
  const { data: departure, error: departureError } =
    await supabaseAdmin
      .from("departures")
      .select("id, product_id, departure_date, seat, status")
      .eq("id", departureId)
      .eq("product_id", productId)
      .maybeSingle();

  if (departureError) throw departureError;
  if (!departure) return false;

  // 관리자 수동 마감 우선 적용
  if (departure.status === "마감") return false;

  // 지난 출발일은 노출하지 않음
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  if (departure.departure_date < today) return false;

  // 동일 상품 + 동일 출발일 공유좌석 확인
  const { data: sharedDepartures, error: sharedError } =
    await supabaseAdmin
      .from("departures")
      .select("id")
      .eq("product_id", departure.product_id)
      .eq("departure_date", departure.departure_date);

  if (sharedError) throw sharedError;

  const sharedIds = (sharedDepartures ?? []).map(
    (item) => item.id
  );

  if (sharedIds.length === 0) return false;

  // 기존 예약인원 계산 규칙 적용
  let reservedCount = 0;
  const pageSize = 200;
  let offset = 0;

  while (true) {
    const { data: reservations, error: reservationError } =
      await supabaseAdmin
        .from("reservations")
        .select(`
          id,
          status,
          people_count,
          people:reservation_people(count)
        `)
        .in("departure_id", sharedIds)
        .order("id")
        .range(offset, offset + pageSize - 1);

    if (reservationError) throw reservationError;

    const rows = reservations ?? [];

    for (const reservation of rows) {
      // 취소만 좌석 점유 제외
      if (reservation.status === "취소") continue;

      const savedPeopleCount =
        Number(reservation.people_count) || 0;

      const registeredPeopleCount =
        Number(reservation.people?.[0]?.count) || 0;

      reservedCount += Math.max(
        savedPeopleCount,
        registeredPeopleCount,
        1
      );
    }

    if (rows.length < pageSize) break;

    offset += pageSize;
  }

  const remainingSeats =
    Number(departure.seat) - reservedCount;

  return remainingSeats > 0;
}

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug");

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json(
      { success: false, error: "상품 정보가 올바르지 않습니다." },
      { status: 400, headers }
    );
  }

  try {
    const { data: product, error: productError } =
      await supabaseAdmin
        .from("products")
        .select("id")
        .eq("slug", slug)
        .eq("is_visible", true)
        .maybeSingle();

    if (productError) throw productError;

    if (!product) {
      return NextResponse.json(
        { success: false, error: "판매 중인 상품이 아닙니다." },
        { status: 404, headers }
      );
    }

    const now = new Date().toISOString();

    const { data, error } = await supabaseAdmin
      .from("partner_posters")
      .select(
        "id, title, image_path, expires_at, price_fields, departure_id"
      )
      .eq("product_slug", slug)
      .eq("is_visible", true)
      .or(`expires_at.is.null,expires_at.gt.${now}`)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) throw error;

    // 같은 출발일의 중복 좌석 조회 방지
    const availabilityCache = new Map<
      string,
      Promise<boolean>
    >();

    const posters = await Promise.all(
      (data ?? []).map(async (poster) => {
        // 대상 출발일이 지정된 경우에만 자동 노출 판단
        if (poster.departure_id) {
          try {
            if (!availabilityCache.has(poster.departure_id)) {
              availabilityCache.set(
                poster.departure_id,
                isDepartureAvailable(
                  poster.departure_id,
                  product.id
                )
              );
            }

            const available = await availabilityCache.get(
              poster.departure_id
            );

            if (!available) return null;
          } catch (seatError) {
            // 좌석 확인 실패 시 잘못된 특가 노출 방지
            console.error(
              "PARTNER POSTER SEAT ERROR",
              seatError
            );

            return null;
          }
        }

        const expiresIn = poster.expires_at
          ? Math.min(
              300,
              Math.floor(
                (new Date(poster.expires_at).getTime() -
                  Date.now()) / 1000
              )
            )
          : 300;

        if (expiresIn <= 0) return null;

        const { data: signed, error: signedError } =
          await supabaseAdmin.storage
            .from("partner-posters")
            .createSignedUrl(poster.image_path, expiresIn);

        if (signedError || !signed?.signedUrl) {
          console.error("PARTNER POSTER SIGN ERROR", signedError);
          return null;
        }

        return {
          id: poster.id,
          title: poster.title,
          image_url: signed.signedUrl,
          price_fields: poster.price_fields ?? [],
        };
      })
    );

    return NextResponse.json(
      {
        success: true,
        posters: posters.filter((poster) => poster !== null),
      },
      { headers }
    );
  } catch (error) {
    console.error("PARTNER POSTERS ERROR", error);

    return NextResponse.json(
      {
        success: false,
        error: "특가 포스터를 불러오지 못했습니다.",
      },
      { status: 500, headers }
    );
  }
}
