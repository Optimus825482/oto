import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/teklif",
        "/takip",
        "/tedarikci",
        "/giris",
        "/odeme",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
