"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const destinations = [
  {
    title: "장가계 2027",
    subtitle: "DISCOVER CHINA",
    period: "2027.03.02 ~ 2027.06.27",
    description: "자연이 선물한 가장 아름다운 절경 속으로 당신을 초대합니다.",
    image: "/images/zhangjiajie/cover.jpg",
    href: "/zhangjiajie-2027",
  },
  {
    title: "백두산 2027",
    subtitle: "DISCOVER CHINA",
    period: "2027.06 ~ 2027.10 출발 예정 · 상품가 미정",
    description: "천지를 마주하는 세 가지 여행. 3박4일과 두 가지 4박5일 코스.",
    image: "/images/baekdu/cover.jpg",
    href: "/baekdu-2027",
  },
  {
    title: "푸꾸옥",
    subtitle: "PHU QUOC · VIETNAM",
    period: "2026~2027 동계 전세기 미운항",
    description:
      "2026년 12월부터 2027년 2월까지 예정되었던 청주공항 출발 푸꾸옥 전세기는 운항하지 않습니다. 관심과 성원을 보내주신 고객 여러분께 감사드립니다.",
    image:
      "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/destinations/phuquoc/phuquoc1.jpg",
    href: "/phuquoc",
  },
  {
    title: "계림",
    subtitle: "DISCOVER CHINA",
    period: "2026.10.29 ~ 2027.12.03",
    description:
      "한 폭의 산수화 같은 계림과 양삭, 그리고 색다른 천저우의 매력을 만나는 특별한 여행.",
    image:
      "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/destinations/guilin/guilin-hero.png",
    href: "/guilin",
  },
  {
    title: "샤먼",
    subtitle: "DISCOVER CHINA",
    period: "2026.12.03 ~ 2027.03.25",
    description:
      "한겨울에 만나는 따뜻한 도시. 아름다운 해변과 이국적인 풍경, 여유로운 골프까지 샤먼에서 만나보세요.",
    image:
      "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/gallery/destinations/xiamen/hero.png",
    href: "/xiamen",
  },
  {
    title: "말레이시아 골프",
    subtitle: "DISCOVER MALAYSIA",
    period: "상시 문의",
    description:
      "품격 있는 라운딩과 여유로운 휴식을 함께 즐기는 말레이시아 VVIP 골프 여행.",
    image:
      "https://eqzrecpphisfqqqvsmjq.supabase.co/storage/v1/object/public/gallery/poster/malaysia.jpg",
    href: "/malaysia",
  },
  {
    title: "상해",
    subtitle: "DISCOVER CHINA",
    period: "2026.08.09 ~ 2026.10.20",
    description: "과거와 미래가 공존하는 도시.",
    image: "/images/shanghai/cover.jpg",
    href: "/shanghai",
  },
];

export default function Discover() {
  const [displayDestinations, setDisplayDestinations] =
    useState(destinations);

  useEffect(() => {
    let active = true;

    async function loadProductSort() {
      const { data, error } = await supabase
        .from("products")
        .select("slug, sort");

      if (error) {
        console.error("상품 정렬순서 조회 오류:", error);
        return;
      }

      const sortMap = new Map<string, number>();

      for (const product of data ?? []) {
        if (product.sort == null) continue;

        const sort = Number(product.sort);

        if (Number.isFinite(sort)) {
          sortMap.set(product.slug, sort);
        }
      }

      const sorted = [...destinations].sort((a, b) => {
        const sortA =
          sortMap.get(a.href.replace(/^\//, "")) ??
          Number.MAX_SAFE_INTEGER;

        const sortB =
          sortMap.get(b.href.replace(/^\//, "")) ??
          Number.MAX_SAFE_INTEGER;

        return sortA - sortB;
      });

      if (active) {
        setDisplayDestinations(sorted);
      }
    }

    loadProductSort();

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="bg-white py-32">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mb-24 text-center">
          <p className="tracking-[8px] uppercase text-yellow-600">
            Discover World
          </p>
          <h2 className="mt-5 text-5xl font-black">
            여행은 항상 우리를 설레게 합니다.
          </h2>
          <p className="mt-6 text-lg text-gray-500">
            청주공항 출발로 만나는 새로운 여행!!
            <br />
            장가계, 백두산, 상해, 푸꾸옥, 계림등 다양한 여행지를 만나보세요.
          </p>
        </div>

        {displayDestinations.map((item, index) => (
          <div
            key={item.title}
            className={`mb-32 grid items-center gap-14 lg:grid-cols-2 ${
              index % 2 ? "lg:[&>*:first-child]:order-2" : ""
            }`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92 }}
              whileInView={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7 }}
              viewport={{ once: true }}
              className="overflow-hidden rounded-3xl shadow-2xl"
            >
              <Image
                src={item.image}
                alt={item.title}
                width={900}
                height={650}
                className="h-[500px] w-full object-cover transition duration-700 hover:scale-105"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              viewport={{ once: true }}
            >
              <p className="tracking-[6px] uppercase text-yellow-600">
                {item.subtitle}
              </p>

              <h3 className="mt-5 text-5xl font-black">{item.title}</h3>

              <p className="mt-8 text-xl leading-9 text-gray-600">
                {item.description}
              </p>

              <p className="mt-3 text-lg font-semibold text-yellow-600">
                {item.period}
              </p>

              <a
                href={item.href}
                className="mt-10 inline-flex rounded-full bg-black px-8 py-4 font-semibold text-white transition hover:bg-yellow-600"
              >
                {item.href === "/phuquoc"
                  ? "운항 안내 확인 →"
                  : "자세히 보기 →"}
              </a>
            </motion.div>
          </div>
        ))}
      </div>
    </section>
  );
}
