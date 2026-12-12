import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: `${BASE_URL}/`, lastModified, changeFrequency: "daily", priority: 1 },
    { url: `${BASE_URL}/takip`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    {
      url: `${BASE_URL}/tedarikci-basvuru`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/b2b-bayi`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    { url: `${BASE_URL}/giris`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}
