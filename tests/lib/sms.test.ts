import { describe, it, expect } from "vitest";
import { normalizeTrPhone } from "@/lib/adapters/sms";

describe("normalizeTrPhone", () => {
  it("reduces Turkish mobile formats to 10 digits", () => {
    for (const raw of ["0532 123 45 67", "+90 532 123 45 67", "00905321234567", "5321234567"]) {
      expect(normalizeTrPhone(raw)).toBe("5321234567");
    }
  });
});
