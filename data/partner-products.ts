export type PartnerProduct = {
  slug: string;
  title: string;
  subtitle: string;
  period: string;
  image: string;
  href: string;
};

export const partnerProducts: PartnerProduct[] = [
  {
    slug: "baekdu-2027",
    title: "백두산 2027",
    subtitle: "청주공항 출발 · 이스타항공 · 3가지 코스",
    period: "2027.06 ~ 2027.10 출발 예정 · 상품가 미정",
    image: "/images/baekdu/cover.jpg",
    href: "/baekdu-2027",
  },
  {
    slug: "zhangjiajie-2027",
    title: "장가계 2027",
    subtitle: "청주공항 출발 · 이스타항공 전세기",
    period: "2027.03.02 ~ 2027.06.27",
    image: "/images/zhangjiajie/cover.jpg",
    href: "/zhangjiajie-2027",
  },
  {
    slug: "xiamen",
    title: "샤먼(하문)",
    subtitle: "청주공항 출발 · 관광 및 골프",
    period: "2026.12.03 ~ 2027.03.25",
    image:
      "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/destinations/xiamen/hero.png",
    href: "/xiamen",
  },
];
