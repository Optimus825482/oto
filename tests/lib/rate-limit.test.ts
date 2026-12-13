import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    rateLimitBucket: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      upsert: vi.fn(),
      deleteMany: vi.fn(),
    },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import {
  getRateLimitState,
  isRateLimited,
  registerRateLimitHit,
  resetRateLimit,
} from "@/lib/rate-limit";

const opts = { max: 3, windowMs: 60_000 };
const now = new Date("2026-06-01T12:00:00Z");

describe("DB tabanlı rate limit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.rateLimitBucket.deleteMany.mockResolvedValue({ count: 0 });
  });

  it("kayıt yoksa limitli değil", async () => {
    mockPrisma.rateLimitBucket.findUnique.mockResolvedValue(null);
    expect(await isRateLimited("k", opts, now)).toBe(false);
  });

  it("pencere içinde max'a ulaşınca limitli", async () => {
    mockPrisma.rateLimitBucket.findUnique.mockResolvedValue({
      key: "k",
      count: 3,
      windowStart: new Date(now.getTime() - 10_000),
    });
    const state = await getRateLimitState("k", opts, now);
    expect(state.limited).toBe(true);
    expect(state.resetAt?.toISOString()).toBe(new Date(now.getTime() + 50_000).toISOString());
  });

  it("pencere dolduysa limitli değil", async () => {
    mockPrisma.rateLimitBucket.findUnique.mockResolvedValue({
      key: "k",
      count: 99,
      windowStart: new Date(now.getTime() - 61_000),
    });
    expect(await isRateLimited("k", opts, now)).toBe(false);
  });

  it("aktif pencerede atomik artırır, yoksa yeni pencere açar", async () => {
    mockPrisma.rateLimitBucket.updateMany.mockResolvedValueOnce({ count: 1 });
    await registerRateLimitHit("k", opts, now);
    expect(mockPrisma.rateLimitBucket.updateMany).toHaveBeenCalledWith({
      where: { key: "k", windowStart: { gt: new Date(now.getTime() - 60_000) } },
      data: { count: { increment: 1 } },
    });
    expect(mockPrisma.rateLimitBucket.upsert).not.toHaveBeenCalled();

    mockPrisma.rateLimitBucket.updateMany.mockResolvedValueOnce({ count: 0 });
    await registerRateLimitHit("k", opts, now);
    expect(mockPrisma.rateLimitBucket.upsert).toHaveBeenCalledWith({
      where: { key: "k" },
      create: { key: "k", count: 1, windowStart: now },
      update: { count: 1, windowStart: now },
    });
  });

  it("DB hatasında fail-open ve reset siler", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.rateLimitBucket.findUnique.mockRejectedValue(new Error("db"));
    expect(await isRateLimited("k", opts, now)).toBe(false);
    spy.mockRestore();
    await resetRateLimit("k");
    expect(mockPrisma.rateLimitBucket.deleteMany).toHaveBeenCalledWith({ where: { key: "k" } });
  });
});
