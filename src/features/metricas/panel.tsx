import Link from "next/link";
import { BarChart3, ChevronLeft, ChevronRight, ExternalLink, TriangleAlert } from "lucide-react";
import { EmptyState, SectionCard } from "@/components/ui";
import { NETWORKS } from "@/features/aprovacoes/schemas";
import type { SocialNetworkT } from "@/lib/supabase/database.types";
import {
  FORMAT_LABELS,
  byFormat,
  compact,
  engagement,
  monthLabel,
  percent,
  seconds,
  type AccountMetrics,
  type FormatRow,
  type MonthReport,
} from "./schemas";
import { PostsGrid } from "./posts-grid";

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
          {byFormat(m.recent).length > 0 && <FormatTable rows={byFormat(m.recent)} />}
          {m.recent.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted">Últimos posts · clique para ver os números de cada um</p>
              <PostsGrid posts={m.recent} network={m.network} />
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

/** Comparativo por tipo de criativo (Reels, Carrossel, Estático...). */
function FormatTable({ rows }: { rows: FormatRow[] }) {
  const reels = rows.some((r) => r.format === "reels");
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-muted">Por tipo de criativo (últimos posts)</p>
      <div className="overflow-x-auto rounded-xl bg-surface-2">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-[11px] text-muted">
              <th className="px-3 py-2 font-medium">Tipo</th>
              <th className="px-3 py-2 font-medium">Posts</th>
              <th className="px-3 py-2 font-medium">Alcance médio</th>
              <th className="px-3 py-2 font-medium">Interações médias</th>
              <th className="px-3 py-2 font-medium">Engajamento</th>
              <th className="px-3 py-2 font-medium">Salvamento</th>
              {reels && <th className="px-3 py-2 font-medium">Tempo assistido</th>}
              {reels && <th className="px-3 py-2 font-medium">Retenção 3 s</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.format} className="border-t border-line tabular-nums">
                <td className="px-3 py-2 font-medium">{FORMAT_LABELS[r.format]}</td>
                <td className="px-3 py-2">{r.count}</td>
                <td className="px-3 py-2">{compact(r.avgReach)}</td>
                <td className="px-3 py-2">{compact(r.avgInteractions)}</td>
                <td className="px-3 py-2">{percent(r.avgEngagement)}</td>
                <td className="px-3 py-2">{percent(r.avgSaves)}</td>
                {reels && <td className="px-3 py-2">{r.format === "reels" ? seconds(r.avgWatchMs) : "—"}</td>}
                {reels && <td className="px-3 py-2">{r.format === "reels" ? percent(r.avgHold3s) : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-[10px] text-muted-2">Taxas sobre o alcance de cada post.</p>
    </div>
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
