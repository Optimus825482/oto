import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { resetMaintenanceCache } from "@/lib/maintenance";
import {
  CONTENT_KEYS,
  getSiteContent,
  type SiteContentKey,
} from "@/lib/site-content";

export const dynamic = "force-dynamic";

const MAX_LENGTH = 500;

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const content = await getSiteContent();
  return NextResponse.json({ content });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const contentInput =
    body && typeof body === "object"
      ? (body as { content?: unknown }).content
      : undefined;
  if (!contentInput || typeof contentInput !== "object" || Array.isArray(contentInput)) {
    return NextResponse.json(
      { error: "İçerik verisi `content` alanında nesne olarak gönderilmelidir." },
      { status: 400 }
    );
  }

  const entries = Object.entries(contentInput as Record<string, unknown>);
  if (entries.length === 0) {
    return NextResponse.json(
      { error: "Kaydedilecek içerik bulunamadı." },
      { status: 400 }
    );
  }

  const updates: { key: SiteContentKey; value: string }[] = [];
  for (const [key, rawValue] of entries) {
    if (!(CONTENT_KEYS as string[]).includes(key)) {
      return NextResponse.json(
        { error: `Geçersiz içerik anahtarı: ${key}` },
        { status: 400 }
      );
    }
    if (typeof rawValue !== "string") {
      return NextResponse.json(
        { error: `"${key}" için metin değeri bekleniyor.` },
        { status: 400 }
      );
    }
    const value = rawValue.trim();
    if (value.length > MAX_LENGTH) {
      return NextResponse.json(
        { error: `"${key}" en fazla ${MAX_LENGTH} karakter olabilir.` },
        { status: 400 }
      );
    }
    updates.push({ key: key as SiteContentKey, value });
  }

  await prisma.$transaction(
    updates.map(({ key, value }) =>
      prisma.siteContent.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      })
    )
  );

  resetMaintenanceCache();
  const maintenanceUpdate = updates.find((u) => u.key === "maintenance.enabled");
  if (maintenanceUpdate) {
    await recordAudit({
      actor: auth.user,
      action: "MAINTENANCE_MODE",
      entity: "SiteContent",
      entityId: "maintenance.enabled",
      after: { enabled: maintenanceUpdate.value !== "0" },
      request: req,
    });
  }

  const content = await getSiteContent();
  return NextResponse.json({ content });
}
