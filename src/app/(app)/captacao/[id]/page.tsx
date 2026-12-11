import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clapperboard, Lock } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card, EmptyState, ErrorState } from "@/components/ui";
import { memberCan, requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { loadPeopleAndClients, loadTaskCandidates, parseScenes, todaySP } from "../data";
import { ShootDetail } from "./shoot-detail";

export const metadata: Metadata = { title: "Captação" };

export default async function ShootPage({ params }: { params: Promise<{ id: string }> }) {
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
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [shoot, items, base] = await Promise.all([
    supabase
      .from("shoots")
      .select("id, client_id, shoot_date, start_time, end_time, location, notes, team, status, clients(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("shoot_items")
      .select("id, destination, format, title, script, scenes, notes, source_task_id, tasks(board_id)")
      .eq("shoot_id", id)
      .order("position")
      .order("created_at"),
    loadPeopleAndClients(ctx),
  ]);
  if (shoot.error || items.error) return <ErrorState description="Não foi possível carregar a captação. Recarregue a página." />;
  if (!shoot.data) notFound();
  const s = shoot.data;
  const c = Array.isArray(s.clients) ? s.clients[0] : s.clients;
  const canEdit = memberCan(ctx, "captacao", "editar");
  // sugestões das Demandas: só para quem edita a Captação e vê as Demandas
  const canImport = canEdit && memberCan(ctx, "demandas");
  const candidates = canImport ? await loadTaskCandidates(ctx, { id: s.client_id, name: c?.name ?? "" }, s.shoot_date) : [];

  return (
    <ShootDetail
      shoot={{ ...s, clientName: c?.name ?? "Cliente" }}
      items={(items.data ?? []).map(({ tasks, ...i }) => ({
        ...i,
        scenes: parseScenes(i.scenes),
        sourceBoardId: (Array.isArray(tasks) ? tasks[0] : tasks)?.board_id ?? null,
      }))}
      candidates={canImport ? candidates : null}
      people={base.people}
      clients={base.clients}
      canEdit={canEdit}
      canCheck={canEdit || s.team.includes(ctx.userId)}
      today={todaySP()}
    />
  );
}
