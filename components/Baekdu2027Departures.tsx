import { getBaekdu2027Departures } from "@/lib/baekdu-2027-public-departures";
import DepartureCalendar, { type Departure } from "./DepartureCalendar";
import { supabase } from "@/lib/supabase";

export default async function Baekdu2027Departures() {
  const departures = await getBaekdu2027Departures();
  const { data: product } = await supabase.from("products").select("id").eq("slug", "baekdu-2027").eq("is_visible", true).maybeSingle();
  if (!product) return null;
  const calendarDepartures: Departure[] = departures.map(d => ({
    id: d.id, date: d.departure_date, course: d.course, variant: d.variant,
    airline: d.airline, price: d.price ?? 0, seats: d.remaining ?? 0, is_special: d.is_special,
    status: d.remaining === null || d.remaining <= 0 || ["마감", "예약마감"].includes(d.status) ? "closed" : "available",
  }));
  return <section id="departure-calendar" className="mx-auto max-w-7xl scroll-mt-28 px-4 py-24">
    <h2 className="mb-5 text-4xl font-bold">출발일 선택</h2>
    <p className="mb-10 text-gray-500">3박4일은 토요일, 4박5일은 화요일 출발합니다. 7~8월에는 목요일(3박4일)과 일요일(4박5일)에도 출발합니다.<br />남파 포함 코스는 9월까지 운영합니다. 마지막 출발은 10월 26일, 마지막 귀국은 10월 30일입니다.</p>
    {!departures.length && <p className="mb-6 rounded-xl bg-white p-4 text-sm text-gray-600">출발일과 상품가는 준비 중입니다. 등록 후 달력에서 확인하실 수 있습니다.</p>}
    <DepartureCalendar productId={product.id} productName="백두산 2027" initialDepartures={calendarDepartures} />
  </section>;
}
