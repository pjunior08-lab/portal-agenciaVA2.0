import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "./crypto";
import { planRewrap } from "./rewrap";

const k = () => randomBytes(32).toString("base64");

describe("troca da chave das conexões da Meta", () => {
  it("passa da chave atual para a nova sem perder o token", () => {
    const [cur, nxt] = [k(), k()];
    const plan = planRewrap([{ account_id: "a", token_encrypted: encryptToken("TOKEN-A", cur) }], cur, nxt);
    expect(plan.failed).toEqual([]);
    expect(plan.items).toHaveLength(1);
    expect(decryptToken(plan.items[0].new, nxt)).toBe("TOKEN-A");
    expect(() => decryptToken(plan.items[0].new, cur)).toThrow();
  });

  it("rodar de novo não estraga: o que já está na nova fica como está", () => {
    const [cur, nxt] = [k(), k()];
    const plan = planRewrap([{ account_id: "a", token_encrypted: encryptToken("X", nxt) }], cur, nxt);
    expect(plan).toEqual({ items: [], alreadyNew: 1, failed: [] });
  });

  it("durante a troca, quem só tem a chave antiga também abre tokens já na nova", () => {
    const [cur, nxt] = [k(), k()];
    const prev = { ...process.env };
    process.env.SOCIAL_TOKEN_KEY = cur;
    process.env.SOCIAL_TOKEN_KEY_NEXT = nxt;
    try {
      expect(decryptToken(encryptToken("VELHO", cur))).toBe("VELHO");
      expect(decryptToken(encryptToken("NOVO", nxt))).toBe("NOVO");
      delete process.env.SOCIAL_TOKEN_KEY_NEXT;
      expect(() => decryptToken(encryptToken("NOVO", nxt))).toThrow();
    } finally {
      process.env = prev;
    }
  });

  it("token que não abre com nenhuma das chaves é apontado e não é regravado", () => {
    const plan = planRewrap([{ account_id: "a", token_encrypted: encryptToken("X", k()) }], k(), k());
    expect(plan.items).toEqual([]);
    expect(plan.failed).toEqual(["a"]);
  });
});
