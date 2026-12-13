import { PrismaClient, PartCategory } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import {
  fingerprintFiles,
  isAlreadyImported,
  markImported,
  parseImportFlags,
} from "./import-guard";

// Kullanım: npm run db:import-beyin [csv-yolu] [-- --once]
// --once: aynı CSV sürümü daha önce aktarıldıysa hiçbir şey yapmaz (konteyner açılışı).
// Yedek arşiv: yenn araştırmasından (ETKA + BMW EPC) süzülmüş ECU/modül kayıtları.
// Mevcut (elle hazırlanmış) kayıtların üzerine yazmaz; yalnızca yeni normalizedCode ekler.
const prisma = new PrismaClient();
const SOURCE = "beyin-csv";

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const head = lines[0].split(";");
  return lines.slice(1).map((l) => {
    const cells: string[] = [];
    let cur = "", q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === ";" && !q) { cells.push(cur); cur = ""; }
      else cur += ch;
    }
    cells.push(cur);
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ""]));
  });
}

async function main() {
  const flags = parseImportFlags();
  const file = flags.positional[0] ?? path.resolve(process.cwd(), "prisma/data/yenn/beyin-katalog.csv");
  const fingerprint = fingerprintFiles([file]);
  if (flags.once && (await isAlreadyImported(prisma, SOURCE, fingerprint))) {
    console.log(`Beyin kataloğu CSV (sürüm ${fingerprint.slice(0, 12)}) daha önce aktarılmış; atlandı.`);
    return;
  }
  const rows = parseCsv(fs.readFileSync(file, "utf-8"));
  const existing = new Set(
    (await prisma.catalogPart.findMany({ select: { normalizedCode: true } })).map((p) => p.normalizedCode)
  );
  const valid = new Set(Object.values(PartCategory));
  const data = rows
    .filter((r) => r.normalizedCode && !existing.has(r.normalizedCode))
    .map((r) => ({
      oemCode: r.oemCode,
      normalizedCode: r.normalizedCode,
      crossRefCodes: [r.normalizedCode],
      category: (valid.has(r.category as PartCategory) ? r.category : "OTHER") as PartCategory,
      brand: r.brand,
      model: `${r.partName} — ${r.model}`.slice(0, 300),
      yearRange: r.yearRange || null,
      engineCode: r.engineCode || null,
      manufacturer: r.manufacturer || r.brand,
      condition: "İkinci El — Test Garantili",
      isFeatured: false,
    }));
  let inserted = 0;
  for (let i = 0; i < data.length; i += 1000) {
    inserted += (await prisma.catalogPart.createMany({ data: data.slice(i, i + 1000) })).count;
  }
  await markImported(prisma, SOURCE, fingerprint, {
    rows: rows.length,
    inserted,
    skipped: rows.length - data.length,
  });
  console.log(`CSV ${rows.length} kayıt: ${inserted} yeni eklendi, ${rows.length - data.length} zaten vardı. Toplam: ${await prisma.catalogPart.count()}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
