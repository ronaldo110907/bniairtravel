import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
};

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug");

  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    return NextResponse.json(
      {
        success: false,
        error: "상품 정보가 올바르지 않습니다.",
      },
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
        {
          success: false,
          error: "판매 중인 상품이 아닙니다.",
        },
        { status: 404, headers }
      );
    }

    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const { data, error } = await supabaseAdmin
      .from("departures")
      .select("id, departure_date, course, variant, price, status")
      .eq("product_id", product.id)
      .gte("departure_date", today)
      .in("status", ["예약가능", "마감임박"])
      .gt("price", 0)
      .order("departure_date", { ascending: true })
      .order("course", { ascending: true })
      .order("variant", { ascending: true });

    if (error) throw error;

    return NextResponse.json(
      {
        success: true,
        departures: data ?? [],
      },
      { headers }
    );
  } catch (error) {
    console.error("PARTNER DEPARTURES ERROR", error);

    return NextResponse.json(
      {
        success: false,
        error: "출발일 정보를 불러오지 못했습니다.",
      },
      { status: 500, headers }
    );
  }
}
