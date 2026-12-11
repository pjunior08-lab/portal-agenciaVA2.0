import type { Metadata } from "next";
import { Clapperboard, Lock } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, EmptyState, ErrorState } from "@/components/ui";
import { memberCan, requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ShootsApp } from "./shoots-app";
import { loadPeopleAndClients, parseScenes, todaySP } from "./data";

export const metadata: Metadata = { title: "Captação" };

export default async function CaptacaoPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const ctx = await requireMember();
  if (!memberCan(ctx, "captacao")) {
    return (
      <>
        <PageHeader title="Captação" icon={Clapperboard} />
        <Card>
          <EmptyState icon={Lock} title="Sem acesso" description="Peça a um administrador para liberar a Captação." />
        </Card>
      </>
    );
  }
  const { cliente } = await searchParams;
  const supabase = await createClient();
  const [shoots, base] = await Promise.all([
    supabase
      .from("shoots")
      .select("id, client_id, shoot_date, start_time, end_time, location, notes, team, status, clients(name), shoot_items(destination, scenes)")
      .eq("agency_id", ctx.agency.id)
      .order("shoot_date", { ascending: false })
      .limit(200),
    loadPeopleAndClients(ctx),
  ]);
  if (shoots.error) return <ErrorState description="Não foi possível carregar as captações. Recarregue a página." />;

  return (
    <ShootsApp
      today={todaySP()}
      canEdit={memberCan(ctx, "captacao", "editar")}
      userId={ctx.userId}
      clients={base.clients}
      people={base.people}
      initialClient={cliente ?? ""}
      shoots={(shoots.data ?? []).map((s) => {
        const c = Array.isArray(s.clients) ? s.clients[0] : s.clients;
        const items = (s.shoot_items ?? []) as { destination: string; scenes: unknown }[];
        const scenes = items.flatMap((i) => parseScenes(i.scenes));
        return {
          id: s.id,
          client_id: s.client_id,
          clientName: c?.name ?? "Cliente",
          shoot_date: s.shoot_date,
          start_time: s.start_time,
          end_time: s.end_time,
          location: s.location,
          notes: s.notes,
          team: s.team,
          status: s.status,
          feedCount: items.filter((i) => i.destination === "feed").length,
          storiesCount: items.filter((i) => i.destination === "stories").length,
          scenesDone: scenes.filter((x) => x.done).length,
          scenesTotal: scenes.length,
        };
      })}
    />
  );
}
