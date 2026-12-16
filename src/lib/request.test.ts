import { describe, expect, it } from "vitest";
import { clientIpFrom, siteUrlFrom } from "./request-core";

const h = (init: Record<string, string>) => new Headers(init);

describe("endereço do site", () => {
  it("com SITE_URL, ignora o Host da requisição (que pode ser forjado)", () => {
    expect(siteUrlFrom("https://portal.exemplo.com.br/", h({ host: "site-do-atacante.com" }))).toBe(
      "https://portal.exemplo.com.br",
    );
  });

  it("SITE_URL inválido ou sem https cai no Host", () => {
    expect(siteUrlFrom("http://portal.exemplo.com.br", h({ host: "a.com" }))).toBe("https://a.com");
    expect(siteUrlFrom("nada", h({ host: "a.com", "x-forwarded-proto": "https" }))).toBe("https://a.com");
    expect(siteUrlFrom(undefined, h({}))).toBe("");
  });
});

describe("IP do visitante", () => {
  it("com cabeçalho de confiança, usa só ele", () => {
    const req = h({ "x-forwarded-for": "6.6.6.6", "x-real-ip": "1.2.3.4" });
    expect(clientIpFrom("x-real-ip", req)).toBe("1.2.3.4");
  });

  it("modo :last pega o IP que o proxy da hospedagem acrescentou, não o que o visitante mandou", () => {
    const req = h({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" });
    expect(clientIpFrom("x-forwarded-for:last", req)).toBe("1.2.3.4");
  });

  it("cabeçalho de confiança ausente não cai em outro forjável", () => {
    expect(clientIpFrom("x-real-ip", h({ "x-forwarded-for": "6.6.6.6" }))).toBeNull();
  });

  it("sem configuração, mantém o comportamento da Netlify", () => {
    expect(clientIpFrom(undefined, h({ "x-nf-client-connection-ip": "9.9.9.9", "x-forwarded-for": "6.6.6.6" }))).toBe(
      "9.9.9.9",
    );
  });

  it("recusa valores que não são IP", () => {
    expect(clientIpFrom("x-real-ip", h({ "x-real-ip": "<script>" }))).toBeNull();
    expect(clientIpFrom(undefined, h({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });
});
