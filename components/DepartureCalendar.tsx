"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import SelectedInfo from "./SelectedInfo";
export type Departure = {
  id: string;
  date: string;
  course: string;
  variant: string | null;
  airline: string;
  price: number;
  seats: number;
  status: "available" | "closed";
  is_special: boolean;
};

type Props = {
  productId: string;
  productName: string;
  initialDepartures?: Departure[];
};

const koreanDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export default function DepartureCalendar({ productId, productName, initialDepartures }: Props) {
  const [today, setToday] = useState(() => koreanDate.format(new Date()));
  useEffect(() => {
    let timer: number;
    function refreshDate() {
      window.clearTimeout(timer);
      const now = new Date();
      const date = koreanDate.format(now);
      setToday(date);
      const midnight = Date.parse(date + "T00:00:00+09:00") + 86_400_000;
      timer = window.setTimeout(refreshDate, midnight - now.getTime());
    }
    refreshDate();
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);
  const [departures, setDepartures] = useState<Departure[]>(initialDepartures ?? []);
  const [reservations, setReservations] = useState<any[]>([]);
  const [people, setPeople] = useState<any[]>([]);
  const monthOptions = useMemo(() => {
    const currentYearMonth = today.slice(0, 7);

    const list = [
      ...new Set(
        departures
          .map((d) => d.date.slice(0, 7))
          .filter((yearMonth) => yearMonth >= currentYearMonth),
      ),
    ].sort();

    return list.length ? list : [currentYearMonth];
  }, [departures, today]);

  const [chosenMonth, setChosenMonth] = useState("");
  const monthIndex = Math.max(0, monthOptions.indexOf(chosenMonth));

  useEffect(() => {
    async function loadDepartures() {
      if (initialDepartures !== undefined) {
        setDepartures(initialDepartures);
        return;
      }
      // 출발일 조회
      const { data: departuresData, error: departuresError } = await supabase
        .from("departures")
        .select("*")
        .eq("product_id", productId);

      if (departuresError) {
        console.error(departuresError);
        return;
      }

      // 예약 조회
      const { data: reservationsData, error: reservationsError } =
        await supabase.from("reservations").select("*");

      if (reservationsError) {
        console.error(reservationsError);
        return;
      }

      // 예약 인원 조회
      const { data: peopleData, error: peopleError } = await supabase
        .from("reservation_people")
        .select("*");

      if (peopleError) {
        console.error(peopleError);
        return;
      }

      const converted: Departure[] = (departuresData ?? []).map((item: any) => {
        console.log(item.departure_date, item.status);
        const sharedDepartureIds = item.variant
          ? (departuresData ?? [])
              .filter(
                (departure: any) =>
                  departure.departure_date === item.departure_date &&
                  departure.variant,
              )
              .map((departure: any) => departure.id)
          : [item.id];

        const reserved = (peopleData ?? []).filter((person: any) =>
          (reservationsData ?? []).some(
            (reservation: any) =>
              reservation.id === person.reservation_id &&
              sharedDepartureIds.includes(reservation.departure_id) &&
              ["대기", "확정"].includes(reservation.status),
          ),
        ).length;

        const remain = item.seat - reserved;

        return {
          id: item.id,
          date: item.departure_date,
          airline: item.airline,
          price: item.price,
          seats: remain,
          variant: item.variant ?? null,
          course: item.course,
          is_special: item.is_special,
          status:
            item.status === "마감" || item.status === "예약마감" || remain <= 0
              ? "closed"
              : "available",
        };
      });

      setDepartures(converted);
    }

    loadDepartures();
  }, [productId, initialDepartures]);
  const currentYearMonth = monthOptions[monthIndex] ?? monthOptions[0];

  const [currentYear, currentMonth] = currentYearMonth.split("-").map(Number);

  const monthDepartures = useMemo(
    () =>
      departures.filter((item) => item.date.slice(0, 7) === currentYearMonth),
    [departures, currentYearMonth],
  );

  const [selected, setSelected] = useState<Departure | null>(null);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth - 1, 1).getDay();

    const lastDate = new Date(currentYear, currentMonth, 0).getDate();

    const cells: Array<{
      day: number | null;
      departures: Departure[];
    }> = [];

    for (let index = 0; index < firstDay; index += 1) {
      cells.push({ day: null, departures: [] });
    }

    for (let day = 1; day <= lastDate; day += 1) {
      const dayDepartures = monthDepartures.filter(
        (item) => Number(item.date.slice(-2)) === day,
      );

      cells.push({
        day,
        departures: dayDepartures,
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ day: null, departures: [] });
    }

    return cells;
  }, [currentYear, currentMonth, monthDepartures]);

  const moveMonth = (direction: -1 | 1) => {
    const nextIndex = monthIndex + direction;

    if (nextIndex < 0 || nextIndex >= monthOptions.length) return;

    const nextYearMonth = monthOptions[nextIndex];

    const firstDeparture =
      departures.find((item) => item.date.startsWith(nextYearMonth) && item.date >= today) ??
      null;

    setChosenMonth(nextYearMonth);
    setSelected(firstDeparture);
  };

  return (
    <div className="grid gap-8 xl:grid-cols-[1.55fr_0.85fr]">
      <section className="overflow-hidden rounded-[32px] border border-[#E8E0D4] bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-[#EEE7DD] px-5 py-6 md:px-8">
          <button
            type="button"
            onClick={() => moveMonth(-1)}
            disabled={monthIndex === 0}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 text-xl transition hover:border-[#C8A15A] hover:bg-[#FFF8ED] disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="이전 달"
          >
            ←
          </button>

          <div className="text-center">
            <p className="text-[11px] font-semibold tracking-[0.32em] text-[#B88A44] md:text-xs">
              DEPARTURE CALENDAR
            </p>
            <h3 className="mt-2 text-2xl font-bold md:text-3xl">
              {currentYear}년 {currentMonth}월
            </h3>
          </div>

          <button
            type="button"
            onClick={() => moveMonth(1)}
            disabled={monthIndex === monthOptions.length - 1}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-black/10 text-xl transition hover:border-[#C8A15A] hover:bg-[#FFF8ED] disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="다음 달"
          >
            →
          </button>
        </div>

        <div className="px-2 py-5 sm:px-3 md:px-4 md:py-8">
          <div className="mb-3 grid grid-cols-7 text-center text-[11px] font-bold tracking-[0.08em] text-black/40 sm:text-xs">
            {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(
              (weekday, index) => (
                <div
                  key={weekday}
                  className={
                    index === 0
                      ? "text-red-400"
                      : index === 6
                        ? "text-blue-400"
                        : ""
                  }
                >
                  {weekday}
                </div>
              ),
            )}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2 md:gap-2">
            {calendarCells.map((cell, index) => {
              if (cell.day === null) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="min-h-[80px] rounded-2xl sm:min-h-[108px] md:min-h-[132px]"
                  />
                );
              }

              const dayDepartures = cell.departures;

              if (dayDepartures.length === 0) {
                return (
                  <div
                    key={`day-${cell.day}`}
                    className="min-h-[80px] rounded-2xl border border-transparent bg-[#FAF8F4] p-2 text-black/25 sm:min-h-[108px] md:min-h-[132px] md:p-3"
                  >
                    <span className="text-sm font-semibold md:text-base">
                      {cell.day}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={`day-${cell.day}`}
                  className="min-h-[80px] rounded-2xl border border-[#E9E1D6] bg-white p-1.5 sm:min-h-[108px] md:min-h-[132px] md:p-2"
                >
                  <div className="mb-1 text-sm font-extrabold leading-none text-[#222] md:text-lg">
                    {cell.day}
                  </div>

                  <div className="space-y-1">
                    {dayDepartures.map((departure) => {
                      const completed = departure.date < today;
                      const isClosed = departure.status === "closed";
                      const isHot = departure.is_special;
                      const isSelected = selected?.id === departure.id;

                      return (
                        <button
                          key={departure.id}
                          type="button"
                          onClick={() => setSelected(departure)}
                          disabled={completed || isClosed}
                          className={[
                            "relative w-full rounded-xl border px-1.5 py-1.5 text-center transition-all md:px-2 md:py-2",
                            completed
                              ? "cursor-default border-slate-200 bg-slate-100"
                              : isSelected
                              ? "border-[#C8A15A] bg-[#FFF8ED] shadow-sm ring-1 ring-[#C8A15A]/30"
                              : "border-[#EEE7DD] bg-[#FAF8F4] hover:border-[#C8A15A] hover:bg-[#FFF8ED]",
                            !completed && isClosed ? "cursor-not-allowed opacity-50" : "",
                          ].join(" ")}
                        >
                          <div className={`truncate text-[9px] font-bold sm:text-[10px] md:text-xs ${completed ? "text-slate-500" : "text-[#A37A33]"}`}>
                            {departure.variant || departure.course}
                          </div>

                          <div className="mt-0.5 hidden text-[9px] font-semibold text-black/60 md:block">
                            {departure.price.toLocaleString()}원
                          </div>

                          <div className="mt-1 flex items-center justify-center gap-1">
                            {!completed && isHot && (
                              <span className="text-[8px] font-bold text-red-500 md:text-[9px]">
                                🔥 특가
                              </span>
                            )}

                            {completed ? (
                              <span className="break-keep text-[9px] font-bold text-slate-600 md:text-[10px]">
                                출발 완료
                              </span>
                            ) : isClosed ? (
                              <span className="text-[8px] font-bold text-black/40 md:text-[9px]">
                                마감
                              </span>
                            ) : (
                              <span
                                className={[
                                  "text-[9px] font-bold md:text-[10px]",
                                  departure.seats <= 5
                                    ? "text-red-500"
                                    : "text-emerald-700",
                                ].join(" ")}
                              >
                                잔여 {departure.seats}석
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap gap-4 rounded-2xl bg-[#FAF8F4] px-4 py-3 text-xs text-black/55">
            <span>● 예약가능</span>
            <span className="text-red-500">● 긴급특가</span>
            <span className="text-black/35">● 예약마감</span>
            <span className="text-slate-600">● 출발 완료</span>
          </div>
        </div>
      </section>

      <SelectedInfo departure={selected && selected.date >= today ? selected : null} productName={productName} />
    </div>
  );
}
