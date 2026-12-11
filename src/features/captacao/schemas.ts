import { z } from "zod";

/** Captação de conteúdo: dia de gravação do cliente, com roteiros e checklist do que gravar. */

export const DESTINATIONS = { feed: "Feed", stories: "Stories" } as const;
export type Destination = keyof typeof DESTINATIONS;

export const FORMATS = {
  reels: "Reels",
  carrossel: "Carrossel",
  estatico: "Estático",
  video: "Vídeo",
  stories: "Stories",
} as const;
export type ShootFormat = keyof typeof FORMATS;
export type ShootDestination = keyof typeof DESTINATIONS;

export const FEED_FORMATS: ShootFormat[] = ["reels", "carrossel", "estatico", "video"];

export const SHOOT_STATUS = {
  agendada: { label: "Agendada", tone: "info" },
  realizada: { label: "Realizada", tone: "success-soft" },
  cancelada: { label: "Cancelada", tone: "neutral" },
} as const;
export type ShootStatus = keyof typeof SHOOT_STATUS;

const time = z
  .string()
  .trim()
  .refine((v) => v === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Use o formato 09:30.")
  .transform((v) => v || null);

export const shootSchema = z
  .object({
    client_id: z.string().uuid("Escolha o cliente."),
    shoot_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Escolha a data."),
    start_time: time,
    end_time: time,
    location: z.string().trim().max(300, "Até 300 caracteres."),
    notes: z.string().trim().max(5000, "Até 5.000 caracteres."),
    team: z.array(z.string().uuid()).max(30, "No máximo 30 pessoas."),
  })
  .refine((v) => !v.start_time || !v.end_time || v.end_time > v.start_time, {
    message: "O fim precisa ser depois do início.",
    path: ["end_time"],
  });
export type ShootInput = z.input<typeof shootSchema>;

export const shootStatusSchema = z.enum(["agendada", "realizada", "cancelada"]);

/** Cenas do checklist: uma por linha no formulário. */
export function scenesFromText(text: string, previous: { text: string; done: boolean }[] = []) {
  return text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\[\s?[xX]?\s?\]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 60)
    .map((t) => ({ text: t.slice(0, 200), done: previous.find((p) => p.text === t.slice(0, 200))?.done ?? false }));
}

export const itemSchema = z
  .object({
    destination: z.enum(["feed", "stories"]),
    format: z.enum(["reels", "carrossel", "estatico", "video", "stories"]),
    title: z.string().trim().min(1, "Dê um nome ao conteúdo.").max(160, "Até 160 caracteres."),
    script: z.string().max(10000, "Roteiro muito longo (até 10.000 caracteres)."),
    scenes_text: z.string().max(12000, "Checklist muito longo."),
    notes: z.string().trim().max(2000, "Até 2.000 caracteres."),
  })
  .refine((v) => (v.destination === "stories") === (v.format === "stories"), {
    message: "Stories usa o formato Stories; o Feed usa Reels, Carrossel, Estático ou Vídeo.",
    path: ["format"],
  });
export type ItemInput = z.input<typeof itemSchema>;

export const EMPTY_ITEM: ItemInput = { destination: "feed", format: "reels", title: "", script: "", scenes_text: "", notes: "" };

export interface Scene {
  text: string;
  done: boolean;
}

/** Progresso do checklist (cenas gravadas ÷ total). */
export function progress(items: { scenes: Scene[] }[]) {
  const all = items.flatMap((i) => i.scenes);
  const done = all.filter((s) => s.done).length;
  return { done, total: all.length, percent: all.length ? Math.round((done / all.length) * 100) : 0 };
}

/** Separa as captações em hoje, próximas e anteriores (pela data de São Paulo). */
export function groupShoots<T extends { shoot_date: string; start_time: string | null }>(list: T[], today: string) {
  const byTime = (a: T, b: T) => a.shoot_date.localeCompare(b.shoot_date) || (a.start_time ?? "").localeCompare(b.start_time ?? "");
  return {
    today: list.filter((s) => s.shoot_date === today).sort(byTime),
    upcoming: list.filter((s) => s.shoot_date > today).sort(byTime),
    past: list.filter((s) => s.shoot_date < today).sort((a, b) => byTime(b, a)),
  };
}

const dateFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "UTC" });
export const shootDateLabel = (d: string) => {
  const t = dateFmt.format(new Date(`${d}T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export const timeRange = (s: string | null, e: string | null) =>
  s ? `${s.slice(0, 5)}${e ? `–${e.slice(0, 5)}` : ""}` : "Horário a definir";
