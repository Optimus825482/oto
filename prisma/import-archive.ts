import { PrismaClient, PartCategory } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { normalizePartCode } from "../src/lib/vin";
import {
  fingerprintFiles,
  isAlreadyImported,
  markImported,
  parseImportFlags,
} from "./import-guard";

// Kullanım: npm run db:import-archive [-- --once] [-- --overwrite]
// Varsayılan davranış YALNIZCA EKLEME'dir: katalogda normalizedCode'u zaten bulunan
// satırlara dokunulmaz, böylece admin panelinden yapılan düzenlemeler ezilmez.
//   --once       Aynı arşiv sürümü daha önce aktarıldıysa hiçbir şey yapmaz
//                (konteyner açılışında kullanılır).
//   --overwrite  (veya CATALOG_IMPORT_OVERWRITE=true) mevcut satırları arşiv
//                değerleriyle günceller. Admin düzenlemelerini ezer; bilinçli kullanın.
const SOURCE = "archive-json";

const prisma = new PrismaClient();

interface ArchiveRow {
  oemCode: string;
  hwCode?: string;
  swCode?: string;
  crossRefCodes?: string[];
  category: PartCategory;
  brand: string;
  model: string;
  yearRange?: string;
  engineCode?: string;
  manufacturer: string;
  referencePrice?: number;
  isFeatured?: boolean;
}

async function main() {
  const cwdDataDir = path.resolve(process.cwd(), "prisma", "data");
  const dataDir = fs.existsSync(cwdDataDir)
    ? cwdDataDir
    : path.resolve(__dirname, "data");
  const jsonFiles = fs
    .readdirSync(dataDir)
    .filter((file) => file.toLowerCase().endsWith(".json"))
    .sort((a, b) => a.localeCompare(b));

  const flags = parseImportFlags();
  const fingerprint = fingerprintFiles(jsonFiles.map((file) => path.join(dataDir, file)));
  if (flags.once && (await isAlreadyImported(prisma, SOURCE, fingerprint))) {
    console.log(
      `OEM/ECU arşivi (sürüm ${fingerprint.slice(0, 12)}) daha önce aktarılmış; atlandı.`
    );
    return;
  }

  const rows: ArchiveRow[] = jsonFiles.flatMap((file) => {
    const filePath = path.join(dataDir, file);
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as ArchiveRow[];
    return Array.isArray(parsed) ? parsed : [];
  });

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  // Yalnızca-ekleme modunda mevcut kodlar tek sorguyla alınır.
  const knownCodes = new Set(
    (await prisma.catalogPart.findMany({ select: { normalizedCode: true } })).map(
      (p) => p.normalizedCode
    )
  );

  for (const row of rows) {
    const normalizedCode = normalizePartCode(row.oemCode);
    const crossRefs = Array.from(
      new Set([
        normalizedCode,
        ...(row.hwCode ? [normalizePartCode(row.hwCode)] : []),
        ...(row.crossRefCodes ?? []).map(normalizePartCode),
      ])
    ).filter(Boolean);

    if (!flags.overwrite && knownCodes.has(normalizedCode)) {
      skipped++;
      continue;
    }

    const existing = knownCodes.has(normalizedCode)
      ? await prisma.catalogPart.findFirst({ where: { normalizedCode } })
      : null;

    if (existing) {
      await prisma.catalogPart.update({
        where: { id: existing.id },
        data: {
          oemCode: row.oemCode,
          hwCode: row.hwCode ?? existing.hwCode,
          swCode: row.swCode ?? existing.swCode,
          crossRefCodes: Array.from(new Set([...existing.crossRefCodes, ...crossRefs])),
          category: row.category,
          brand: row.brand,
          model: row.model,
          yearRange: row.yearRange ?? existing.yearRange,
          engineCode: row.engineCode ?? existing.engineCode,
          manufacturer: row.manufacturer,
          referencePrice: row.referencePrice ?? existing.referencePrice,
          isFeatured: row.isFeatured ?? existing.isFeatured,
        },
      });
      updated++;
    } else {
      await prisma.catalogPart.create({
        data: {
          oemCode: row.oemCode,
          normalizedCode,
          hwCode: row.hwCode,
          swCode: row.swCode,
          crossRefCodes: crossRefs,
          category: row.category,
          brand: row.brand,
          model: row.model,
          yearRange: row.yearRange,
          engineCode: row.engineCode,
          manufacturer: row.manufacturer,
          referencePrice: row.referencePrice,
          isFeatured: row.isFeatured ?? false,
        },
      });
      knownCodes.add(normalizedCode);
      inserted++;
    }
  }

  await markImported(prisma, SOURCE, fingerprint, {
    files: jsonFiles.length,
    rows: rows.length,
    inserted,
    updated,
    skipped,
    overwrite: flags.overwrite,
  });

  const total = await prisma.catalogPart.count();
  console.log(
    `Gerçek OEM/ECU Arşivi (${jsonFiles.length} dosya, ${rows.length} kayıt) aktarıldı: ${inserted} yeni eklendi, ${updated} güncellendi, ${skipped} mevcut kayda dokunulmadı. Toplam katalog: ${total} parça.`
  );
}

main()
  .catch((err) => {
    console.error("Arşiv aktarım hatası:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
