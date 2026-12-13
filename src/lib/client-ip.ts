/**
 * İstemci IP'si (rate limit için). x-forwarded-for'un İLK değeri istemci
 * tarafından uydurulabilir; bu yüzden önce ters proxy'nin (nginx/Vercel)
 * kendisinin yazdığı x-real-ip, yoksa x-forwarded-for zincirinde güvenilir
 * proxy sayısı kadar sondan geri gidilerek bulunan değer kullanılır.
 * TRUSTED_PROXY_HOPS: önümüzdeki proxy sayısı (varsayılan 1).
 */
export function getTrustedClientIp(req: Request): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 100);
  const chain = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (chain.length === 0) return "local";
  const hops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS) || 1);
  return chain[Math.max(0, chain.length - hops)].slice(0, 100);
}
