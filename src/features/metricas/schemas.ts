/** Métricas das redes do cliente: tipos e contas (sem acesso à rede, para dar para testar). */

export interface RecentPost {
  id: string;
  caption: string;
  permalink: string | null;
  thumbnail: string | null;
  timestamp: string;
  likes: number;
  comments: number;
  shares?: number;
}

export interface AccountMetrics {
  accountId: string;
  network: "instagram" | "facebook";
  username: string;
  picture: string | null;
  followers: number | null;
  postsCount: number | null;
  /** últimos 30 dias, quando a Meta libera as estatísticas (permissões de insights) */
  reach30: number | null;
  interactions30: number | null;
  profileViews30: number | null;
  recent: RecentPost[];
  /** aviso para mostrar quando parte dos números não veio */
  notice: string | null;
  error: string | null;
}

/** Média de interações (curtidas + comentários + compartilhamentos) por post e taxa sobre os seguidores. */
export function engagement(recent: RecentPost[], followers: number | null): { perPost: number | null; rate: number | null } {
  if (!recent.length) return { perPost: null, rate: null };
  const total = recent.reduce((s, p) => s + p.likes + p.comments + (p.shares ?? 0), 0);
  const perPost = Math.round((total / recent.length) * 10) / 10;
  const rate = followers && followers > 0 ? Math.round((perPost / followers) * 10000) / 100 : null;
  return { perPost, rate };
}

/** Soma o valor de uma métrica no formato "total_value" da Graph API. */
export function insightTotal(data: { name: string; total_value?: { value?: number } }[] | undefined, name: string): number | null {
  const v = data?.find((d) => d.name === name)?.total_value?.value;
  return typeof v === "number" ? v : null;
}

/** Só links https (posts e fotos que vêm da Meta). */
export const safeUrl = (u: string | null | undefined) => (u && u.startsWith("https://") ? u : null);

export const compact = (n: number | null) =>
  n == null ? "—" : new Intl.NumberFormat("pt-BR", { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);

export interface MonthReport {
  sent: number;
  approved: number;
  changes: number;
  published: { title: string; network: string; published_at: string; permalink: string | null }[];
}

export const EMPTY_REPORT: MonthReport = { sent: 0, approved: 0, changes: 0, published: [] };

/** Confere o JSON que vem do banco (client_month_report). */
export function parseReport(raw: unknown): MonthReport {
  const r = (raw ?? {}) as Partial<MonthReport>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    sent: n(r.sent),
    approved: n(r.approved),
    changes: n(r.changes),
    published: Array.isArray(r.published)
      ? r.published.filter((p) => p && typeof p.title === "string").map((p) => ({ ...p, permalink: safeUrl(p.permalink) }))
      : [],
  };
}

/** "2026-12" → 1º dia do mês; valor inválido ou futuro vira o mês atual. */
export function monthParam(raw: string | undefined, todayIso: string): string {
  const cur = todayIso.slice(0, 7);
  const m = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) && raw <= cur ? raw : cur;
  return `${m}-01`;
}

export const monthLabel = (first: string) =>
  new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T12:00:00Z`));
