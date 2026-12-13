import { describe, it } from "vitest";

// GET /api/inquiries?code=... takip uç noktası. phone4 doğrulaması başka bir
// ajan tarafından ekleniyor; davranış netleşene kadar senaryolar todo.
describe("GET /api/inquiries (takip)", () => {
  it.todo("code parametresi yoksa 400 döner");
  it.todo("bilinmeyen kod için 404 döner");
  it.todo("geçerli code + doğru phone4 ile talep durumunu döner");
  it.todo("yanlış phone4 ile talep bilgisi sızdırmaz");
  it.todo("kod büyük harfe normalize edilir");
});
