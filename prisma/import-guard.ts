import crypto from "node:crypto";
import fs from "node:fs";
import type { PrismaClient } from "@prisma/client";

/**
 * Katalog importlarının "bir kez" çalışmasını sağlayan ortak yardımcılar.
 *
 * Şema değişikliği gerektirmemek için işaret AuditLog tablosunda tutulur:
 *   action = CATALOG_IMPORT, entity = CatalogPart, entityId = "<kaynak>:<parmak izi>"
 * Parmak izi veri dosyalarının içeriğinden üretilir; arşiv dosyaları değişirse
 * yeni sürüm bir kez daha (yalnızca eksik kayıtları ekleyerek) içe aktarılır.
 */
const MARKER_ACTION = "CATALOG_IMPORT";
const MARKER_ENTITY = "CatalogPart";

export interface ImportFlags {
  /** Aynı veri sürümü daha önce aktarıldıysa hiçbir şey yapma. */
  once: boolean;
  /** Mevcut katalog satırlarını arşivdeki değerlerle ez (varsayılan: kapalı). */
  overwrite: boolean;
  /** Bayrak olmayan konumsal argümanlar (örn. CSV yolu). */
  positional: string[];
}

export function parseImportFlags(
  argv: string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env
): ImportFlags {
  return {
    once: argv.includes("--once"),
    overwrite: argv.includes("--overwrite") || env.CATALOG_IMPORT_OVERWRITE === "true",
    positional: argv.filter((a) => !a.startsWith("--")),
  };
}

/** Dosya adları ve içeriklerinden kararlı (sıra bağımsız) SHA-256 parmak izi. */
export function fingerprintFiles(files: string[]): string {
  const hash = crypto.createHash("sha256");
  for (const file of [...files].sort()) {
    hash.update(file.replace(/\\/g, "/").split("/").pop() ?? file);
    hash.update("\0");
    hash.update(fs.readFileSync(file));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 32);
}

export async function isAlreadyImported(
  prisma: PrismaClient,
  source: string,
  fingerprint: string
): Promise<boolean> {
  const marker = await prisma.auditLog.findFirst({
    where: {
      action: MARKER_ACTION,
      entity: MARKER_ENTITY,
      entityId: `${source}:${fingerprint}`,
    },
    select: { id: true },
  });
  return marker !== null;
}

export async function markImported(
  prisma: PrismaClient,
  source: string,
  fingerprint: string,
  stats: Record<string, number | boolean>
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorEmail: "system@import",
      actorRole: "SYSTEM",
      action: MARKER_ACTION,
      entity: MARKER_ENTITY,
      entityId: `${source}:${fingerprint}`,
      after: stats,
    },
  });
}
