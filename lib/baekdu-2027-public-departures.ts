import { supabaseAdmin } from "./supabaseAdmin";
import { summarizeBaekdu2027Seats, type BaekduBooking } from "./baekdu-2027-seats";

export async function getBaekdu2027Departures() {
  const product = await supabaseAdmin.from("products").select("id").eq("slug", "baekdu-2027").eq("is_visible", true).maybeSingle();
  if (product.error) throw new Error("백두산 상품을 불러오지 못했습니다.");
  if (!product.data) return [];
  const result = await supabaseAdmin.from("departures")
    .select("id,departure_date,course,variant,seat,price,price_note,status,airline,is_special")
    .eq("product_id", product.data.id).order("departure_date").order("variant");
  if (result.error) throw new Error("백두산 출발일을 불러오지 못했습니다.");
  if (!result.data.length) return [];
  const bookings: BaekduBooking[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await supabaseAdmin.from("reservations")
      .select("id,departure_id,status,people_count,reservation_people(id)")
      .in("departure_id", result.data.map(d => d.id)).order("id").range(offset, offset + 499);
    if (page.error) throw new Error("백두산 좌석현황을 불러오지 못했습니다.");
    bookings.push(...page.data);
    if (page.data.length < 500) break;
  }
  return summarizeBaekdu2027Seats(result.data, bookings);
}
