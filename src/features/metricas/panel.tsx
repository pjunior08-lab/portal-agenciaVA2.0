import Link from "next/link";
import { BarChart3, ChevronLeft, ChevronRight, ExternalLink, Heart, MessageCircle, Share2, TriangleAlert } from "lucide-react";
import { EmptyState, SectionCard } from "@/components/ui";
import { NETWORKS } from "@/features/aprovacoes/schemas";
import type { SocialNetworkT } from "@/lib/supabase/database.types";
import { compact, engagement, monthLabel, type AccountMetrics, type MonthReport } from "./schemas";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Cartão de uma rede conectada: seguidores, alcance (se liberado), engajamento e últimos posts. */
function AccountCard({ m }: { m: AccountMetrics }) {
  const eng = engagement(m.recent, m.followers);
  return (
    <SectionCard
      title={`${m.network === "instagram" ? "Instagram" : "Facebook"} · ${m.username}`}
      description={m.network === "instagram" ? "Perfil profissional" : "Página"}
    >
      {m.error ? (
        <p className="flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-sm text-danger">
          <TriangleAlert className="size-4 shrink-0" aria-hidden /> {m.error}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className={`grid grid-cols-2 gap-3 ${m.network === "instagram" ? "sm:grid-cols-3 lg:grid-cols-5" : "sm:grid-cols-3"}`}>
            <Metric label="Seguidores" value={compact(m.followers)} />
            {m.network === "instagram" && <Metric label="Alcance (30 dias)" value={compact(m.reach30)} />}
            {m.network === "instagram" && <Metric label="Interações (30 dias)" value={compact(m.interactions30)} />}
            <Metric label="Média por post" value={eng.perPost == null ? "—" : compact(eng.perPost)} hint="curtidas + comentários" />
            <Metric label="Engajamento" value={eng.rate == null ? "—" : `${eng.rate.toLocaleString("pt-BR")}%`} hint="média por post ÷ seguidores" />
          </div>
          {m.notice && <p className="text-xs text-muted">{m.notice}</p>}
          {m.recent.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Últimos posts</p>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {m.recent.map((p) => (
                  <li key={p.id} className="overflow-hidden rounded-xl bg-surface-2">
                    <a
                      href={p.permalink ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-full flex-col"
                      aria-label={p.caption || "Abrir post"}
                    >
                      {p.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element -- imagem vem da Meta (domínio variável)
                        <img src={p.thumbnail} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                      ) : (
                        <span className="flex aspect-square items-center justify-center text-xs text-muted-2">sem imagem</span>
                      )}
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 p-2 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-0.5">
                          <Heart className="size-3" aria-hidden /> {compact(p.likes)}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <MessageCircle className="size-3" aria-hidden /> {compact(p.comments)}
                        </span>
                        {p.shares != null && (
                          <span className="inline-flex items-center gap-0.5">
                            <Share2 className="size-3" aria-hidden /> {compact(p.shares)}
                          </span>
                        )}
                        <span className="ml-auto">{dayFmt.format(new Date(p.timestamp))}</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="text-lg font-medium tabular-nums">{value}</p>
      {hint && <p className="text-[10px] text-muted-2">{hint}</p>}
    </div>
  );
}

/** Resumo do mês: aprovações e publicações (vem do banco, sem depender da Meta). */
export function MonthSummary({
  report,
  month,
  hrefFor,
  isCurrent,
}: {
  report: MonthReport;
  month: string;
  /** link para outro mês (yyyy-mm) */
  hrefFor: (m: string) => string;
  isCurrent: boolean;
}) {
  const d = new Date(`${month}T12:00:00Z`);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 7);
  return (
    <SectionCard
      title={`Resumo de ${monthLabel(month)}`}
      description="Aprovações e publicações do mês."
      action={
        <span className="flex items-center gap-1">
          <Link href={hrefFor(prev)} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-surface-2" aria-label="Mês anterior">
            <ChevronLeft className="size-4" />
          </Link>
          {!isCurrent && (
            <Link href={hrefFor(next)} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-surface-2" aria-label="Próximo mês">
              <ChevronRight className="size-4" />
            </Link>
          )}
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Enviados para aprovação" value={String(report.sent)} />
        <Metric label="Aprovados" value={String(report.approved)} />
        <Metric label="Pedidos de alteração" value={String(report.changes)} />
        <Metric label="Publicados" value={String(report.published.length)} />
      </div>
      {report.published.length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-line">
          {report.published.map((p, i) => (
            <li key={`${p.published_at}-${i}`} className="flex items-center gap-2 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="text-xs text-muted">
                {NETWORKS[p.network as SocialNetworkT] ?? p.network} · {dayFmt.format(new Date(p.published_at))}
              </span>
              {p.permalink && (
                <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="text-brand-strong" aria-label={`Ver ${p.title}`}>
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** Contas conectadas (ou o aviso de que não há nenhuma). */
export function AccountsMetrics({ accounts, emptyAction }: { accounts: AccountMetrics[]; emptyAction?: React.ReactNode }) {
  if (!accounts.length) {
    return (
      <SectionCard title="Redes sociais">
        <EmptyState
          icon={BarChart3}
          title="Nenhuma rede conectada"
          description="Os números do Instagram e do Facebook aparecem aqui depois que as contas forem conectadas ao portal."
          action={emptyAction}
        />
      </SectionCard>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {accounts.map((m) => (
        <AccountCard key={m.accountId} m={m} />
      ))}
      <p className="text-[11px] text-muted-2">Números da Meta, atualizados a cada hora.</p>
    </div>
  );
}
