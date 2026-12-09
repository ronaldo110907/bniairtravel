export type BaekduDeparture = {
  id: string; departure_date: string; course: string; variant: string | null;
  seat: number; price: number | null; price_note: string | null; status: string; airline: string; is_special: boolean;
};
export type BaekduBooking = {
  departure_id: string | null; status: string | null; people_count: number | null;
  reservation_people: { id: string }[] | null;
};

// The caller loads one product only. Both Tuesday courses use the same date pool.
export function summarizeBaekdu2027Seats(departures: BaekduDeparture[], bookings: BaekduBooking[]) {
  const dateById = new Map(departures.map(d => [d.id, d.departure_date]));
  const bookedByDate = new Map<string, number>();
  for (const booking of bookings) {
    if (booking.status === "취소" || !booking.departure_id) continue;
    const date = dateById.get(booking.departure_id);
    if (!date) continue;
    const count = Math.max(Number(booking.people_count) || 0, booking.reservation_people?.length || 0, 1);
    bookedByDate.set(date, (bookedByDate.get(date) ?? 0) + count);
  }
  return departures.map(d => {
    const group = departures.filter(other => other.departure_date === d.departure_date);
    const valid = group.every(other => Number.isFinite(other.seat) && other.seat === d.seat && other.seat >= 0);
    const booked = bookedByDate.get(d.departure_date) ?? 0;
    return { ...d, shared: group.length > 1, booked, remaining: valid ? d.seat - booked : null };
  });
}
