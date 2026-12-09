import { NextResponse } from "next/server";
import { getAdminUser, unauthorized } from "@/lib/auth/server";
import { createClient } from "@supabase/supabase-js";

import { syncBaekduSeats } from "@/lib/google/baekdu-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    if (!await getAdminUser(request)) return unauthorized();

    const supabaseUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL;

    const serviceRoleKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl) {
      throw new Error(
        "NEXT_PUBLIC_SUPABASE_URL이 설정되지 않았습니다."
      );
    }

    if (!serviceRoleKey) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY가 설정되지 않았습니다."
      );
    }

    const supabase = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      }
    );

    const result = await syncBaekduSeats(supabase);

    return NextResponse.json({
      success: true,
      message: "백두산 Google 좌석표 동기화가 완료되었습니다.",
      data: result,
    });
  } catch (error) {
    console.error(
      "[BAEKDU GOOGLE SHEET SYNC ERROR]",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "알 수 없는 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}