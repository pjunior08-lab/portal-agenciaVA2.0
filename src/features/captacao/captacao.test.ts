import { describe, expect, it } from "vitest";
import { groupShoots, itemSchema, progress, scenesFromText, shootSchema, timeRange } from "./schemas";

const uuid = "8f14e45f-ceea-467f-a8f5-6f3a1b2c3d4e";

describe("captação: checklist", () => {
  it("vira uma cena por linha, sem marcadores nem linhas vazias", () => {
    expect(scenesFromText("- fachada\n\n• close do prato\n1. cliente falando\n[x] bastidor").map((s) => s.text)).toEqual([
      "fachada",
      "close do prato",
      "cliente falando",
      "bastidor",
    ]);
  });

  it("mantém marcado o que já foi gravado quando a cena não mudou", () => {
    const prev = [
      { text: "fachada", done: true },
      { text: "prato", done: true },
    ];
    expect(scenesFromText("fachada\nprato novo", prev)).toEqual([
      { text: "fachada", done: true },
      { text: "prato novo", done: false },
    ]);
  });

  it("calcula o progresso das cenas", () => {
    expect(progress([{ scenes: [{ text: "a", done: true }, { text: "b", done: false }] }, { scenes: [] }])).toEqual({
      done: 1,
      total: 2,
      percent: 50,
    });
    expect(progress([]).percent).toBe(0);
  });
});

describe("captação: formulários", () => {
  const base = { client_id: uuid, shoot_date: "2026-12-15", start_time: "", end_time: "", location: "", notes: "", team: [] };

  it("aceita captação sem horário e converte vazio em null", () => {
    const r = shootSchema.safeParse(base);
    expect(r.success && r.data.start_time).toBe(null);
  });

  it("recusa fim antes do início e cliente vazio", () => {
    expect(shootSchema.safeParse({ ...base, start_time: "14:00", end_time: "09:00" }).success).toBe(false);
    expect(shootSchema.safeParse({ ...base, client_id: "" }).success).toBe(false);
  });

  it("Stories só com formato Stories; Feed só com formatos de feed", () => {
    const item = { title: "Reels", script: "", scenes_text: "", notes: "" };
    expect(itemSchema.safeParse({ ...item, destination: "feed", format: "reels" }).success).toBe(true);
    expect(itemSchema.safeParse({ ...item, destination: "stories", format: "stories" }).success).toBe(true);
    expect(itemSchema.safeParse({ ...item, destination: "stories", format: "reels" }).success).toBe(false);
    expect(itemSchema.safeParse({ ...item, destination: "feed", format: "stories" }).success).toBe(false);
    expect(itemSchema.safeParse({ ...item, title: " ", destination: "feed", format: "reels" }).success).toBe(false);
  });
});

describe("captação: lista", () => {
  it("separa hoje, próximas (mais perto primeiro) e anteriores (mais recente primeiro)", () => {
    const g = groupShoots(
      [
        { id: "a", shoot_date: "2026-12-01", start_time: null },
        { id: "b", shoot_date: "2026-12-20", start_time: null },
        { id: "c", shoot_date: "2026-12-11", start_time: "14:00" },
        { id: "d", shoot_date: "2026-12-15", start_time: null },
        { id: "e", shoot_date: "2026-12-11", start_time: "09:00" },
        { id: "f", shoot_date: "2026-11-20", start_time: null },
      ],
      "2026-12-11",
    );
    expect(g.today.map((s) => s.id)).toEqual(["e", "c"]);
    expect(g.upcoming.map((s) => s.id)).toEqual(["d", "b"]);
    expect(g.past.map((s) => s.id)).toEqual(["a", "f"]);
  });

  it("mostra o horário de forma legível", () => {
    expect(timeRange("09:00:00", "12:30:00")).toBe("09:00–12:30");
    expect(timeRange(null, null)).toBe("Horário a definir");
  });
});

describe("captação: data", () => {
  it("escreve a data só com a primeira letra maiúscula", async () => {
    const { shootDateLabel } = await import("./schemas");
    expect(shootDateLabel("2026-12-11")).toBe("Sexta-feira, 11 de dezembro");
  });
});
