import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MemberContext } from "@/lib/auth/session";
import { FORMATS, type Scene } from "@/features/captacao/schemas";
import { detectFormat, needsShoot } from "@/features/captacao/from-task";
import { inWeek, weekStart } from "@/features/demandas/schemas";

export interface ShootRow {
  id: string;
  client_id: string;
  clientName: string;
  shoot_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string;
  notes: string;
  team: string[];
  status: "agendada" | "realizada" | "cancelada";
}

export interface ShootItemRow {
  id: string;
  destination: "feed" | "stories";
  format: "reels" | "carrossel" | "estatico" | "video" | "stories";
  title: string;
  script: string;
  scenes: Scene[];
  notes: string;
  source_task_id: string | null;
  /** quadro da demanda de origem (para o link "Abrir demanda") */
  sourceBoardId?: string | null;
}

export interface Person {
  id: string;
  name: string;
}

export const todaySP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Lê só o que é cena válida (o banco guarda JSON). */
export function parseScenes(raw: unknown): Scene[] {
  return Array.isArray(raw)
    ? raw
        .filter((s): s is { text: string; done?: unknown } => !!s && typeof (s as { text?: unknown }).text === "string")
        .map((s) => ({ text: s.text, done: s.done === true }))
    : [];
}

export async function loadPeopleAndClients(ctx: MemberContext) {
  const supabase = await createClient();
  const [members, clients] = await Promise.all([
    supabase
      .from("agency_members")
      .select("user_id, profiles!agency_members_user_id_fkey(full_name, email)")
      .eq("agency_id", ctx.agency.id)
      .eq("status", "ativo"),
    supabase.from("clients").select("id, name").eq("agency_id", ctx.agency.id).neq("status", "arquivado").order("name"),
  ]);
  const people: Person[] = (members.data ?? [])
    .map((m) => {
      const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      return { id: m.user_id, name: p?.full_name || p?.email || "Sem nome" };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return { people, clients: clients.data ?? [] };
}

export interface TaskCandidate {
  id: string;
  boardId: string;
  title: string;
  column: string;
  format: string;
  start_date: string | null;
  due_date: string | null;
  /** sugerido: precisa de gravação (MATERIAL: Gravação…) ou são os Stories da semana da captação */
  suggested: boolean;
}

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();

/**
 * Conteúdos em aberto do cliente nas Demandas (pelo cliente da demanda ou pela etiqueta com o nome dele),
 * com a sugestão do que precisa ser gravado.
 */
export async function loadTaskCandidates(
  ctx: MemberContext,
  client: { id: string; name: string },
  shootDate: string,
): Promise<TaskCandidate[] | null> {
  const supabase = await createClient();
  const { data: labels } = await supabase.from("labels").select("id, name").eq("agency_id", ctx.agency.id);
  const name = plain(client.name);
  const labelIds = (labels ?? [])
    .filter((l) => {
      const n = plain(l.name);
      return n.length >= 3 && (name.includes(n) || n.includes(name));
    })
    .map((l) => l.id);
  const or = [`client_id.eq.${client.id}`, ...(labelIds.length ? [`label_id.in.(${labelIds.join(",")})`] : [])].join(",");
  const { data, error } = await supabase
    .from("tasks")
    .select("id, board_id, title, description, start_date, due_date, publish_at, board_columns(name)")
    .eq("agency_id", ctx.agency.id)
    .is("archived_at", null)
    .is("completed_at", null)
    .or(or)
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(200);
  if (error) return null;
  const week = weekStart(shootDate);
  return (data ?? [])
    .map((t) => {
      const col = Array.isArray(t.board_columns) ? t.board_columns[0] : t.board_columns;
      const { destination, format } = detectFormat(t.title, t.description);
      return {
        id: t.id,
        boardId: t.board_id,
        title: t.title,
        column: col?.name ?? "",
        format: FORMATS[format],
        start_date: t.start_date,
        due_date: t.due_date,
        suggested: needsShoot(t.description) || (destination === "stories" && inWeek(t, week)),
      };
    })
    .sort((a, b) => Number(b.suggested) - Number(a.suggested));
}
