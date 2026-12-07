export type SummaryReservation = {
  status?: string | null;
  departure_date?: string | null;
  departure_id?: string | null;
  people_count?: number | null;
  people?: { id: string }[];
  reservation_people?: { id: string }[];
  seat_usage?: "pool" | "separate" | "unknown";
};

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
