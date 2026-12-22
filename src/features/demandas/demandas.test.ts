import { describe, expect, it } from "vitest";
import { addDays, diffDays, localToIso, monthGrid, startOfWeek, weekday } from "@/lib/dates";
import {
  EMPTY_FILTERS,
  filterTasks,
  isOverdue,
  linkName,
  positionBetween,
  sortTasks,
  taskSchema,
  type TaskLike,
} from "./schemas";

const t = (o: Partial<TaskLike>): TaskLike => ({
  id: "x",
  title: "Tarefa",
  client_id: null,
  priority: null,
  type: "demanda",
  due_date: null,
  position: 0,
  completed_at: null,
  assignees: [],
  ...o,
});

describe("datas", () => {
  it("soma e subtrai dias atravessando meses e anos", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-11-01", "2026-11-30")).toBe(29);
  });
  it("semana começa no domingo e a grade do mês tem 42 dias", () => {
    expect(weekday("2026-11-05")).toBe(4); // quinta
    expect(startOfWeek("2026-11-05")).toBe("2026-11-01");
    const g = monthGrid("2026-11-15");
    expect(g).toHaveLength(42);
    expect(g[0]).toBe("2026-11-01");
  });
  it("converte horário de São Paulo para UTC", () => {
    expect(localToIso("2026-11-05", "09:00")).toBe("2026-11-05T12:00:00.000Z");
  });
});

describe("taskSchema", () => {
  const base = {
    title: "Post de lançamento",
    type: "post",
    column_id: "00000000-0000-4000-8000-000000000001",
    client_id: "",
    label_id: "",
    description: "",
    caption: "",
    priority: "",
    start_date: "",
    due_date: "",
    publish_at: "",
    assignees: [],
  };
  it("aceita o mínimo e transforma vazios em nulo", () => {
    const r = taskSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.priority).toBe(null);
  });
  it("recusa início depois do prazo", () => {
    expect(taskSchema.safeParse({ ...base, start_date: "2026-11-10", due_date: "2026-11-01" }).success).toBe(
      false,
    );
  });
  it("recusa legenda acima de 5000 caracteres", () => {
    expect(taskSchema.safeParse({ ...base, caption: "a".repeat(5001) }).success).toBe(false);
  });
  it("recusa prioridade inventada", () => {
    expect(taskSchema.safeParse({ ...base, priority: "urgente" }).success).toBe(false);
  });
});

describe("ordem e filtros", () => {
  it("positionBetween calcula posição entre vizinhos", () => {
    expect(positionBetween(1000, 2000)).toBe(1500);
    expect(positionBetween(null, 1000)).toBe(0);
    expect(positionBetween(3000, null)).toBe(4000);
    expect(positionBetween(null, null)).toBe(1000);
  });
  it("filtra por cliente, prioridade, responsável, tipo e texto", () => {
    const list = [
      t({
        id: "1",
        title: "Post Aurora",
        client_id: "c1",
        priority: "alta",
        assignees: ["u1"],
        type: "post",
      }),
      t({ id: "2", title: "Relatório", client_id: null, priority: null, assignees: [] }),
    ];
    expect(filterTasks(list, { ...EMPTY_FILTERS, client: "c1" }).map((x) => x.id)).toEqual(["1"]);
    expect(filterTasks(list, { ...EMPTY_FILTERS, client: "none" }).map((x) => x.id)).toEqual(["2"]);
    expect(filterTasks(list, { ...EMPTY_FILTERS, priority: "none" }).map((x) => x.id)).toEqual(["2"]);
    expect(filterTasks(list, { ...EMPTY_FILTERS, assignee: "u1" }).map((x) => x.id)).toEqual(["1"]);
    expect(filterTasks(list, { ...EMPTY_FILTERS, type: "post" }).map((x) => x.id)).toEqual(["1"]);
    expect(filterTasks(list, { ...EMPTY_FILTERS, q: "relat" }).map((x) => x.id)).toEqual(["2"]);
  });
  it("ordena por prazo com sem-prazo no fim", () => {
    const list = [
      t({ id: "a", due_date: null }),
      t({ id: "b", due_date: "2026-11-10" }),
      t({ id: "c", due_date: "2026-11-01" }),
    ];
    expect(sortTasks(list, "prazo").map((x) => x.id)).toEqual(["c", "b", "a"]);
  });
  it("atrasada só se não concluída", () => {
    expect(isOverdue({ due_date: "2026-11-01", completed_at: null }, "2026-11-05")).toBe(true);
    expect(isOverdue({ due_date: "2026-11-01", completed_at: "2026-11-02" }, "2026-11-05")).toBe(false);
    expect(isOverdue({ due_date: "2026-11-05", completed_at: null }, "2026-11-05")).toBe(false);
  });
  it("reconhece links do Google Drive", () => {
    expect(linkName("https://drive.google.com/file/d/abc")).toBe("Google Drive");
    expect(linkName("https://www.exemplo.com.br/x")).toBe("exemplo.com.br");
  });
});

describe("cores das etiquetas", () => {
  it("toda cor da paleta é aceita pelo esquema da etiqueta", async () => {
    const { LABEL_COLORS, labelSchema } = await import("./schemas");
    expect(LABEL_COLORS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(LABEL_COLORS.map((c) => c.value)).size).toBe(LABEL_COLORS.length);
    for (const c of LABEL_COLORS)
      expect(labelSchema.safeParse({ name: "Casa Augusto", color: c.value }).success).toBe(true);
  });
  it("recusa cor fora do formato e nome vazio", async () => {
    const { labelSchema } = await import("./schemas");
    expect(labelSchema.safeParse({ name: "X", color: "red" }).success).toBe(false);
    expect(labelSchema.safeParse({ name: "  ", color: "#1f9d55" }).success).toBe(false);
  });
});

describe("seleção em massa", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  it("aceita ids válidos e tira repetidos", async () => {
    const { bulkIdsSchema } = await import("./schemas");
    const r = bulkIdsSchema.safeParse([id(1), id(2), id(1)]);
    expect(r.success && r.data).toEqual([id(1), id(2)]);
  });
  it("recusa seleção vazia, id inválido e mais de 200", async () => {
    const { bulkIdsSchema } = await import("./schemas");
    expect(bulkIdsSchema.safeParse([]).success).toBe(false);
    expect(bulkIdsSchema.safeParse(["abc"]).success).toBe(false);
    expect(bulkIdsSchema.safeParse(Array.from({ length: 201 }, (_, i) => id(i))).success).toBe(false);
  });
});

describe("filtros no endereço", () => {
  it("ida e volta mantém filtros e ordenação", async () => {
    const { readFilters, writeFilters, EMPTY_FILTERS } = await import("./schemas");
    const f = { ...EMPTY_FILTERS, client: "abc", type: "post", q: "natal" };
    const url = writeFilters(new URL("http://x/demandas?quadro=1"), f, "prazo");
    expect(url.searchParams.get("quadro")).toBe("1");
    expect(readFilters(url.searchParams)).toEqual({ filters: f, sort: "prazo" });
  });
  it("tira filtros vazios e ignora ordenação desconhecida", async () => {
    const { readFilters, writeFilters, EMPTY_FILTERS } = await import("./schemas");
    const url = writeFilters(new URL("http://x/?cliente=a&ordem=prazo"), EMPTY_FILTERS, "quadro");
    expect(url.search).toBe("");
    expect(readFilters(new URLSearchParams("ordem=hack")).sort).toBe("quadro");
  });
  it("mover em massa exige quadro e coluna", async () => {
    const { bulkMoveSchema } = await import("./schemas");
    const id = "00000000-0000-4000-8000-000000000001";
    expect(bulkMoveSchema.safeParse({ ids: [id], boardId: id, columnId: id }).success).toBe(true);
    expect(bulkMoveSchema.safeParse({ ids: [id], boardId: id, columnId: "" }).success).toBe(false);
  });
});

describe("demanda nova", () => {
  it("começa hoje e quem criou vira responsável", async () => {
    const { newTaskDefaults } = await import("./schemas");
    const r = newTaskDefaults({ start_date: null, due_date: null, assignees: [] }, "eu", "2026-12-04");
    expect(r).toEqual({ start_date: "2026-12-04", due_date: null, assignees: ["eu"] });
  });
  it("respeita o que foi escolhido e não começa depois do prazo", async () => {
    const { newTaskDefaults } = await import("./schemas");
    expect(
      newTaskDefaults({ start_date: "2026-12-10", due_date: null, assignees: ["outra"] }, "eu", "2026-12-04"),
    ).toEqual({
      start_date: "2026-12-10",
      due_date: null,
      assignees: ["outra"],
    });
    expect(
      newTaskDefaults({ start_date: null, due_date: "2026-12-01", assignees: [] }, "eu", "2026-12-04")
        .start_date,
    ).toBe("2026-12-01");
  });
});
