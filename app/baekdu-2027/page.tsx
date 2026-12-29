import type { Metadata } from "next";
import Link from "next/link";
import ProductHero from "@/components/ProductHero";
import ItineraryEmailButton from "@/components/ItineraryEmailButton";
import { notFound } from "next/navigation";
import BaekduSeasonLinks from "@/components/BaekduSeasonLinks";
import Baekdu2027Departures from "@/components/Baekdu2027Departures";
import Timeline from "@/components/Timeline";
import IncludedCard from "@/components/IncludedCard";
import CancellationSection from "@/components/sections/CancellationSection";
import ShoppingSection from "@/components/sections/ShoppingSection";
import FAQSection from "@/components/sections/FAQSection";
import PreparationSection from "@/components/sections/PreparationSection";
import HotelCard from "@/components/HotelCard";
import GallerySlider from "@/components/GallerySlider";
import CTASection from "@/components/CTASection";
import MobileBookingButton from "@/components/MobileBookingButton";
import StickyBookingBar from "@/components/StickyBookingBar";
import PriceCard from "@/components/PriceCard";
import { faqs } from "@/data/baekdu";
import { supabase } from "@/lib/supabase";
import { baekdu2027Hotels, baekdu2027Courses, baekdu2027Document, baekdu2027Notice, flightInfo, mealBaseUrl, mealImages, includes, excludes, shopping } from "@/data/baekdu-2027";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "2027 청주공항 출발 백두산 직항 전세기 여행 | BNI AIR TRAVEL",

  description:
    "2027년 6월 1일부터 10월 30일까지 청주공항 출발 이스타항공 백두산 전세기 여행. 연길 직항, 3박4일·4박5일, 북파·서파·남파 3가지 코스의 상세 일정과 출발일별 좌석현황을 확인하세요.",

  alternates: {
    canonical: "https://www.cjjbni.com/baekdu-2027",
  },

  openGraph: {
    title: "2027 청주공항 출발 백두산 직항 여행",
    description:
      "이스타항공 전세기 · 연길 직항 · 3박4일·4박5일 · 북파·서파·남파 3가지 코스",
    url: "https://www.cjjbni.com/baekdu-2027",
    siteName: "BNI AIR TRAVEL",
    locale: "ko_KR",
    type: "website",
    images: [
      {
        url: "/images/baekdu/cover.jpg",
        alt: "청주공항 출발 백두산 여행",
      },
    ],
  },
};

const travelSchema = {
  "@context": "https://schema.org",
  "@type": "TouristTrip",
  name: "2027 청주공항 출발 백두산 직항 전세기 여행",
  description:
    "이스타항공 연길 직항 전세기를 이용하는 백두산 여행. 2027년 6월 1일부터 10월 30일까지 운항하며, 3박4일 및 4박5일 북파·서파·남파 3가지 코스를 운영합니다.",
  url: "https://www.cjjbni.com/baekdu-2027",
  image: "https://www.cjjbni.com/images/baekdu/cover.jpg",
  touristType: "패키지 해외여행",
  provider: {
    "@type": "TravelAgency",
    name: "BNI AIR TRAVEL",
    url: "https://www.cjjbni.com",
  },
  itinerary: {
    "@type": "Place",
    name: "중국 백두산",
  },
  tripOrigin: {
    "@type": "Airport",
    name: "청주국제공항",
    iataCode: "CJJ",
  },
};
export default async function Baekdu2027Page() {
  const { data: galleryProduct } = await supabase.from("products").select("id,title").eq("slug", "baekdu").single();
  const { data: product } = await supabase.from("products").select("*").eq("slug", "baekdu-2027").eq("is_visible", true).single();
  if (!product) notFound();
  return <>
    <main className="bg-[#f7f3ec] pb-24 text-slate-900 lg:pb-0">
      <script
  type="application/ld+json"
  dangerouslySetInnerHTML={{
    __html: JSON.stringify(travelSchema),
  }}
/>

<BaekduSeasonLinks year={2027} />
<ProductHero product={product} />
      <StickyBookingBar
  product="백두산 2027"
  departure="청주공항"
  price="출발일 확인"
  pdfFile="/files/baekdu-2027.pdf"
  hwpFile={baekdu2027Document}
  seatStatusUrl="https://docs.google.com/spreadsheets/d/1BfAxFSeHggt_YB98cl_4VW2xpwsPdMnW37km74cq28I/edit?gid=0#gid=0"
/>
      <div className="mx-auto mt-10 max-w-6xl px-4"><ItineraryEmailButton product="baekdu-2027" /></div>
      <Baekdu2027Departures />
      {Number(product.price_from) > 0 && <PriceCard product={product} />}
      <img src="https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/destinations/baekdu/baekdumap.PNG" alt="백두산 관광지도" className="mx-auto my-12 w-full max-w-6xl rounded-[36px] px-4" />
      <div className="mx-auto max-w-6xl px-4">
        <p className="rounded-xl bg-white p-5 text-sm leading-7">
          청주공항 미팅 08:50 · {flightInfo.outbound.flight} {flightInfo.outbound.from} {flightInfo.outbound.departure} → {flightInfo.outbound.to} {flightInfo.outbound.arrival}
          <br />
          {flightInfo.inbound.flight} {flightInfo.inbound.from} {flightInfo.inbound.departure} → {flightInfo.inbound.to} {flightInfo.inbound.arrival} (현지시간 기준)
        </p>
        <Timeline customTabs={baekdu2027Courses} description="3박4일과 두 가지 4박5일 코스를 선택해 상세 일정을 확인하세요." mealBaseUrl={mealBaseUrl} mealImages={mealImages} flightInfo={flightInfo} />
      </div>
      {galleryProduct && <GallerySlider product={galleryProduct} />}
      <HotelCard title="백두산 예정 호텔" description="코스별 일정표에 기재된 호텔 또는 동급으로 진행됩니다."
        baseUrl="https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/hotel/baekdu/"
        hotels={baekdu2027Hotels} />
      <IncludedCard includes={includes} excludes={excludes} />
      <CancellationSection />
      <div className="px-4"><ShoppingSection shopping={shopping} noticeText="전 코스 쇼핑센터 2곳과 농산물 매장을 방문합니다. 위 쇼핑센터 중 일정에 따라 방문하며, 구매는 고객님의 자율적인 선택입니다." /></div>
      <FAQSection faqs={faqs} />
      <PreparationSection />
      <section className="mx-auto max-w-6xl px-6 pb-14 text-sm leading-8">
        <h2 className="mb-4 text-2xl font-bold">예약 전 확인사항</h2>
        <p>최소 출발 8명 · 연합 패키지 기준 · 단독행사 및 노쇼핑은 별도 문의</p>
        <p>쇼핑: 전 코스 2곳+농산물 (라텍스·콜라겐·침향·차·한약·동충하초 중)</p>
        <p>예약 후 3일 이내에 1인당 예약금 20만원을 입금하시면 예약이 확정됩니다. 전세기 특별약관이 적용됩니다.</p>
        <p>위탁수하물 15kg 1개 · 출발일 기준 여권 유효기간 6개월 이상</p>
        <p>호텔은 일정별 명시 호텔 또는 동급이며, 현지 사정으로 변경될 수 있습니다.</p>
        <p>{baekdu2027Notice}</p>
        <Link href="/partner/baekdu-2027" className="mt-6 inline-block rounded-xl bg-slate-900 px-6 py-3 font-bold text-white">여행사 파트너 판매자료 보기 →</Link>
      </section>
      <CTASection title={"2027 백두산,\n지금 문의해보세요."} description={"3박4일과 두 가지 4박5일 코스를 안내해드립니다.\n출발일·가격·잔여석은 달력에서 확인하세요."} buttonHref="/reservation?product=백두산%202027" />
      <MobileBookingButton product="백두산 2027" />
    </main>
  </>;
}
