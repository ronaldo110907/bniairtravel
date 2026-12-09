import itineraries from "./baekdu-2027-itineraries.json";
export { flightInfo, mealBaseUrl, mealImages } from "./baekdu";

export const baekdu2027Courses = [
  { key: "standard3", label: "3박4일 · 서파·북파", course: "3박4일", variant: "서파·북파", weekday: 6, itinerary: itineraries[0] },
  { key: "standard4", label: "4박5일 · 서파·북파", course: "4박5일", variant: "서파·북파", weekday: 2, itinerary: itineraries[1] },
  { key: "south4", label: "4박5일 · 남파·서파·북파", course: "4박5일", variant: "남파·서파·북파", weekday: 2, itinerary: itineraries[2] },
];

// Source: 2027 백두산 HWPX; 8/17 confirmed by the operator. Do not infer extra departures.
const dates = {
  "3박4일": { 6: [5,12,19,26], 7: [3,10,17,24,31], 8: [7,14,21,28], 9: [4,11,18,25], 10: [2,9,16,23] },
  "4박5일": { 6: [1,8,15,22,29], 7: [6,13,20,27], 8: [3,10,17,24,31], 9: [7,14,21,28], 10: [5,12,19] },
};
export const baekdu2027Dates = Object.entries(dates).flatMap(([course, months]) =>
  Object.entries(months).flatMap(([month, days]) => days.map(day => ({
    date: `2027-${month.padStart(2, "0")}-${String(day).padStart(2, "0")}`, course,
  }))),
).sort((a,b) => a.date.localeCompare(b.date));

export const baekdu2027Notice = "출발일·상품가·잔여석은 출발일 달력에서 확인해 주세요. 항공편과 세부 일정은 변경될 수 있습니다.";
export const baekdu2027Document = "/files/baekdu-2027.hwpx";
export const includes = [
  "왕복항공료(TAX·유류할증료 포함), 호텔 2인 1실, 전 일정 식사 및 관광지 입장료",
  "여행자보험, 리무진버스, 기사·가이드 팁",
  "특식 및 발·전신마사지 90분 (마사지 매너팁 별도)",
  "4박5일 서파·북파 코스: 백두산 5D 체험 포함",
].map((text, index) => ({ id: index + 1, text }));
export const excludes = ["개인경비 및 매너팁", "독실 사용료: 별도 문의"].map((text, index) => ({ id: index + 1, text }));

export const shopping = [
  { id: 1, title: "라텍스", image: "/images/shopping/latex.jpg", desc: "라텍스 침구 및 생활용품을 둘러보는 매장입니다." },
  { id: 2, title: "콜라겐", desc: "콜라겐 관련 제품을 소개하는 매장입니다." },
  { id: 3, title: "침향", image: "/images/shopping/qimhyang.jpg", desc: "침향 제품을 소개하는 매장입니다." },
  { id: 4, title: "차", image: "/images/shopping/tea.jpg", desc: "중국 전통차를 둘러보는 매장입니다." },
  { id: 5, title: "한약", desc: "현지 한약 관련 제품을 소개하는 매장입니다." },
  { id: 6, title: "동충하초", desc: "동충하초 관련 제품을 소개하는 매장입니다." },
];
