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
