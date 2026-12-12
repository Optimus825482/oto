import { describe, it, expect } from "vitest";
import { roundMoney, toCents, fromCents, moneyEquals } from "@/lib/money";

describe("Para Yardımcıları", () => {
  it("kayan nokta birikimini 2 haneye yuvarlar", () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(6600.005)).toBe(6600.01);
    expect(roundMoney(1500)).toBe(1500);
    expect(roundMoney(-0.004)).toBe(-0);
  });

  it("geçersiz değerlerde hata fırlatır", () => {
    expect(() => roundMoney(Number.NaN)).toThrow();
    expect(() => roundMoney(Number.POSITIVE_INFINITY)).toThrow();
  });

  it("kuruş dönüşümleri tutarlıdır", () => {
    expect(toCents(66.005)).toBe(6601);
    expect(fromCents(6601)).toBe(66.01);
    expect(moneyEquals(0.1 + 0.2, 0.3)).toBe(true);
    expect(moneyEquals(0.1 + 0.2, 0.31)).toBe(false);
  });

  it("toplamda sapma üretmez", () => {
    const items = [19.99, 4.01, 0.1, 0.2, 1500];
    const sum = items.reduce((acc, n) => roundMoney(acc + n), 0);
    expect(sum).toBe(1524.3);
  });
});
