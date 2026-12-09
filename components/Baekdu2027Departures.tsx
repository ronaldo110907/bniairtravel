import { getBaekdu2027Departures } from "@/lib/baekdu-2027-public-departures";
import Baekdu2027DepartureTable from "./Baekdu2027DepartureTable";

export default async function Baekdu2027Departures() {
  const departures = await getBaekdu2027Departures();
  return <Baekdu2027DepartureTable departures={departures} />;
}
