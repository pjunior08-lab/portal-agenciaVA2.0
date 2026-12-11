import { describe, expect, it } from "vitest";
import { detectFormat, needsShoot, taskToItem } from "./from-task";
import { inWeek, shiftWeek, weekLabel, weekStart } from "@/features/demandas/schemas";

// Exemplo fictício, no mesmo formato das descrições do quadro de Conteúdos
const POST = `Post 3 de 10 · SEX 18/12 · Produto · Reels/feed
MATERIAL: Gravação 15/12

A IDEIA
Pratos da noite, um atrás do outro, com som real.

ROTEIRO · som real
- Gancho: o queijo derretendo, com som.
- O prato chegando à mesa.
- Texto na tela: À noite é à la carte.

LEGENDA
Vem jantar com a gente.

VALORES (conferir antes de postar)
Exemplo: R$ 00,00.`;

const STORIES = `Stories da semana. Postar todos os dias.

3 STORIES POR DIA, com a localização
Story 1 · 10h · Abertura: buffet montado.
Story 2 · 13h · Um cantinho da casa.
Story 3 · 17h · Abertura do jantar.

SEMANA DE STORIES · valor · cantinho
Seg · cozinha preparando
Ter · cuba sendo reposta

PENDENTE: confirmar quem faz os stories.`;

describe("captação a partir da demanda", () => {
  it("usa os tópicos do ROTEIRO como checklist e tira a legenda do roteiro", () => {
    const item = taskToItem({ id: "t1", title: "03. Exemplo: À noite", description: POST });
    expect(item).toMatchObject({ destination: "feed", format: "reels", source_task_id: "t1" });
    // "Texto na tela" é da edição: não entra no checklist
    expect(item.scenes.map((s) => s.text)).toEqual(["Gancho: o queijo derretendo, com som.", "O prato chegando à mesa."]);
    expect(item.scenes.every((s) => !s.done)).toBe(true);
    expect(item.script).toContain("A IDEIA");
    expect(item.script).toContain("VALORES");
    expect(item.script).not.toContain("Vem jantar com a gente");
  });

  it("Stories: cada linha Story N vira uma cena", () => {
    const item = taskToItem({ id: "t2", title: "Exemplo: Stories 11 a 17/12", description: STORIES });
    expect(item.destination).toBe("stories");
    expect(item.format).toBe("stories");
    expect(item.scenes.map((s) => s.text)).toEqual([
      "Story 1 · 10h · Abertura: buffet montado.",
      "Story 2 · 13h · Um cantinho da casa.",
      "Story 3 · 17h · Abertura do jantar.",
      "Seg · cozinha preparando",
      "Ter · cuba sendo reposta",
    ]);
  });

  it("TAKES e TAKES DE APOIO viram cenas; roteiro só com fala vira 'Fala do roteiro'", () => {
    const takes = taskToItem({
      id: "t4",
      title: "Exemplo: Antes de abrir",
      description: "Post 1 · Reels/feed\nMATERIAL: Gravação 15/12\n\nTAKES\n- Luzes acendendo\n- Mesas postas\n\nLEGENDA\nVem.",
    });
    expect(takes.scenes.map((s) => s.text)).toEqual(["Luzes acendendo", "Mesas postas"]);

    const fala = taskToItem({
      id: "t5",
      title: "Exemplo: Livre ou no peso",
      description:
        'ROTEIRO · fala de quem apresenta\n"Vem ver o que tem hoje."\n\nTexto na tela: Hoje no buffet\n\nTAKES DE APOIO\nPrato no buffet e prato na balança.',
    });
    expect(fala.scenes.map((s) => s.text)).toEqual(["Fala do roteiro", "Prato no buffet e prato na balança."]);
  });

  it("descrição vazia não quebra", () => {
    const item = taskToItem({ id: "t3", title: "Só título", description: "" });
    expect(item).toMatchObject({ script: "", scenes: [], format: "reels" });
  });

  it("reconhece o formato pelo título e pela primeira linha", () => {
    expect(detectFormat("Carrossel do cardápio", "").format).toBe("carrossel");
    expect(detectFormat("Post", "Post 1 · Institucional · Carrossel").format).toBe("carrossel");
    expect(detectFormat("Post estático", "").format).toBe("estatico");
    expect(detectFormat("YT 03. Passeio", "").format).toBe("video");
  });

  it("sugere só o que ainda precisa ser gravado", () => {
    expect(needsShoot("x\nMATERIAL: Gravação 15 e 16/12")).toBe(true);
    expect(needsShoot("MATERIAL: Self-service já gravado")).toBe(false);
    expect(needsShoot("MATERIAL: Pronto, em aprovação")).toBe(false);
    expect(needsShoot("MATERIAL: Fotos do Drive")).toBe(false);
    expect(needsShoot("Sem linha de material")).toBe(false);
  });
});

describe("demandas: filtro por semana", () => {
  it("a semana começa na segunda", () => {
    expect(weekStart("2026-12-11")).toBe("2026-12-07"); // sexta
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // segunda
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
  });

  it("escreve a semana de forma curta", () => {
    expect(weekLabel("2026-12-14")).toBe("14 a 20/12");
    expect(weekLabel("2026-12-28")).toBe("28/12 a 03/01");
  });

  it("entra na semana o que começa, termina ou está em andamento nela", () => {
    const w = "2026-12-14";
    expect(inWeek({ start_date: "2026-12-15", due_date: "2026-12-30" }, w)).toBe(true); // começa
    expect(inWeek({ start_date: "2026-12-10", due_date: "2026-12-16" }, w)).toBe(true); // termina
    expect(inWeek({ start_date: "2026-12-01", due_date: "2026-12-31" }, w)).toBe(true); // em andamento
    expect(inWeek({ start_date: null, due_date: "2026-12-20" }, w)).toBe(true);
    expect(inWeek({ start_date: null, due_date: "2026-12-21" }, w)).toBe(false);
    expect(inWeek({ due_date: null, publish_at: "2026-12-14T13:00:00Z" }, w)).toBe(true);
    expect(inWeek({ start_date: null, due_date: null }, w)).toBe(false);
  });
});
