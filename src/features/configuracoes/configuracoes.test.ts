import { describe, expect, it } from "vitest";
import { memberRemoveSchema } from "./schemas";

describe("remover da equipe", () => {
  it("aceita só um id válido", () => {
    expect(memberRemoveSchema.safeParse({ userId: "00000000-0000-4000-8000-000000000001" }).success).toBe(true);
    expect(memberRemoveSchema.safeParse({ userId: "eu" }).success).toBe(false);
  });
});
