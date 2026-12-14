import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getAdminUser, unauthorized } from "@/lib/auth/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "partner-posters";

const headers = {
  "Cache-Control": "private, no-store",
};

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function fail(message: string, status = 400) {
  return NextResponse.json(
    { success: false, error: message },
    { status, headers }
  );
}

// 관리자 포스터 목록 조회
export async function GET(request: Request) {
  if (!(await getAdminUser(request))) {
    return unauthorized();
  }

  const { data, error } = await supabaseAdmin
    .from("partner_posters")
    .select("*")
    .order("sort_order")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("PARTNER POSTER LIST ERROR", error);
    return fail("포스터 목록 조회에 실패했습니다.", 500);
  }

  const posters = await Promise.all(
    (data ?? []).map(async (poster) => {
      const { data: signed } = await supabaseAdmin.storage
        .from(BUCKET)
        .createSignedUrl(poster.image_path, 300);

      return {
        ...poster,
        image_url: signed?.signedUrl ?? null,
      };
    })
  );

  return NextResponse.json(
    { success: true, posters },
    { headers }
  );
}

// 신규 특가 포스터 등록
export async function POST(request: Request) {
  if (!(await getAdminUser(request))) {
    return unauthorized();
  }

  const origin = request.headers.get("origin");

  if (origin && origin !== new URL(request.url).origin) {
    return fail("허용되지 않은 요청입니다.", 403);
  }

  try {
    const formData = await request.formData();

    const productSlug = String(
      formData.get("product_slug") ?? ""
    ).trim();

    const title = String(
      formData.get("title") ?? ""
    ).trim();

    const file = formData.get("file");

    if (
      !productSlug ||
      !/^[a-z0-9-]+$/.test(productSlug) ||
      !title ||
      title.length > 100
    ) {
      return fail("상품과 포스터 제목을 확인해 주세요.");
    }

    if (!(file instanceof File)) {
      return fail("포스터 이미지를 첨부해 주세요.");
    }

    const extension = allowedTypes[file.type];

    if (!extension || file.size === 0) {
      return fail("JPG, PNG, WEBP 이미지만 등록 가능합니다.");
    }

    if (file.size > 4 * 1024 * 1024) {
      return fail("이미지 용량은 4MB 이하로 등록해 주세요.");
    }

    const { data: product, error: productError } =
      await supabaseAdmin
        .from("products")
        .select("id")
        .eq("slug", productSlug)
        .maybeSingle();

    if (productError || !product) {
      return fail("등록된 여행상품을 찾을 수 없습니다.");
    }

    const imagePath =
      `${productSlug}/${randomUUID()}.${extension}`;

    const { error: uploadError } =
      await supabaseAdmin.storage
        .from(BUCKET)
        .upload(imagePath, file, {
          contentType: file.type,
          upsert: false,
        });

    if (uploadError) {
      console.error("POSTER UPLOAD ERROR", uploadError);
      return fail("포스터 이미지 등록에 실패했습니다.", 500);
    }

    const { data: poster, error: insertError } =
      await supabaseAdmin
        .from("partner_posters")
        .insert({
          product_slug: productSlug,
          title,
          image_path: imagePath,
          is_visible: false,
          price_fields: [],
          sort_order: 0,
        })
        .select()
        .single();

    if (insertError) {
      const { error: cleanupError } =
        await supabaseAdmin.storage
          .from(BUCKET)
          .remove([imagePath]);

      if (cleanupError) {
        console.error("POSTER CLEANUP ERROR", cleanupError);
      }

      console.error("POSTER INSERT ERROR", insertError);

      return fail("포스터 정보 등록에 실패했습니다.", 500);
    }

    return NextResponse.json(
      { success: true, poster },
      { status: 201, headers }
    );
  } catch (error) {
    console.error("PARTNER POSTER ERROR", error);
    return fail("포스터 등록 중 오류가 발생했습니다.", 500);
  }
}
// 특가 포스터 정보 수정 및 공개 전환
export async function PATCH(request: Request) {
  if (!(await getAdminUser(request))) {
    return unauthorized();
  }

  const origin = request.headers.get("origin");

  if (origin && origin !== new URL(request.url).origin) {
    return fail("허용되지 않은 요청입니다.", 403);
  }

  try {
    const body = await request.json();

    const id = String(body.id ?? "").trim();
    const title = String(body.title ?? "").trim();

    if (
      !id ||
      !title ||
      title.length > 100 ||
      typeof body.is_visible !== "boolean"
    ) {
      return fail("포스터 정보를 확인해 주세요.");
    }
    
    const targetsChanged = body.departure_ids !== undefined || body.departure_id !== undefined;
    const rawIds = body.departure_ids !== undefined
      ? body.departure_ids
      : body.departure_id ? [body.departure_id] : [];
    if (!Array.isArray(rawIds) || rawIds.length > 500 || rawIds.some(value =>
      typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    )) {
      return fail("대상 출발일을 확인해 주세요.");
    }
    const departureIds = [...new Set<string>(rawIds)];

    if (targetsChanged && departureIds.length) {
      const { data: currentPoster, error: posterError } =
        await supabaseAdmin
          .from("partner_posters")
          .select("product_slug")
          .eq("id", id)
          .single();

      if (posterError || !currentPoster) {
        return fail("포스터 정보를 찾을 수 없습니다.", 404);
      }

      const { data: product, error: productError } =
        await supabaseAdmin
          .from("products")
          .select("id")
          .eq("slug", currentPoster.product_slug)
          .single();

      if (productError || !product) {
        return fail("여행상품 정보를 찾을 수 없습니다.");
      }

      const { data: selectedDepartures, error: departureError } =
        await supabaseAdmin
          .from("departures")
          .select("id")
          .in("id", departureIds)
          .eq("product_id", product.id);

      if (departureError || selectedDepartures?.length !== departureIds.length) {
        return fail("해당 상품의 올바른 출발일을 선택해 주세요.");
      }
    }

    let expiresAt: string | null = null;

    if (body.expires_at) {
      const date = new Date(body.expires_at);

      if (Number.isNaN(date.getTime())) {
        return fail("판매 종료일을 확인해 주세요.");
      }

      expiresAt = date.toISOString();
    }

    const { data, error } = await supabaseAdmin
      .from("partner_posters")
      .update({
        title,
        is_visible: body.is_visible,
        expires_at: expiresAt,
        ...(targetsChanged ? {
          departure_ids: departureIds,
          departure_id: departureIds[0] ?? null,
        } : {}),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("POSTER UPDATE ERROR", error);
      return fail("포스터 수정에 실패했습니다.", 500);
    }

    return NextResponse.json(
      { success: true, poster: data },
      { headers }
    );
  } catch (error) {
    console.error("POSTER PATCH ERROR", error);
    return fail("포스터 수정 중 오류가 발생했습니다.", 500);
  }
}

// 특가 포스터 삭제
export async function DELETE(request: Request) {
  if (!(await getAdminUser(request))) {
    return unauthorized();
  }

  const origin = request.headers.get("origin");

  if (origin && origin !== new URL(request.url).origin) {
    return fail("허용되지 않은 요청입니다.", 403);
  }

  try {
    const id = new URL(request.url).searchParams.get("id");

    if (!id) {
      return fail("삭제할 포스터를 선택해 주세요.");
    }

    const { data: poster, error: findError } =
      await supabaseAdmin
        .from("partner_posters")
        .select("id, image_path")
        .eq("id", id)
        .single();

    if (findError || !poster) {
      return fail("포스터를 찾을 수 없습니다.", 404);
    }

    // 먼저 비공개 처리
    const { error: hideError } = await supabaseAdmin
      .from("partner_posters")
      .update({ is_visible: false })
      .eq("id", id);

    if (hideError) {
      return fail("포스터 비공개 처리에 실패했습니다.", 500);
    }

    // 특가 포스터 전용 저장소에서만 삭제
    const { error: storageError } =
      await supabaseAdmin.storage
        .from(BUCKET)
        .remove([poster.image_path]);

    if (storageError) {
      console.error("POSTER DELETE STORAGE ERROR", storageError);
      return fail(
        "이미지 삭제에 실패했습니다. 포스터는 비공개 상태입니다.",
        500
      );
    }

    const { error: deleteError } = await supabaseAdmin
      .from("partner_posters")
      .delete()
      .eq("id", id);

    if (deleteError) {
      console.error("POSTER DELETE DB ERROR", deleteError);
      return fail(
        "이미지는 삭제되었으나 관리 정보 삭제에 실패했습니다.",
        500
      );
    }

    return NextResponse.json(
      { success: true },
      { headers }
    );
  } catch (error) {
    console.error("POSTER DELETE ERROR", error);
    return fail("포스터 삭제 중 오류가 발생했습니다.", 500);
  }
}
