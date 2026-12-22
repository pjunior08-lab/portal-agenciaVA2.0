import { describe, expect, it } from "vitest";
import { notifyLinks, notifyMessage, whatsappNumber } from "./notify";

describe("avisar responsável", () => {
  it("normaliza celular brasileiro", () => {
    expect(whatsappNumber("(27) 99951-4815")).toBe("5527999514815");
    expect(whatsappNumber("+55 27 99951-4815")).toBe("5527999514815");
    expect(whatsappNumber("027 3333-4444")).toBe("552733334444");
    expect(whatsappNumber("123")).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });
  it("mensagem com primeiro nome, título, prazo e link", () => {
    const m = notifyMessage(
      { name: "Daniel Silva" },
      { title: "Editar vídeo", due_date: "2026-12-05" },
      "https://x/d",
    );
    expect(m).toBe(
      'Olá, Daniel! Você é responsável pela demanda "Editar vídeo" (prazo: 05/12/2026). Abra no portal: https://x/d',
    );
  });
  it("sem e-mail ou celular, o botão fica sem link", () => {
    const r = notifyLinks({ name: "A" }, { title: "T", due_date: null }, "u");
    expect(r).toEqual({ email: null, whatsapp: null });
    const ok = notifyLinks(
      { name: "A", email: "a@b.com", phone: "27999514815" },
      { title: "T", due_date: null },
      "u",
    );
    expect(ok.email).toMatch(/^mailto:a%40b\.com\?subject=/);
    expect(ok.whatsapp).toMatch(/^https:\/\/wa\.me\/5527999514815\?text=/);
  });
});
