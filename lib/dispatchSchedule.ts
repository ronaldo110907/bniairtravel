type Flight = {
  flight: string;
  from: string;
  to: string;
  departure: string;
  arrival: string;
};

function shift(date: Date, days: number) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function format(date: Date, korean = false) {
  const day = "일월화수목금토"[date.getUTCDay()];
  if (korean) {
    return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일(${day})`;
  }
  return `${date.toISOString().slice(0, 10).replace(/-/g, ".")}(${day})`;
}

function flightLine(leg: Flight, anchor: Date | null, inbound: boolean) {
  const { flight, from, to, departure, arrival } = leg;
  if (!anchor) return `${flight} ${from} ${departure} → ${to} ${arrival} (날짜 확인 필요)`;

  // 출국편은 첫날 출발, 귀국편은 마지막 날 도착이 기준이다.
  const suffix = /\s*\(?\+(\d+)\)?$/;
  const offset = (time: string) => Number(time.match(suffix)?.[1] ?? 0);
  const days = offset(arrival) - offset(departure);
  const start = inbound ? shift(anchor, -days) : anchor;
  const end = inbound ? anchor : shift(anchor, days);
  return `${format(start, true)} ${flight} ${from} ${departure.replace(suffix, "")} → ${format(end, true)} ${to} ${arrival.replace(suffix, "")}`;
}

export function dispatchSchedule(
  date: string,
  course: string,
  flights: { outbound: Flight; inbound: Flight } | null,
) {
  const iso = date.slice(0, 10);
  const parsed = new Date(iso + "T00:00:00Z");
  const start = Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(iso)
    ? parsed : null;
  const normalized = course.toUpperCase().replace(/\s/g, "");
  const match = normalized.match(/(\d+)N(\d+)D/) ?? normalized.match(/(\d+)박(\d+)일/);
  const nights = Number(match?.[1]);
  const days = Number(match?.[2]);
  const end = start && nights >= 1 && days > nights && days <= 30
    ? shift(start, days - 1) : null;

  let period = start ? format(start) : "";
  if (end) period += ` ~ ${format(end)} ${nights}박 ${days}일`;
  else if (start && course) period += " (여행기간 확인 필요)";

  const schedule = flights ? [
    "■ 스케줄 :",
    `출발 : ${flightLine(flights.outbound, start, false)}`,
    `귀국 : ${flightLine(flights.inbound, end, true)}`,
  ].join("\n") : "";
  return { period, schedule };
}
