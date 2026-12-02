import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { credentialSchema, EMPTY_CREDENTIAL, PLATFORMS, platformLabel } from "./schemas";
import { decryptToken, encryptToken } from "@/features/social/meta/crypto";

describe("acessos: formulário", () => {
  it("aceita um acesso completo", () => {
    const r = credentialSchema.safeParse({
      ...EMPTY_CREDENTIAL,
      platform: "meta_business",
      username: "contato@cliente.com",
      password: "S3nh@!",
      url: "https://business.facebook.com",
    });
    expect(r.success).toBe(true);
  });
  it("exige usuário ou nome", () => {
    expect(credentialSchema.safeParse({ ...EMPTY_CREDENTIAL }).success).toBe(false);
    expect(credentialSchema.safeParse({ ...EMPTY_CREDENTIAL, label: "Conta principal" }).success).toBe(true);
  });
  it("recusa link sem http e plataforma desconhecida", () => {
    expect(credentialSchema.safeParse({ ...EMPTY_CREDENTIAL, username: "a", url: "javascript:alert(1)" }).success).toBe(false);
    expect(credentialSchema.safeParse({ ...EMPTY_CREDENTIAL, username: "a", platform: "orkut" }).success).toBe(false);
  });
  it("todas as plataformas têm nome em português", () => {
    for (const p of PLATFORMS) expect(platformLabel(p.value)).not.toBe(p.value);
  });
});

describe("acessos: criptografia", () => {
  const key = randomBytes(32).toString("base64");
  it("ida e volta com a chave certa", () => {
    const sealed = encryptToken("minha senha 123", key);
    expect(sealed).not.toContain("minha senha");
    expect(decryptToken(sealed, key)).toBe("minha senha 123");
  });
  it("cada gravação gera um texto cifrado diferente", () => {
    expect(encryptToken("x", key)).not.toBe(encryptToken("x", key));
  });
  it("chave errada não abre", () => {
    const sealed = encryptToken("segredo", key);
    expect(() => decryptToken(sealed, randomBytes(32).toString("base64"))).toThrow();
  });
});
