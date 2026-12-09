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
    <p className="mb-10 text-gray-500">원하는 출발일을 선택하여 가격과 잔여석을 확인하세요.</p>
    {!departures.length && <p className="mb-6 rounded-xl bg-white p-4 text-sm text-gray-600">출발일과 상품가는 준비 중입니다. 등록 후 달력에서 확인하실 수 있습니다.</p>}
    <DepartureCalendar productId={product.id} productName="백두산 2027" initialDepartures={calendarDepartures} />
  </section>;
}
