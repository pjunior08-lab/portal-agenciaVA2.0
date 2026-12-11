import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Lock } from "lucide-react";
import { Card, EmptyState, ErrorState, PrintButton } from "@/components/ui";
import { memberCan, requireMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DESTINATIONS, FORMATS, shootDateLabel, timeRange } from "@/features/captacao/schemas";
import { loadPeopleAndClients, parseScenes } from "../../data";

export const metadata: Metadata = { title: "Roteiro da captação" };

/** Documento da captação: roteiros e checklist para levar no dia (imprimir ou salvar em PDF). */
export default async function ShootScriptPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireMember();
  if (!memberCan(ctx, "captacao")) {
    return (
      <Card>
        <EmptyState icon={Lock} title="Sem acesso" description="Peça a um administrador para liberar a Captação." />
      </Card>
    );
  }
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [shoot, items, base] = await Promise.all([
    supabase
      .from("shoots")
      .select("id, shoot_date, start_time, end_time, location, notes, team, status, clients(name)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("shoot_items")
      .select("id, destination, format, title, script, scenes, notes")
      .eq("shoot_id", id)
      .order("position")
      .order("created_at"),
    loadPeopleAndClients(ctx),
  ]);
  if (shoot.error || items.error) return <ErrorState description="Não foi possível montar o documento. Recarregue a página." />;
  if (!shoot.data) notFound();
  const s = shoot.data;
  const client = (Array.isArray(s.clients) ? s.clients[0] : s.clients)?.name ?? "Cliente";
  const team = s.team.map((u) => base.people.find((p) => p.id === u)?.name).filter(Boolean);
  const list = (items.data ?? []).map((i) => ({ ...i, scenes: parseScenes(i.scenes) }));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 print:max-w-none print:text-[12px]">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Link href={`/captacao/${s.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-4" aria-hidden /> Voltar para a captação
        </Link>
        <span className="flex-1" />
        <PrintButton />
      </div>

      <article className="flex flex-col gap-5 rounded-card bg-surface p-6 print:rounded-none print:p-0">
        <header className="border-b border-line pb-4">
          <p className="text-xs tracking-wide text-muted uppercase">Roteiro de captação</p>
          <h1 className="text-2xl font-semibold">{client}</h1>
          <p className="mt-1 text-sm">{shootDateLabel(s.shoot_date)}</p>
          <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 print:grid-cols-2">
            <div>
              <dt className="inline text-muted">Horário: </dt>
              <dd className="inline">{timeRange(s.start_time, s.end_time)}</dd>
            </div>
            <div>
              <dt className="inline text-muted">Local: </dt>
              <dd className="inline">{s.location || "—"}</dd>
            </div>
            <div className="sm:col-span-2 print:col-span-2">
              <dt className="inline text-muted">Equipe: </dt>
              <dd className="inline">{team.length ? team.join(", ") : "—"}</dd>
            </div>
          </dl>
          {s.notes && <p className="mt-2 text-sm whitespace-pre-wrap">{s.notes}</p>}
        </header>

        {list.length === 0 && <p className="text-sm text-muted">Nenhum conteúdo cadastrado nesta captação ainda.</p>}

        {(["feed", "stories"] as const).map((dest) => {
          const group = list.filter((i) => i.destination === dest);
          if (!group.length) return null;
          return (
            <section key={dest} className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold">
                {DESTINATIONS[dest]} <span className="text-sm font-normal text-muted">({group.length})</span>
              </h2>
              {group.map((item, n) => (
                <div key={item.id} className="break-inside-avoid rounded-md border border-line p-4">
                  <p className="text-xs text-muted">
                    {n + 1}. {FORMATS[item.format as keyof typeof FORMATS]}
                  </p>
                  <h3 className="font-semibold">{item.title}</h3>
                  {item.script && <p className="mt-2 text-sm whitespace-pre-wrap">{item.script}</p>}
                  {item.scenes.length > 0 && (
                    <>
                      <p className="mt-3 text-xs font-medium text-muted">O que gravar</p>
                      <ul className="mt-1 flex flex-col gap-1 text-sm">
                        {item.scenes.map((sc, k) => (
                          <li key={k} className="flex items-start gap-2">
                            <span aria-hidden className="mt-0.5 inline-grid size-3.5 shrink-0 place-items-center rounded-sm border border-ink text-[10px] leading-none">
                              {sc.done ? "✓" : ""}
                            </span>
                            <span>{sc.text}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {item.notes && <p className="mt-2 text-xs whitespace-pre-wrap text-muted">Obs.: {item.notes}</p>}
                </div>
              ))}
            </section>
          );
        })}
      </article>
    </div>
  );
}
