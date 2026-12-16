import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://www.cjjbni.com";

  const products = [
    "/zhangjiajie-2027",
    "/baekdu-2027",
    "/guilin",
    "/xiamen",
    "/malaysia",
  ];

  return [
    {
      url: baseUrl,
      changeFrequency: "daily",
      priority: 1.0,
    },
    ...products.map((path) => ({
      url: `${baseUrl}${path}`,
      changeFrequency: "daily" as const,
      priority: 0.9,
    })),
  ];
}