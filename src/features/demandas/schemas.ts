import { z } from "zod";
import type { TaskPriorityT, TaskRow, TaskTypeT } from "@/lib/supabase/database.types";
import { today as todayFn } from "@/lib/dates";

export const PRIORITIES: { value: TaskPriorityT; label: string; dot: string }[] = [
  { value: "alta", label: "Alta", dot: "bg-danger" },
  { value: "media", label: "Média", dot: "bg-warning" },
  { value: "baixa", label: "Baixa", dot: "bg-success" },
];

export const TASK_TYPES: { value: TaskTypeT; label: string }[] = [
  { value: "demanda", label: "Demanda" },
  { value: "post", label: "Post" },
];

/** Limites de legenda: geral do sistema e o do Instagram. */
export const CAPTION_LIMIT = 5000;
export const INSTAGRAM_LIMIT = 2200;

export const COLUMN_COLORS = [
  "#2f7be5",
  "#feb800",
  "#1f9d55",
  "#d0342c",
  "#8b5cf6",
  "#ec4899",
  "#0ea5e9",
  "#8e8e96",
];

const uuid = z.string().uuid();
const optUuid = z
  .string()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || uuid.safeParse(v).success, "Inválido.");
const optDate = z
  .string()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.");

export const taskSchema = z
  .object({
    title: z.string().trim().min(1, "Dê um título à demanda.").max(200),
    type: z.enum(["demanda", "post"]),
    column_id: uuid,
    client_id: optUuid,
    label_id: optUuid,
    description: z.string().max(20000),
    caption: z.string().max(CAPTION_LIMIT, `Legenda com no máximo ${CAPTION_LIMIT} caracteres.`),
    priority: z
      .string()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v === null || ["alta", "media", "baixa"].includes(v), "Prioridade inválida.")
      .transform((v) => v as TaskPriorityT | null),
    start_date: optDate,
    due_date: optDate,
    /** valor ISO (UTC) já convertido do campo de data e hora */
    publish_at: z
      .string()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v === null || !Number.isNaN(Date.parse(v)), "Data inválida."),
    assignees: z.array(uuid).max(30),
  })
  .refine((v) => !v.start_date || !v.due_date || v.start_date <= v.due_date, {
    message: "O início precisa ser antes do prazo.",
    path: ["due_date"],
  });

export type TaskFormValues = z.input<typeof taskSchema>;

export const columnSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à coluna.").max(60),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
  is_done: z.boolean(),
});

/** Seleção em massa: de 1 a 200 demandas, sem repetir. */
export const bulkIdsSchema = z
  .array(z.string().uuid())
  .min(1, "Selecione ao menos uma demanda.")
  .max(200, "Selecione no máximo 200 demandas por vez.")
  .transform((ids) => [...new Set(ids)]);

/** Mover várias demandas para uma coluna (do mesmo quadro ou de outro). */
export const bulkMoveSchema = z.object({
  ids: bulkIdsSchema,
  boardId: z.string().uuid("Escolha o quadro."),
  columnId: z.string().uuid("Escolha a coluna."),
});

export const boardNameSchema = z.string().trim().min(1, "Dê um nome ao quadro.").max(80);

/** Cores das etiquetas (como no Trello). Usadas para identificar o cliente de relance. */
export const LABEL_COLORS: { value: string; name: string }[] = [
  { value: "#1f9d55", name: "Verde" },
  { value: "#84cc16", name: "Verde-limão" },
  { value: "#feb800", name: "Amarelo" },
  { value: "#f97316", name: "Laranja" },
  { value: "#d0342c", name: "Vermelho" },
  { value: "#ec4899", name: "Rosa" },
  { value: "#8b5cf6", name: "Roxo" },
  { value: "#2f7be5", name: "Azul" },
  { value: "#0ea5e9", name: "Azul-claro" },
  { value: "#14b8a6", name: "Verde-água" },
  { value: "#92400e", name: "Marrom" },
  { value: "#8e8e96", name: "Cinza" },
];

export const labelSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome à etiqueta.").max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const linkSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Cole um link completo, começando com https://")
    .refine((u) => /^https?:\/\//i.test(u), "O link precisa começar com http:// ou https://"),
  name: z.string().trim().max(255).optional(),
});

/** Nome legível de um link (Google Drive, Canva, Figma ou o domínio). */
export function linkName(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host.endsWith("drive.google.com") || host.endsWith("docs.google.com")) return "Google Drive";
    if (host.endsWith("canva.com")) return "Canva";
    if (host.endsWith("figma.com")) return "Figma";
    return host;
  } catch {
    return "Link";
  }
}

/** Posição entre dois vizinhos para ordenar sem renumerar a lista inteira. */
export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1000;
  if (before === null) return after! - 1000;
  if (after === null) return before + 1000;
  return (before + after) / 2;
}

// ---------- Filtros e ordenação (compartilhados pelas visões) ----------
export interface TaskFilters {
  q: string;
  client: string; // "" = todos, "none" = sem cliente
  priority: string; // "" | "alta" | "media" | "baixa" | "none"
  assignee: string; // "" | userId | "none"
  type: string; // "" | "post" | "demanda"
  week: string; // "" | segunda-feira da semana (AAAA-MM-DD)
  done: string; // "" | "ocultar" (esconde as concluídas)
}

export const EMPTY_FILTERS: TaskFilters = {
  q: "",
  client: "",
  priority: "",
  assignee: "",
  type: "",
  week: "",
  done: "",
};

/** Nomes dos filtros no endereço da página (?cliente=...), para continuarem ao recarregar. */
export const FILTER_PARAMS: Record<keyof TaskFilters | "sort", string> = {
  q: "busca",
  client: "cliente",
  priority: "prioridade",
  assignee: "responsavel",
  type: "tipo",
  week: "semana",
  done: "concluidas",
  sort: "ordem",
};
const SORTS: TaskSort[] = ["quadro", "cliente", "titulo", "prazo"];

/** Lê filtros e ordenação do endereço; valores desconhecidos viram o padrão. */
export function readFilters(params: { get: (k: string) => string | null }): {
  filters: TaskFilters;
  sort: TaskSort;
} {
  const get = (k: keyof TaskFilters) => (params.get(FILTER_PARAMS[k]) ?? "").slice(0, 120);
  const sort = params.get(FILTER_PARAMS.sort) as TaskSort | null;
  return {
    filters: {
      q: get("q"),
      client: get("client"),
      priority: get("priority"),
      assignee: get("assignee"),
      type: get("type"),
      week: /^\d{4}-\d{2}-\d{2}$/.test(get("week")) ? weekStart(get("week")) : "",
      done: get("done") === "ocultar" ? "ocultar" : "",
    },
    sort: sort && SORTS.includes(sort) ? sort : "quadro",
  };
}

/** Escreve filtros e ordenação no endereço, tirando os vazios. */
export function writeFilters(url: URL, filters: TaskFilters, sort: TaskSort): URL {
  for (const k of Object.keys(EMPTY_FILTERS) as (keyof TaskFilters)[]) {
    if (filters[k]) url.searchParams.set(FILTER_PARAMS[k], filters[k]);
    else url.searchParams.delete(FILTER_PARAMS[k]);
  }
  if (sort !== "quadro") url.searchParams.set(FILTER_PARAMS.sort, sort);
  else url.searchParams.delete(FILTER_PARAMS.sort);
  return url;
}

export type TaskSort = "quadro" | "cliente" | "titulo" | "prazo";

export interface TaskLike extends Pick<
  TaskRow,
  "id" | "title" | "client_id" | "priority" | "type" | "due_date" | "position" | "completed_at"
> {
  start_date?: string | null;
  publish_at?: string | null;
  assignees: string[];
  clientName?: string | null;
}

export function filterTasks<T extends TaskLike>(tasks: T[], f: TaskFilters): T[] {
  const q = f.q.trim().toLowerCase();
  return tasks.filter(
    (t) =>
      (!q || t.title.toLowerCase().includes(q)) &&
      (!f.client || (f.client === "none" ? !t.client_id : t.client_id === f.client)) &&
      (!f.priority || (f.priority === "none" ? !t.priority : t.priority === f.priority)) &&
      (!f.assignee ||
        (f.assignee === "none" ? t.assignees.length === 0 : t.assignees.includes(f.assignee))) &&
      (!f.type || t.type === f.type) &&
      (!f.week || inWeek(t, f.week)) &&
      (f.done !== "ocultar" || !t.completed_at),
  );
}

// ---------- Semana ----------
const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
export function weekStart(d: string): string {
  const dow = new Date(`${d}T12:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(d, dow === 0 ? -6 : 1 - dow);
}
export const shiftWeek = (monday: string, n: number) => addDays(monday, 7 * n);
export const weekEnd = (monday: string) => addDays(monday, 6);

/** "14 a 20/12" ou "28/12 a 03/01". */
export function weekLabel(monday: string): string {
  const end = weekEnd(monday);
  const [, m1, d1] = monday.split("-");
  const [, m2, d2] = end.split("-");
  return m1 === m2 ? `${d1} a ${d2}/${m2}` : `${d1}/${m1} a ${d2}/${m2}`;
}

/**
 * A demanda entra na semana se o período dela (início → prazo) cruza a semana.
 * Sem início, vale só o prazo; sem prazo, a data de publicação ou o início.
 */
export function inWeek(t: Pick<TaskLike, "start_date" | "due_date" | "publish_at">, monday: string): boolean {
  const end = t.due_date ?? t.publish_at?.slice(0, 10) ?? t.start_date ?? null;
  const start = t.start_date ?? end;
  if (!start || !end) return false;
  const from = start <= end ? start : end;
  const to = start <= end ? end : start;
  return from <= weekEnd(monday) && to >= monday;
}

export function sortTasks<T extends TaskLike>(tasks: T[], sort: TaskSort): T[] {
  const list = [...tasks];
  switch (sort) {
    case "cliente":
      return list.sort(
        (a, b) =>
          (a.clientName ?? "~").localeCompare(b.clientName ?? "~", "pt-BR") || a.position - b.position,
      );
    case "titulo":
      return list.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
    case "prazo":
      return list.sort(
        (a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.position - b.position,
      );
    default:
      return list.sort((a, b) => a.position - b.position);
  }
}

/** Atrasada = tem prazo no passado e não foi concluída. */
export function isOverdue(t: Pick<TaskRow, "due_date" | "completed_at">, today = todayFn()): boolean {
  return !!t.due_date && !t.completed_at && t.due_date < today;
}

/**
 * Padrões de demanda nova: começa no dia em que foi criada (ou no prazo, se o prazo já passou)
 * e, sem responsável escolhido, quem criou fica como responsável.
 */
export function newTaskDefaults<
  T extends { start_date: string | null; due_date: string | null; assignees: string[] },
>(input: T, creatorId: string, day: string): T {
  const start = input.start_date || (input.due_date && input.due_date < day ? input.due_date : day);
  return { ...input, start_date: start, assignees: input.assignees.length ? input.assignees : [creatorId] };
}

// ---------- O que aparece em cada demanda (calendário) ----------
export interface TaskDisplay {
  client: boolean;
  label: boolean;
  status: boolean;
  done: boolean;
}
export const DEFAULT_DISPLAY: TaskDisplay = { client: true, label: false, status: false, done: true };
export const DISPLAY_OPTIONS: { key: keyof TaskDisplay; label: string }[] = [
  { key: "client", label: "Cliente" },
  { key: "label", label: "Etiqueta" },
  { key: "status", label: "Status (coluna)" },
  { key: "done", label: "Caixinha de concluída" },
];

/** Lê a preferência salva, ignorando o que estiver fora do formato. */
export function readDisplay(raw: string | null): TaskDisplay {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Record<keyof TaskDisplay, unknown>>;
    return {
      client: typeof v.client === "boolean" ? v.client : DEFAULT_DISPLAY.client,
      label: typeof v.label === "boolean" ? v.label : DEFAULT_DISPLAY.label,
      status: typeof v.status === "boolean" ? v.status : DEFAULT_DISPLAY.status,
      done: typeof v.done === "boolean" ? v.done : DEFAULT_DISPLAY.done,
    };
  } catch {
    return DEFAULT_DISPLAY;
  }
}

// ---------- Marcar como concluída ----------

export type DonePlan = { columnId: string } | { completed: boolean };

/**
 * Decide como marcar/desmarcar uma demanda como concluída sem quebrar o quadro:
 * - marcar: vai para a coluna de concluídas do quadro (se existir); senão só marca a data;
 * - desmarcar: se estava na coluna de concluídas, volta para a primeira coluna em aberto; senão só limpa a data.
 */
export function planDone(
  columns: { id: string; position: number; is_done: boolean }[],
  currentColumnId: string,
  done: boolean,
): DonePlan {
  const sorted = [...columns].sort((a, b) => a.position - b.position);
  const current = sorted.find((c) => c.id === currentColumnId);
  if (done) {
    if (current?.is_done) return { completed: true };
    const doneCol = sorted.find((c) => c.is_done);
    return doneCol ? { columnId: doneCol.id } : { completed: true };
  }
  if (current?.is_done) {
    const open = sorted.find((c) => !c.is_done);
    if (open) return { columnId: open.id };
  }
  return { completed: false };
}
