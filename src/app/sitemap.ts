import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const lastModified = new Date();

  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: "daily", priority: 1 },
    {
      url: `${baseUrl}/tedarikci-basvuru`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...["kvkk", "gizlilik", "mesafeli-satis", "iade-kosullari", "cerez"].map(
      (path) => ({
        url: `${baseUrl}/${path}`,
        lastModified,
        changeFrequency: "yearly" as const,
        priority: 0.3,
      })
    ),
  ];
}
