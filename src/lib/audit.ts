import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

/**
 * Denetim kaydı (audit log) yardımcıları.
 *
 * `recordAudit` hiçbir zaman fırlatmaz: denetim kaydı yazılamazsa asıl işlem
 * bozulmaz, yalnızca hata loglanır.
 *
 * Örnek (iade/ödeme rotaları için):
 *   await recordAudit({
 *     actor: auth.user,                      // requireRole() çıktısı
 *     action: "ORDER_REFUND",
 *     entity: "Order",
 *     entityId: order.id,
 *     ...auditDiff(before, after),           // yalnızca değişen alanlar
 *     request: req,                          // IP + user-agent
 *   });
 */

export interface AuditActor {
  userId?: string | null;
  email?: string | null;
  role?: string | null;
}

export interface RecordAuditInput {
  actor?: AuditActor | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  /** Verilirse IP ve user-agent buradan okunur. */
  request?: Request | null;
  ip?: string | null;
  userAgent?: string | null;
}

/** Bu kalıba uyan alanların değeri denetim kaydına asla yazılmaz. */
const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|apikey|api_key|hash|credential)/i;
export const REDACTED = "[gizli]";
const MAX_STRING = 300;
const MAX_ARRAY = 20;
const MAX_DEPTH = 4;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERN.test(key);
}

export function getClientIp(req: Request | null | undefined): string | null {
  if (!req) return null;
  const forwarded = req.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first.slice(0, 100);
  const real = req.headers.get("x-real-ip")?.trim();
  return real ? real.slice(0, 100) : null;
}

function sanitizeValue(value: unknown, depth: number): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (depth >= MAX_DEPTH) return "[…]";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((v) => sanitizeValue(v, depth + 1));
    if (value.length > MAX_ARRAY) items.push(`… +${value.length - MAX_ARRAY}`);
    return items;
  }
  if (typeof value === "object") {
    // Prisma Decimal vb. toJSON destekli nesneler
    const maybe = value as { toJSON?: () => unknown };
    if (typeof maybe.toJSON === "function" && value.constructor !== Object) {
      return sanitizeValue(maybe.toJSON(), depth + 1);
    }
    return sanitizeAuditRecord(value as Record<string, unknown>, depth + 1);
  }
  return String(value);
}

/** Hassas alanları maskeler, uzun metinleri kısaltır, JSON'a uygun hâle getirir. */
export function sanitizeAuditRecord(
  record: Record<string, unknown>,
  depth = 0
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || typeof value === "function") continue;
    if (isSensitiveKey(key)) {
      out[key] = value === null || value === "" ? "" : REDACTED;
      continue;
    }
    out[key] = sanitizeValue(value, depth);
  }
  return out;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a instanceof Date || b instanceof Date) {
    const ta = a instanceof Date ? a.getTime() : a;
    const tb = b instanceof Date ? b.getTime() : b;
    return ta === tb;
  }
  if (typeof a === "object" || typeof b === "object") {
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  }
  return a === b;
}

/**
 * Önce/sonra özetini yalnızca değişen alanlarla üretir. `after` içinde
 * olmayan alanlar değişmemiş sayılır (kısmi PATCH'ler için).
 * Hassas alanlar değiştiyse değer yerine `[gizli]` yazılır.
 */
export function auditDiff(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined
): { before: Record<string, unknown> | null; after: Record<string, unknown> | null } {
  if (!before) return { before: null, after: after ? sanitizeAuditRecord(after) : null };
  if (!after) return { before: sanitizeAuditRecord(before), after: null };
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (after[key] === undefined) continue;
    if (sameValue(before[key], after[key])) continue;
    changedBefore[key] = before[key];
    changedAfter[key] = after[key];
  }
  return {
    before: sanitizeAuditRecord(changedBefore),
    after: sanitizeAuditRecord(changedAfter),
  };
}

export async function recordAudit(input: RecordAuditInput): Promise<void> {
  try {
    const before = input.before ? sanitizeAuditRecord(input.before) : undefined;
    const after = input.after ? sanitizeAuditRecord(input.after) : undefined;
    const userAgent =
      input.userAgent ?? input.request?.headers.get("user-agent") ?? null;
    await prisma.auditLog.create({
      data: {
        actorId: input.actor?.userId ?? null,
        actorEmail: input.actor?.email ?? null,
        actorRole: input.actor?.role ?? null,
        action: input.action.slice(0, 100),
        entity: input.entity.slice(0, 100),
        entityId: input.entityId ?? null,
        before: before as Prisma.InputJsonValue | undefined,
        after: after as Prisma.InputJsonValue | undefined,
        ip: input.ip ?? getClientIp(input.request),
        userAgent: userAgent ? userAgent.slice(0, 300) : null,
      },
    });
  } catch (err) {
    console.error("[audit] kayıt yazılamadı:", err);
  }
}
