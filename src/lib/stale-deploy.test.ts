import { describe, expect, it } from "vitest";
import { isStaleDeployError } from "./stale-deploy";

describe("aba aberta durante atualização do portal", () => {
  it("reconhece os erros de versão antiga", () => {
    expect(isStaleDeployError(new Error('Server Action "00b7" was not found on the server.'))).toBe(true);
    expect(isStaleDeployError(new Error("An unexpected response was received from the server."))).toBe(true);
    expect(isStaleDeployError(Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" }))).toBe(true);
  });
  it("não confunde com outros erros", () => {
    expect(isStaleDeployError(new Error("Não foi possível salvar."))).toBe(false);
    expect(isStaleDeployError(null)).toBe(false);
  });
});
