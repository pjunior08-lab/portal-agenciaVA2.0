import { describe, expect, it } from "vitest";
import { DEFAULT_DISPLAY, EMPTY_FILTERS, filterTasks, readDisplay, readFilters } from "./schemas";

const base = {
  title: "x",
  client_id: null,
  priority: null,
  type: "demanda" as const,
  due_date: null,
  position: 0,
  assignees: [],
};

describe("demandas: ocultar concluídas", () => {
  const tasks = [
    { ...base, id: "a", completed_at: null },
    { ...base, id: "b", completed_at: "2026-12-20T10:00:00Z" },
  ];

  it("por padrão mostra todas", () => {
    expect(filterTasks(tasks, EMPTY_FILTERS).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("com o filtro ligado, esconde as concluídas", () => {
    expect(filterTasks(tasks, { ...EMPTY_FILTERS, done: "ocultar" }).map((t) => t.id)).toEqual(["a"]);
  });

  it("o filtro fica no endereço (?concluidas=ocultar)", () => {
    expect(readFilters(new URLSearchParams("concluidas=ocultar")).filters.done).toBe("ocultar");
    expect(readFilters(new URLSearchParams("concluidas=qualquer")).filters.done).toBe("");
  });
});

describe("demandas: o que aparece em cada demanda", () => {
  it("sem nada salvo, usa o padrão", () => {
    expect(readDisplay(null)).toEqual(DEFAULT_DISPLAY);
    expect(readDisplay("lixo")).toEqual(DEFAULT_DISPLAY);
  });

  it("lê o que foi salvo e ignora valores estranhos", () => {
    expect(readDisplay(JSON.stringify({ client: false, label: true, status: "sim" }))).toEqual({
      client: false,
      label: true,
      status: DEFAULT_DISPLAY.status,
      done: DEFAULT_DISPLAY.done,
    });
  });
});

import { planDone } from "./schemas";

describe("demandas: caixinha de concluída", () => {
  const cols = [
    { id: "afazer", position: 1, is_done: false },
    { id: "feito", position: 3, is_done: true },
    { id: "fazendo", position: 2, is_done: false },
  ];

  it("marcar leva para a coluna de concluídas", () => {
    expect(planDone(cols, "afazer", true)).toEqual({ columnId: "feito" });
  });

  it("desmarcar quem está em concluídas volta para a primeira coluna em aberto", () => {
    expect(planDone(cols, "feito", false)).toEqual({ columnId: "afazer" });
  });

  it("quadro sem coluna de concluídas só marca/limpa a data", () => {
    const open = cols.filter((c) => !c.is_done);
    expect(planDone(open, "afazer", true)).toEqual({ completed: true });
    expect(planDone(open, "afazer", false)).toEqual({ completed: false });
  });
});
