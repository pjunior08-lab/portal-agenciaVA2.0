/** Métricas das redes do cliente: tipos e contas (sem acesso à rede, para dar para testar). */

export type PostFormat = "reels" | "carrossel" | "estatico" | "video";

export const FORMAT_LABELS: Record<PostFormat, string> = {
  reels: "Reels",
  carrossel: "Carrossel",
  estatico: "Estático",
  video: "Vídeo",
};

/** Números de um post (estatísticas da Meta). Nulo = a Meta não devolveu. */
export interface PostInsights {
  reach: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saved: number | null;
  interactions: number | null;
  profileVisits: number | null;
  follows: number | null;
  /** só Reels: tempo médio assistido, em milissegundos */
  avgWatchMs: number | null;
  /** só Reels: % de quem pulou nos primeiros 3 segundos */
  skipRate: number | null;
}

export interface RecentPost {
  id: string;
  caption: string;
  permalink: string | null;
  thumbnail: string | null;
  timestamp: string;
  likes: number;
  comments: number;
  shares?: number;
  format?: PostFormat | null;
  insights?: PostInsights | null;
}

/** Tipo do criativo a partir dos campos da Meta (media_type + media_product_type). */
export function formatOf(mediaType: string | undefined, productType: string | undefined): PostFormat | null {
  if (productType === "REELS") return "reels";
  if (mediaType === "CAROUSEL_ALBUM") return "carrossel";
  if (mediaType === "IMAGE") return "estatico";
  if (mediaType === "VIDEO") return "video";
  return null;
}

/** Métricas pedidas para cada tipo (a Meta recusa a lista inteira se tiver uma que não vale para o tipo). */
export function metricsFor(format: PostFormat | null): string[] {
  const common = ["reach", "views", "likes", "comments", "shares", "saved", "total_interactions"];
  if (format === "reels") return [...common, "ig_reels_avg_watch_time", "reels_skip_rate"];
  return [...common, "profile_visits", "follows"];
}
export const BASIC_METRICS = ["reach", "likes", "comments", "shares", "saved", "total_interactions"];

/** Lê a resposta de /{media}/insights (vem em values[0].value ou total_value.value). */
export function parsePostInsights(
  data: { name: string; values?: { value?: number }[]; total_value?: { value?: number } }[] | undefined,
): PostInsights {
  const get = (name: string) => {
    const d = data?.find((x) => x.name === name);
    const v = d?.total_value?.value ?? d?.values?.[0]?.value;
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  return {
    reach: get("reach"),
    views: get("views"),
    likes: get("likes"),
    comments: get("comments"),
    shares: get("shares"),
    saved: get("saved"),
    interactions: get("total_interactions"),
    profileVisits: get("profile_visits"),
    follows: get("follows"),
    avgWatchMs: get("ig_reels_avg_watch_time"),
    skipRate: get("reels_skip_rate"),
  };
}

const pct = (part: number | null, whole: number | null) =>
  part == null || !whole ? null : Math.round((part / whole) * 1000) / 10;

/** Taxas de um post sobre o alcance (como o Instagram mostra) e a retenção inicial dos Reels. */
export function postRates(i: PostInsights | null | undefined) {
  if (!i) return { engagement: null, saves: null, shares: null, hold3s: null };
  return {
    engagement: pct(i.interactions, i.reach),
    saves: pct(i.saved, i.reach),
    shares: pct(i.shares, i.reach),
    // quem NÃO pulou nos primeiros 3 segundos
    hold3s: i.skipRate == null ? null : Math.round((100 - i.skipRate) * 10) / 10,
  };
}

export interface FormatRow {
  format: PostFormat;
  count: number;
  avgReach: number | null;
  avgInteractions: number | null;
  avgEngagement: number | null;
  avgSaves: number | null;
  avgWatchMs: number | null;
  avgHold3s: number | null;
}

/** Comparativo por tipo de criativo (só posts com estatísticas). */
export function byFormat(posts: RecentPost[]): FormatRow[] {
  const avg = (xs: (number | null)[]) => {
    const v = xs.filter((x): x is number => x != null);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };
  const groups = new Map<PostFormat, RecentPost[]>();
  for (const p of posts) if (p.format && p.insights) groups.set(p.format, [...(groups.get(p.format) ?? []), p]);
  return (Object.keys(FORMAT_LABELS) as PostFormat[])
    .filter((f) => groups.has(f))
    .map((f) => {
      const list = groups.get(f)!;
      return {
        format: f,
        count: list.length,
        avgReach: avg(list.map((p) => p.insights!.reach)),
        avgInteractions: avg(list.map((p) => p.insights!.interactions)),
        avgEngagement: avg(list.map((p) => postRates(p.insights).engagement)),
        avgSaves: avg(list.map((p) => postRates(p.insights).saves)),
        avgWatchMs: f === "reels" ? avg(list.map((p) => p.insights!.avgWatchMs)) : null,
        avgHold3s: f === "reels" ? avg(list.map((p) => postRates(p.insights).hold3s)) : null,
      };
    });
}

export const seconds = (ms: number | null) => (ms == null ? "—" : `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`);
export const percent = (v: number | null) => (v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);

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
