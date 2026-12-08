import { describe, expect, it } from "vitest";
import { engagement, insightTotal, monthParam, parseReport, safeUrl } from "./schemas";

const post = (likes: number, comments: number, shares?: number) => ({
  id: String(likes),
  caption: "",
  permalink: null,
  thumbnail: null,
  timestamp: "2026-12-01T12:00:00Z",
  likes,
  comments,
  shares,
});

describe("métricas", () => {
  it("engajamento médio por post e taxa sobre seguidores", () => {
    expect(engagement([post(90, 10), post(40, 10, 50)], 1000)).toEqual({ perPost: 100, rate: 10 });
    expect(engagement([], 1000)).toEqual({ perPost: null, rate: null });
    expect(engagement([post(5, 0)], null)).toEqual({ perPost: 5, rate: null });
  });
  it("lê o total das estatísticas da Meta", () => {
    const data = [{ name: "reach", total_value: { value: 1234 } }, { name: "profile_views" }];
    expect(insightTotal(data, "reach")).toBe(1234);
    expect(insightTotal(data, "profile_views")).toBeNull();
    expect(insightTotal(undefined, "reach")).toBeNull();
  });
  it("só aceita links https", () => {
    expect(safeUrl("https://instagram.com/p/x")).toBe("https://instagram.com/p/x");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl(null)).toBeNull();
  });
  it("mês do endereço: válido, nunca no futuro", () => {
    expect(monthParam("2026-11", "2026-12-08")).toBe("2026-11-01");
    expect(monthParam("2027-01", "2026-12-08")).toBe("2026-12-01");
    expect(monthParam("abc", "2026-12-08")).toBe("2026-12-01");
    expect(monthParam(undefined, "2026-12-08")).toBe("2026-12-01");
  });
  it("relatório vindo do banco é conferido", () => {
    const r = parseReport({ sent: 8, approved: "x", published: [{ title: "Post", network: "instagram", published_at: "2026-12-02", permalink: "http://x" }, null] });
    expect(r).toEqual({ sent: 8, approved: 0, changes: 0, published: [{ title: "Post", network: "instagram", published_at: "2026-12-02", permalink: null }] });
    expect(parseReport(null).published).toEqual([]);
  });
});

describe("métricas por post", async () => {
  const { formatOf, metricsFor, parsePostInsights, postRates, byFormat } = await import("./schemas");
  it("identifica o tipo do criativo", () => {
    expect(formatOf("VIDEO", "REELS")).toBe("reels");
    expect(formatOf("CAROUSEL_ALBUM", "FEED")).toBe("carrossel");
    expect(formatOf("IMAGE", "FEED")).toBe("estatico");
    expect(formatOf("VIDEO", "FEED")).toBe("video");
    expect(formatOf(undefined, undefined)).toBeNull();
  });
  it("pede as métricas certas para cada tipo", () => {
    expect(metricsFor("reels")).toContain("ig_reels_avg_watch_time");
    expect(metricsFor("reels")).not.toContain("profile_visits");
    expect(metricsFor("carrossel")).toContain("profile_visits");
  });
  it("lê a resposta da Meta nos dois formatos", () => {
    const i = parsePostInsights([
      { name: "reach", values: [{ value: 1000 }] },
      { name: "total_interactions", total_value: { value: 80 } },
      { name: "saved", values: [{ value: 20 }] },
      { name: "reels_skip_rate", values: [{ value: 35 }] },
    ]);
    expect(i.reach).toBe(1000);
    expect(i.interactions).toBe(80);
    expect(i.views).toBeNull();
    expect(postRates(i)).toEqual({ engagement: 8, saves: 2, shares: null, hold3s: 65 });
    expect(postRates(null).engagement).toBeNull();
  });
  it("compara os tipos de criativo", () => {
    const base = { caption: "", permalink: null, thumbnail: null, timestamp: "2026-12-01", likes: 0, comments: 0 };
    const ins = (reach: number, inter: number) => parsePostInsights([{ name: "reach", values: [{ value: reach }] }, { name: "total_interactions", values: [{ value: inter }] }]);
    const rows = byFormat([
      { ...base, id: "1", format: "reels", insights: ins(1000, 100) },
      { ...base, id: "2", format: "reels", insights: ins(3000, 100) },
      { ...base, id: "3", format: "estatico", insights: ins(500, 50) },
      { ...base, id: "4", format: "carrossel", insights: null },
    ]);
    expect(rows.map((r) => r.format)).toEqual(["reels", "estatico"]);
    expect(rows[0]).toMatchObject({ count: 2, avgReach: 2000, avgInteractions: 100 });
    expect(rows[1].avgEngagement).toBe(10);
  });
});
