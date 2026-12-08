import Link from "next/link";
import { CalendarClock, CheckCircle2, ExternalLink, Hourglass, Send } from "lucide-react";
import { Badge, EmptyState, SectionCard, StatCard } from "@/components/ui";
import { NETWORKS, PUBLICATION_STATUS, STATUS } from "@/features/aprovacoes/schemas";
import type { ApprovalStatusT, PublicationStatusT, SocialNetworkT } from "@/lib/supabase/database.types";

export interface ContentPost {
  id: string;
  title: string;
  kind: string;
  status: ApprovalStatusT;
  networks: SocialNetworkT[];
  scheduled_at: string | null;
  sent_at: string;
  round: number;
}

export interface ContentPublication {
  id: string;
  title: string;
  network: SocialNetworkT;
  status: PublicationStatusT;
  scheduled_at: string;
  published_at: string | null;
  permalink: string | null;
  last_error: string | null;
}

const fmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
const day = (iso: string | null) => (iso ? fmt.format(new Date(iso)).replace(",", " às") : "sem data");

/** Aba "Conteúdo" do cliente: o que está em aprovação e o que foi/será publicado nas redes. */
export function ContentPanel({
  posts,
  publications,
  canSeePosts,
  canSeePublications,
  now,
}: {
  posts: ContentPost[];
  publications: ContentPublication[];
  canSeePosts: boolean;
  canSeePublications: boolean;
  now: string;
}) {
  const waiting = posts.filter((p) => p.status === "enviado" || p.status === "em_analise").length;
  const changes = posts.filter((p) => p.status === "alteracoes").length;
  const upcoming = publications.filter((p) => p.status === "agendado" && p.scheduled_at >= now).length;
  const monthStart = now.slice(0, 7);
  const publishedMonth = publications.filter((p) => p.status === "publicado" && (p.published_at ?? "").slice(0, 7) === monthStart).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Aguardando o cliente" value={canSeePosts ? waiting : "—"} icon={Hourglass} />
        <StatCard label="Pedindo alterações" value={canSeePosts ? changes : "—"} icon={Send} />
        <StatCard label="Agendados" value={canSeePublications ? upcoming : "—"} icon={CalendarClock} />
        <StatCard label="Publicados no mês" value={canSeePublications ? publishedMonth : "—"} icon={CheckCircle2} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="Na aprovação"
          description="Posts e materiais enviados para o cliente aprovar."
          action={
            canSeePosts && (
              <Link href="/aprovacoes" className="text-xs font-medium text-brand-strong hover:underline">
                Abrir Aprovação
              </Link>
            )
          }
        >
          {!canSeePosts ? (
            <EmptyState icon={Hourglass} title="Sem acesso à Aprovação" description="Peça a um administrador para liberar o módulo." />
          ) : posts.length === 0 ? (
            <EmptyState icon={Hourglass} title="Nada enviado ainda" description="Os posts deste cliente aparecem aqui quando entram na Aprovação." />
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {posts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.title}</span>
                    <span className="block text-xs text-muted">
                      {p.networks.length ? p.networks.map((n) => NETWORKS[n]).join(" · ") : "Sem rede definida"}
                      {" · "}
                      {p.scheduled_at ? `para ${day(p.scheduled_at)}` : `enviado ${day(p.sent_at)}`}
                      {p.round > 1 ? ` · ${p.round}ª rodada` : ""}
                    </span>
                  </span>
                  <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Publicações"
          description="O que foi agendado ou publicado nas redes."
          action={
            canSeePublications && (
              <Link href="/social" className="text-xs font-medium text-brand-strong hover:underline">
                Abrir Social
              </Link>
            )
          }
        >
          {!canSeePublications ? (
            <EmptyState icon={CalendarClock} title="Sem acesso ao Social" description="Peça a um administrador para liberar o módulo." />
          ) : publications.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Nenhuma publicação" description="Posts aprovados e agendados para as redes aparecem aqui." />
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {publications.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.title}</span>
                    <span className="block text-xs text-muted">
                      {NETWORKS[p.network]} · {p.published_at ? `publicado ${day(p.published_at)}` : `agendado para ${day(p.scheduled_at)}`}
                    </span>
                    {p.status === "erro" && p.last_error && <span className="block truncate text-xs text-danger">{p.last_error}</span>}
                  </span>
                  {p.permalink?.startsWith("https://") && (
                    <a
                      href={p.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-brand-strong hover:underline"
                    >
                      Ver post <ExternalLink className="size-3" aria-hidden />
                    </a>
                  )}
                  <Badge tone={PUBLICATION_STATUS[p.status].tone}>{PUBLICATION_STATUS[p.status].label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
