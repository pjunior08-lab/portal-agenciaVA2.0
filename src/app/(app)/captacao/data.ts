import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { MemberContext } from "@/lib/auth/session";
import type { Scene } from "@/features/captacao/schemas";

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
