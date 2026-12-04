import { describe, expect, it } from "vitest";
import { pushPayload, urlBase64ToUint8Array } from "./payload";

describe("push", () => {
  it("conteúdo curto e só com link interno", () => {
    const p = JSON.parse(pushPayload({ id: "1", title: "T".repeat(300), body: null, link: "https://golpe.com" }));
    expect(p.title).toHaveLength(120);
    expect(p.body).toBe("");
    expect(p.link).toBe("/inicio");
    expect(JSON.parse(pushPayload({ id: "1", title: "A", body: "B", link: "//x.com" })).link).toBe("/inicio");
    expect(JSON.parse(pushPayload({ id: "1", title: "A", body: "B", link: "/demandas?demanda=1" })).link).toBe("/demandas?demanda=1");
  });
  it("converte a chave pública VAPID", () => {
    const bytes = urlBase64ToUint8Array("AQID_-8");
    expect(Array.from(bytes)).toEqual([1, 2, 3, 255, 239]);
  });
});
