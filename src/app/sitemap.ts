import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: `${BASE_URL}/`, lastModified, changeFrequency: "daily", priority: 1 },
    {
      url: `${BASE_URL}/tedarikci-basvuru`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...["kvkk", "gizlilik", "mesafeli-satis", "iade-kosullari", "cerez"].map(
      (path) => ({
        url: `${BASE_URL}/${path}`,
        lastModified,
        changeFrequency: "yearly" as const,
        priority: 0.3,
      })
    ),
  ];
}
