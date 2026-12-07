export type SummaryReservation = {
  status?: string | null;
  departure_date?: string | null;
  departure_id?: string | null;
  people_count?: number | null;
  people?: { id: string }[];
  reservation_people?: { id: string }[];
  seat_usage?: "pool" | "separate" | "unknown";
  product?: string;
  filter_product?: string;
};

export type SeatDeparture = { id: string; product_id: string; departure_date: string; course: string | null; seat: number | null; title: string };

// Capacity belongs to a product/date pool, not to each course or reservation.
export function summarizeDateSeats(visible: SummaryReservation[], all: SummaryReservation[], departures: SeatDeparture[]) {
  const pools = new Map<string, SeatDeparture[]>();
  for (const d of departures) {
    if (d.course?.trim() === "정산용") continue;
    const represented = visible.some(r => r.departure_date?.slice(0, 10) === d.departure_date &&
      (r.departure_id === d.id || (r.filter_product || r.product) === d.title));
    if (!represented) continue;
    const key = `${d.product_id}|${d.departure_date}`;
    pools.set(key, [...(pools.get(key) ?? []), d]);
  }
  let capacity = 0;
  let valid = !visible.some(r => r.seat_usage === "unknown");
  const ids = new Set<string>();
  for (const group of pools.values()) {
    const capacities = new Set(group.map(d => d.seat));
    const seat = group[0].seat;
    if (capacities.size !== 1 || seat === null || !Number.isFinite(seat) || seat < 0) valid = false;
    else capacity += seat;
    group.forEach(d => ids.add(d.id));
  }
  if (visible.some(r => r.seat_usage === "pool" && !ids.has(r.departure_id ?? ""))) valid = false;
  const booked = summarizeReservations(all.filter(r => ids.has(r.departure_id ?? "")), "").total;
  return { capacity: valid ? capacity : null, booked, remaining: valid ? capacity - booked : null };
}

export function summarizeReservations(rows: SummaryReservation[], today: string) {
  const result = { bookings: 0, total: 0, pool: 0, separate: 0, unknown: 0, departed: 0, upcoming: 0, undated: 0, from: "", to: "" };
  for (const row of rows) {
    if (row.status === "취소") continue;
    const count = Math.max(Number(row.people_count) || 0, (row.people ?? row.reservation_people)?.length || 0, 1);
    const usage = row.seat_usage ?? (row.departure_id ? "unknown" : "separate");
    result.bookings++;
    result.total += count;
    result[usage] += count;
    const date = row.departure_date?.slice(0, 10) ?? "";
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
    if (validDate) {
      if (!result.from || date < result.from) result.from = date;
      if (!result.to || date > result.to) result.to = date;
    }
    if (usage === "pool") {
      if (!validDate) result.undated += count;
      else if (date < today) result.departed += count;
      else result.upcoming += count;
    }
  }
  return result;
}
