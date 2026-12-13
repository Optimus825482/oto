import { describe, expect, it, vi } from "vitest";
import {
  CargoProviderError,
  createCargoProvider,
  generateCargoLabel,
  guessCityDistrict,
  isSandboxTrackingNo,
  xmlEscape,
  xmlTag,
} from "@/lib/adapters/cargo";

const shipment = {
  direction: "OUTBOUND_TO_CUSTOMER" as const,
  orderNo: "OBP-1",
  referenceCode: "OBP-TESLIM-ABC123",
  sender: { name: "Merkez", phone: "0850", address: "İkitelli / İstanbul" },
  receiver: { name: "Ali <Veli>", phone: "5320000000", address: "Moda Cd. 1, Kadıköy / İstanbul" },
};

const env = {} as NodeJS.ProcessEnv;

describe("kargo sağlayıcı seçimi", () => {
  it("uses sandbox with a clear warning when no credentials are set", async () => {
    const provider = createCargoProvider(
      { cargoProvider: "yurtici", cargoApiKey: "", cargoApiSecret: "" },
      env
    );
    expect(provider.isSandbox).toBe(true);
    expect(provider.warning).toMatch(/İLETİLMEDİ/);
    const label = await provider.createShipment(shipment);
    expect(label.isSandbox).toBe(true);
    expect(isSandboxTrackingNo(label.trackingNo)).toBe(true);
    expect(label.cargoCode).toBe("OBP-TESLIM-ABC123");
    const tracking = await provider.getTracking(label.trackingNo);
    expect(tracking.isSandbox).toBe(true);
  });

  it("selects Yurtiçi / Aras when credentials exist", () => {
    expect(
      createCargoProvider({ cargoProvider: "yurtici", cargoApiKey: "u", cargoApiSecret: "p" }, env).name
    ).toBe("yurtici");
    expect(
      createCargoProvider({ cargoProvider: "aras", cargoApiKey: "u", cargoApiSecret: "p" }, env).name
    ).toBe("aras");
  });
});

describe("Yurtiçi adaptörü", () => {
  it("posts an escaped createShipment SOAP envelope", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("<a><outFlag>0</outFlag></a>", { status: 200 })
    ) as unknown as typeof fetch;
    const provider = createCargoProvider(
      { cargoProvider: "yurtici", cargoApiKey: "user", cargoApiSecret: "pass" },
      env,
      fetchImpl
    );
    const label = await provider.createShipment(shipment);
    expect(label).toMatchObject({ provider: "yurtici", trackingNo: "OBP-TESLIM-ABC123", isSandbox: false });
    const init = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit;
    const body = String(init.body);
    expect(body).toContain("<cargoKey>OBP-TESLIM-ABC123</cargoKey>");
    expect(body).toContain("Ali &lt;Veli&gt;");
    expect(body).toContain("<cityName>İstanbul</cityName><townName>Kadıköy</townName>");
  });

  it("throws CargoProviderError when the carrier rejects", async () => {
    const provider = createCargoProvider(
      { cargoProvider: "yurtici", cargoApiKey: "user", cargoApiSecret: "pass" },
      env,
      (async () =>
        new Response("<a><outFlag>1</outFlag><outResult>Hatalı adres</outResult></a>")) as unknown as typeof fetch
    );
    await expect(provider.createShipment(shipment)).rejects.toBeInstanceOf(CargoProviderError);
  });

  it("maps tracking responses", async () => {
    const provider = createCargoProvider(
      { cargoProvider: "yurtici", cargoApiKey: "user", cargoApiSecret: "pass" },
      env,
      (async () =>
        new Response(
          "<a><operationCode>5</operationCode><operationMessage>Kargo teslim edildi</operationMessage></a>"
        )) as unknown as typeof fetch
    );
    const tracking = await provider.getTracking("OBP-TESLIM-ABC123");
    expect(tracking.status).toBe("DELIVERED");
  });
});

describe("kargo yardımcıları", () => {
  it("parses city/district and xml", () => {
    expect(guessCityDistrict("Moda Cd. 1, Kadıköy / İstanbul")).toEqual({ city: "İstanbul", district: "Kadıköy" });
    expect(xmlEscape("a&b<c>")).toBe("a&amp;b&lt;c&gt;");
    expect(xmlTag("<ns2:outFlag>0</ns2:outFlag>", "outFlag")).toBe("0");
  });

  it("keeps the checkout reference label free of fake tracking numbers", () => {
    const label = generateCargoLabel("INBOUND_TO_HUB", "OBP-1");
    expect(label.cargoCode).toMatch(/^OBP-MERKEZ-[0-9A-F]{6}$/);
    expect(label.trackingNo).toBe(label.cargoCode);
  });
});
