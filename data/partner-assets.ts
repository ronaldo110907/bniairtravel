import {
  hotels,
  mealBaseUrl,
  mealImages,
  itinerary3N4D,
  itinerary4N5D,
  flightInfo,
  includes,
  excludes,
} from "@/data/zhangjiajie-2027";
import {
  publicProductTabs as xiamenProductTabs,
  xiamenHotels,
  guanzhishanHotels,
  wuyishanHotels,
  golfImageMap,
  mealBaseUrl as xiamenMealBaseUrl,
  mealImages as xiamenMealImages,
  flightInfo as xiamenFlightInfo,
  itineraryPremium3N5D,
  itineraryGuanzhishan4N6D,
  itineraryWuyishan4N6D,
  itineraryGolf3N5D,
  itineraryGolf4N6D,
  includesPremium3,
  excludesPremium3,
  includesGuanzhishan4,
  excludesGuanzhishan4,
  includesWuyishan4,
  excludesWuyishan4,
  includesGolf3,
  excludesGolf3,
  includesGolf4,
  excludesGolf4,
} from "@/data/xiamen";


const storageBaseUrl =
  "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery";

export type PartnerAsset = {
  title: string;
  src: string;
  description?: string;
  previewHref?: string;
};

export const baekdu2027Assets = {
  slug: "baekdu-2027",

  documents: [
    {
      title: "홍보 포스터",
      src: `${storageBaseUrl}/poster/baekdu2027.png`,
      description: "PNG 원본 이미지",
    },
    {
      title: "한글 일정표",
      src: "/files/baekdu-2027.hwpx",
      description: "3박4일 · 4박5일 기본 · 4박5일 남파 포함 / 거래처 편집용",
      previewHref: "/baekdu-2027#travel-itinerary",
    },
    {
      title: "백두산 관광지도",
      src: `${storageBaseUrl}/gallery/destinations/baekdu/baekdumap.PNG`,
      description: "PNG 원본 이미지",
    },
  ] satisfies PartnerAsset[],
  hotels: [
    { title: "금수학호텔", src: `${storageBaseUrl}/gallery/hotel/baekdu/jinshuha.JPG`, grade: "준5성", description: "이도백하 · 온천 이용 시 수영복 지참 / 또는 동급" },
    { title: "연길 국제호텔", src: `${storageBaseUrl}/gallery/hotel/baekdu/guoji.jpg`, grade: "", description: "연길 · 일정표 기준 호텔 또는 동급" },
  ],
  hotelRooms: [
    { title: "금수학호텔 객실", src: `${storageBaseUrl}/gallery/hotel/baekdu/jinshuharoom.JPG` },
    { title: "연길 국제호텔 객실", src: `${storageBaseUrl}/gallery/hotel/baekdu/guojiroom.jpg` },
  ],
  meals: [
    ["냉면+꿔바로우", "nangmeyon.png"],
    ["소불고기전골", "beefjungol.png"],
    ["삼겹살 무제한", "samgyeopsal.png"],
    ["양꼬치 무제한", "yangggoqi.png"],
    ["현지식", "local.png"],
  ].map(([title, file]) => ({ title, src: `${storageBaseUrl}/gallery/meals/baekdu/${file}` })),
};

export const zhangjiajie2027Assets = {
  slug: "zhangjiajie-2027",

  documents: [
    {
      title: "홍보 포스터",
      src: `${storageBaseUrl}/poster/zhangjiajie2027.png`,
      description: "PNG 원본 이미지",
    },
    {
      title: "PDF 일정표",
      src: "/files/zhangjiajie-2027.pdf",
      description: "고객 발송용",
    },
    {
      title: "한글 일정표",
      src: "/files/zhangjiajie-2027.hwp",
      description: "거래처 편집용",
    },
    {
      title: "장가계 관광지도",
      src: `${storageBaseUrl}/gallery/destinations/zhangjiajie/zhangjiajiemap.JPG`,
      description: "JPG 원본 이미지",
    },
  ] satisfies PartnerAsset[],

  hotels: hotels.map((hotel) => ({
    title: hotel.name,
    src: `${storageBaseUrl}/gallery/hotel/zhangjiajie/${hotel.image}`,
    description: hotel.desc,
    grade: hotel.grade,
  })),

    meals: Array.from(
    new Set(
      [...itinerary3N4D, ...itinerary4N5D].flatMap((day) =>
        Object.values(day.meals)
      )
    )
  )
    .filter((title) => Boolean(mealImages[title]))
    .map((title) => ({
      title,
      src: `${mealBaseUrl}${mealImages[title]}`,
    })),

  itinerary3N4D,
  itinerary4N5D,
  flightInfo,
  includes,
  excludes,

  seatStatusUrl:
    "https://docs.google.com/spreadsheets/d/1eaDSwD9IxjuOQkqQxc-Ow2XgUrFcxcDMyy0HfC1wrJo/edit",
};

const xiamenItineraries = [
  {
    id: "premium3",
    title: "고품격 3박5일",
    itinerary: itineraryPremium3N5D,
    includes: includesPremium3,
    excludes: excludesPremium3,
  },
  {
    id: "guanzhishan4",
    title: "고품격관지산 4박6일",
    itinerary: itineraryGuanzhishan4N6D,
    includes: includesGuanzhishan4,
    excludes: excludesGuanzhishan4,
  },
  {
    id: "wuyishan4",
    title: "고품격무이산 4박6일",
    itinerary: itineraryWuyishan4N6D,
    includes: includesWuyishan4,
    excludes: excludesWuyishan4,
  },
  {
    id: "golf3",
    title: "골프 3박5일",
    itinerary: itineraryGolf3N5D,
    includes: includesGolf3,
    excludes: excludesGolf3,
  },
  {
    id: "golf4",
    title: "골프 4박6일",
    itinerary: itineraryGolf4N6D,
    includes: includesGolf4,
    excludes: excludesGolf4,
  },
];

const allXiamenHotels = Array.from(
  new Map(
    [
      ...xiamenHotels,
      ...guanzhishanHotels,
      ...wuyishanHotels,
    ].map((hotel) => [hotel.id, hotel])
  ).values()
);

export const xiamenAssets = {
  slug: "xiamen",

  documents: [
  {
    title: "홍보 포스터",
    src: `${storageBaseUrl}/poster/xiamen.png`,
    description: "PNG 원본 이미지",
  },
  {
    title: "PDF 일정표",
    src: "/files/xiamen.pdf",
    description: "고객 발송용",
  },
  {
    title: "한글 일정표",
    src: "/files/xiamen.hwp",
    description: "거래처 편집용",
  },
] satisfies PartnerAsset[],

  hotels: allXiamenHotels.map((hotel) => ({
    title: hotel.name,
    src: hotel.image,
    description: hotel.desc,
    grade: hotel.grade,
  })),

  hotelRooms: allXiamenHotels.map((hotel) => ({
    title: `${hotel.name} 객실`,
    src: hotel.roomImage,
  })),

  golfCourses: Object.entries(golfImageMap).flatMap(
    ([title, golf]) => [
      ...(golf.courseGuide
        ? [
            {
              title: `${title} 코스 안내`,
              src: golf.courseGuide,
            },
          ]
        : []),
      ...(golf.photos ?? []).map((src, index) => ({
        title: `${title} 사진 ${index + 1}`,
        src,
      })),
    ]
  ),

  meals: Array.from(
    new Set(
      xiamenItineraries.flatMap((product) =>
        product.itinerary.flatMap((day) =>
          Object.values(day.meals ?? {})
        )
      )
    )
  )
    .filter((title) => Boolean(xiamenMealImages[title]))
    .map((title) => ({
      title,
      src: `${xiamenMealBaseUrl}${xiamenMealImages[title]}`,
    })),

  productTabs: xiamenProductTabs,
  itineraries: xiamenItineraries,
  flightInfo: xiamenFlightInfo,

  seatStatusUrl: "",
};
