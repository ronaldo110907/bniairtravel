import itineraries from "./baekdu-2027-itineraries.json";
export { flightInfo, mealBaseUrl, mealImages } from "./baekdu";

export const baekdu2027Courses = [
  { key: "standard3", label: "3박4일 · 서파·북파", course: "3박4일", variant: "서파·북파", itinerary: itineraries[0] },
  { key: "standard4", label: "4박5일 · 서파·북파", course: "4박5일", variant: "서파·북파", itinerary: itineraries[1] },
  { key: "south4", label: "4박5일 · 남파·서파·북파", course: "4박5일", variant: "남파·서파·북파", itinerary: itineraries[2] },
];

const dates = {
  "3박4일": { 6: [5,12,19,26], 7: [1,3,8,10,15,17,22,24,29,31], 8: [5,7,12,14,19,21,26,28], 9: [4,11,18,25], 10: [2,9,16,23] },
  "4박5일": { 6: [1,8,15,22,29], 7: [4,6,11,13,18,20,25,27], 8: [1,3,8,10,15,17,22,24,29,31], 9: [7,14,21,28], 10: [5,12,19,26] },
};
export const baekdu2027Dates = Object.entries(dates).flatMap(([course, months]) =>
  Object.entries(months).flatMap(([month, days]) => days.map(day => ({
    date: `2027-${month.padStart(2, "0")}-${String(day).padStart(2, "0")}`, course,
  }))),
).sort((a,b) => a.date.localeCompare(b.date));

export const baekdu2027Hotels = [
  { id: 1, name: "이도백하 파라다이스호텔", grade: "준5성", image: "", desc: "기본 코스 1·2일차, 남파 포함 코스 3일차 예정 호텔" },
  { id: 2, name: "연길 국제호텔", grade: "5성", image: "guoji.jpg", roomImage: "guojiroom.jpg", desc: "연길 시내 숙박 시 이용 예정인 호텔" },
  { id: 3, name: "송강하 란호텔", grade: "준5성", image: "", desc: "남파 포함 코스 1·2일차 예정 호텔" },
];

export function courseHotels(key: string) {
  const base = "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/hotel/baekdu/";
  return baekdu2027Hotels.filter(h => h.id !== 3 || key === "south4").map(h => ({
    ...h, image: h.image && base + h.image, roomImage: h.roomImage && base + h.roomImage,
  }));
}

export const baekdu2027Notice = "출발일·상품가·잔여석은 출발일 달력에서 확인해 주세요. 항공편과 세부 일정은 변경될 수 있습니다.";
export const baekdu2027Document = "/files/baekdu-2027.hwpx";
export const includes = [
  "왕복항공료(TAX·유류할증료 포함), 호텔 2인 1실, 전 일정 식사 및 관광지 입장료",
  "여행자보험, 전용차량, 기사·가이드 팁",
  "현지 특식 및 발·전신마사지 90분 (마사지 매너팁 별도)",
  "노팁·노옵션 상품 (쇼핑센터 2곳 및 농산물 매장 방문)",
].map((text, index) => ({ id: index + 1, text }));
export function courseExcludes(key?: string) {
  return [
    "개인경비 및 매너팁",
    ...(!key || key === "standard3" ? ["독실료 3박/1인 · 6·9월 $90 / 7·8월 $140"] : []),
    ...(key !== "standard3" ? ["독실료 4박/1인 · 6·9월 $120 / 7·8월 $180"] : []),
    ...(key !== "south4" ? ["10월 독실료 별도 문의"] : []),
  ].map((text, index) => ({ id: index + 1, text }));
}
export const excludes = courseExcludes();

export const shopping = [
  { id: 1, title: "라텍스", image: "/images/shopping/latex.jpg", desc: "라텍스 침구 및 생활용품을 둘러보는 매장입니다." },
  { id: 2, title: "콜라겐", desc: "콜라겐 관련 제품을 소개하는 매장입니다." },
  { id: 3, title: "침향", image: "/images/shopping/qimhyang.jpg", desc: "침향 제품을 소개하는 매장입니다." },
  { id: 4, title: "차", image: "/images/shopping/tea.jpg", desc: "중국 전통차를 둘러보는 매장입니다." },
  { id: 5, title: "한약", desc: "현지 한약 관련 제품을 소개하는 매장입니다." },
  { id: 6, title: "동충하초", desc: "동충하초 관련 제품을 소개하는 매장입니다." },
];
