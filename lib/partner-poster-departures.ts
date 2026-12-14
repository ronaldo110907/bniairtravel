type PosterDepartures = {
  departure_ids?: string[] | null;
  departure_id?: string | null;
};

// null means an older poster; [] explicitly disables automatic seat visibility.
export function posterDepartureIds(poster: PosterDepartures): string[] {
  return [...new Set(poster.departure_ids ?? (poster.departure_id ? [poster.departure_id] : []))];
}

export async function hasAvailablePosterDeparture(
  ids: string[],
  check: (id: string) => Promise<boolean>
): Promise<boolean> {
  if (!ids.length) return true;
  // One failed/missing date must not hide another verified available date.
  const results = await Promise.allSettled(ids.map(check));
  return results.some(result => result.status === "fulfilled" && result.value);
}
