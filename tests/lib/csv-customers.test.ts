import { describe, expect, it } from "vitest";
import { CSV_BOM, formatCsvCell, toCsv } from "@/lib/csv";
import { aggregateCustomers, normalizePhoneKey } from "@/lib/customers";
import { generateTempPassword, wouldRemoveLastAdmin } from "@/lib/user-admin";
import { deriveReturnState } from "@/lib/returns";

describe("csv", () => {
  it("starts with BOM, uses ; and CRLF", () => {
    const out = toCsv([{ a: "x", b: 1.5 }], [
      { header: "A", value: (r) => r.a },
      { header: "B", value: (r) => r.b },
    ]);
    expect(out.startsWith(CSV_BOM)).toBe(true);
    expect(out).toBe(`${CSV_BOM}A;B\r\nx;1,5\r\n`);
  });
  it("quotes special characters and escapes quotes", () => {
    expect(formatCsvCell('a;b')).toBe('"a;b"');
    expect(formatCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(formatCsvCell("l1\nl2")).toBe('"l1\nl2"');
  });
  it("neutralises formula injection in strings but not numbers", () => {
    expect(formatCsvCell("=1+1")).toBe("'=1+1");
    expect(formatCsvCell("@cmd")).toBe("'@cmd");
    expect(formatCsvCell(-5)).toBe("-5");
    expect(formatCsvCell(null)).toBe("");
    expect(formatCsvCell(true)).toBe("Evet");
  });
});

describe("customers aggregation", () => {
  const mk = (code: string, phone: string, day: number, order?: Partial<{ price: number; corp: boolean; pay: string }>) => ({
    code,
    customerName: code === "A2" ? "Ali Veli" : null,
    customerPhone: phone,
    customerEmail: null,
    partCode: "P1",
    status: "PAID",
    createdAt: new Date(2026, 0, day),
    order: order
      ? {
          orderNo: `S-${code}`,
          customerPrice: order.price ?? 1000,
          status: "PAID",
          paymentStatus: order.pay ?? "ESCROW_HELD",
          invoiceType: order.corp ? "CORPORATE" : "INDIVIDUAL",
          taxInfoJson: null,
        }
      : null,
  });
  it("merges phone formats and sums revenue", () => {
    expect(normalizePhoneKey("+90 532 111 22 33")).toBe(normalizePhoneKey("0532-111-22-33"));
    const res = aggregateCustomers([
      mk("A1", "05321112233", 1, { price: 1000 }),
      mk("A2", "+905321112233", 5, { price: 500, corp: true }),
      mk("A3", "05329998877", 3, { price: 700, pay: "REFUNDED" }),
    ]);
    expect(res).toHaveLength(2);
    const ali = res.find((c) => c.inquiryCount === 2)!;
    expect(ali.name).toBe("Ali Veli");
    expect(ali.totalRevenue).toBe(1500);
    expect(ali.isB2B).toBe(true);
    expect(res.find((c) => c.inquiryCount === 1)!.totalRevenue).toBe(0);
  });
});

describe("user admin helpers", () => {
  it("blocks removing the last active admin", () => {
    const admin = { role: "ADMIN", isActive: true };
    expect(wouldRemoveLastAdmin({ target: admin, next: { isActive: false }, otherActiveAdmins: 0 })).toBe(true);
    expect(wouldRemoveLastAdmin({ target: admin, next: { role: "OPERATOR" }, otherActiveAdmins: 0 })).toBe(true);
    expect(wouldRemoveLastAdmin({ target: admin, next: "delete", otherActiveAdmins: 0 })).toBe(true);
    expect(wouldRemoveLastAdmin({ target: admin, next: "delete", otherActiveAdmins: 1 })).toBe(false);
    expect(wouldRemoveLastAdmin({ target: admin, next: { role: "ADMIN" }, otherActiveAdmins: 0 })).toBe(false);
    expect(
      wouldRemoveLastAdmin({ target: { role: "OPERATOR", isActive: true }, next: { isActive: false }, otherActiveAdmins: 0 })
    ).toBe(false);
  });
  it("generates 12-char passwords from a safe alphabet", () => {
    const a = generateTempPassword();
    expect(a).toHaveLength(12);
    expect(a).toMatch(/^[A-HJ-NP-Za-km-z2-9]+$/);
    expect(generateTempPassword()).not.toBe(a);
  });
});

describe("return state", () => {
  it("derives state", () => {
    expect(deriveReturnState({ status: "CANCELLED", paymentStatus: "REFUNDED", returnStatus: "APPROVED" })).toBe("REFUNDED");
    expect(deriveReturnState({ status: "RETURN_REQUESTED", paymentStatus: "ESCROW_HELD", returnStatus: "APPROVED" })).toBe("APPROVED");
    expect(deriveReturnState({ status: "RETURN_REQUESTED", paymentStatus: "ESCROW_HELD", returnStatus: null })).toBe("REQUESTED");
    expect(deriveReturnState({ status: "DELIVERED", paymentStatus: "RELEASED", returnStatus: "REJECTED" })).toBe("REJECTED");
  });
});
