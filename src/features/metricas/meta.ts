import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { decryptToken } from "@/features/social/meta/crypto";
import { MetaError, graphGet } from "@/features/social/meta/graph";
import {
  BASIC_METRICS,
  formatOf,
  insightTotal,
  metricsFor,
  parsePostInsights,
  safeUrl,
  type AccountMetrics,
  type PostInsights,
  type RecentPost,
} from "./schemas";

export interface MetricAccountRow {
  id: string;
  network: string;
  username: string | null;
  external_id: string | null;
  page_id: string | null;
  picture_url: string | null;
  token_encrypted: string;
}

const DAY = 86400;
const PERMISSION_CODES = new Set([10, 200, 190, 100]);

async function instagram(row: MetricAccountRow, token: string): Promise<AccountMetrics> {
  const id = row.external_id!;
  const base: AccountMetrics = {
    accountId: row.id,
    network: "instagram",
    username: row.username ?? "Instagram",
    picture: safeUrl(row.picture_url),
    followers: null,
    postsCount: null,
    reach30: null,
    interactions30: null,
    profileViews30: null,
    recent: [],
    notice: null,
    error: null,
  };
  const [profile, media] = await Promise.all([
    graphGet<{ username?: string; followers_count?: number; media_count?: number; profile_picture_url?: string }>(
      `/${id}`,
      { fields: "username,followers_count,media_count,profile_picture_url" },
      token,
    ),
    graphGet<{
      data?: {
        id: string;
        caption?: string;
        permalink?: string;
        timestamp: string;
        like_count?: number;
        comments_count?: number;
        media_url?: string;
        thumbnail_url?: string;
        media_type?: string;
        media_product_type?: string;
      }[];
    }>(
      `/${id}/media`,
      { fields: "id,caption,permalink,timestamp,like_count,comments_count,media_url,thumbnail_url,media_type,media_product_type", limit: "12" },
      token,
    ),
  ]);
  base.username = profile.username ?? base.username;
  base.picture = safeUrl(profile.profile_picture_url) ?? base.picture;
  base.followers = profile.followers_count ?? null;
  base.postsCount = profile.media_count ?? null;
  base.recent = (media.data ?? []).map(
    (m): RecentPost => ({
      id: m.id,
      caption: (m.caption ?? "").slice(0, 140),
      permalink: safeUrl(m.permalink),
      thumbnail: safeUrl(m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url),
      timestamp: m.timestamp,
      likes: m.like_count ?? 0,
      comments: m.comments_count ?? 0,
      format: formatOf(m.media_type, m.media_product_type),
    }),
  );
  // números de cada post (alcance, salvamentos, compartilhamentos, tempo assistido...)
  const perPost = await Promise.all(base.recent.map((p) => postInsights(p.id, p.format ?? null, token)));
  base.recent = base.recent.map((p, i) => ({ ...p, insights: perPost[i] }));
  // alcance e interações dos últimos 30 dias: precisam da permissão instagram_manage_insights
  try {
    const until = Math.floor(Date.now() / 1000);
    const ins = await graphGet<{ data?: { name: string; total_value?: { value?: number } }[] }>(
      `/${id}/insights`,
      {
        metric: "reach,total_interactions,profile_views",
        period: "day",
        metric_type: "total_value",
        since: String(until - 30 * DAY),
        until: String(until),
      },
      token,
    );
    base.reach30 = insightTotal(ins.data, "reach");
    base.interactions30 = insightTotal(ins.data, "total_interactions");
    base.profileViews30 = insightTotal(ins.data, "profile_views");
  } catch (e) {
    base.notice =
      e instanceof MetaError && PERMISSION_CODES.has(e.code ?? 0)
        ? "Alcance e visitas ao perfil ainda não liberados: reconecte a conta depois de adicionar a permissão de estatísticas no app da Meta."
        : "A Meta não devolveu o alcance agora. Tente mais tarde.";
  }
  return base;
}

/** Estatísticas de um post. Se a Meta recusar a lista completa, tenta só as básicas. */
async function postInsights(mediaId: string, format: RecentPost["format"], token: string): Promise<PostInsights | null> {
  type Resp = { data?: { name: string; values?: { value?: number }[]; total_value?: { value?: number } }[] };
  for (const metrics of [metricsFor(format ?? null), BASIC_METRICS]) {
    try {
      const r = await graphGet<Resp>(`/${mediaId}/insights`, { metric: metrics.join(",") }, token);
      return parsePostInsights(r.data);
    } catch {
      // tenta a lista menor
    }
  }
  return null;
}

async function facebook(row: MetricAccountRow, token: string): Promise<AccountMetrics> {
  const id = row.page_id ?? row.external_id!;
  const [page, posts] = await Promise.all([
    graphGet<{ name?: string; followers_count?: number; fan_count?: number; picture?: { data?: { url?: string } } }>(
      `/${id}`,
      { fields: "name,followers_count,fan_count,picture{url}" },
      token,
    ),
    graphGet<{
      data?: {
        id: string;
        message?: string;
        created_time: string;
        permalink_url?: string;
        full_picture?: string;
        reactions?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
        shares?: { count?: number };
      }[];
    }>(
      `/${id}/posts`,
      {
        fields: "id,message,created_time,permalink_url,full_picture,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0),shares",
        limit: "12",
      },
      token,
    ),
  ]);
  return {
    accountId: row.id,
    network: "facebook",
    username: page.name ?? row.username ?? "Facebook",
    picture: safeUrl(page.picture?.data?.url) ?? safeUrl(row.picture_url),
    followers: page.followers_count ?? page.fan_count ?? null,
    postsCount: null,
    reach30: null,
    interactions30: null,
    profileViews30: null,
    recent: (posts.data ?? []).map((p) => ({
      id: p.id,
      caption: (p.message ?? "").slice(0, 140),
      permalink: safeUrl(p.permalink_url),
      thumbnail: safeUrl(p.full_picture),
      timestamp: p.created_time,
      likes: p.reactions?.summary?.total_count ?? 0,
      comments: p.comments?.summary?.total_count ?? 0,
      shares: p.shares?.count ?? 0,
    })),
    notice: null,
    error: null,
  };
}

async function fetchMetrics(row: MetricAccountRow): Promise<AccountMetrics> {
  const token = decryptToken(row.token_encrypted);
  return row.network === "instagram" ? instagram(row, token) : facebook(row, token);
}

/** Cartão de erro (não fica guardado: na próxima visita tenta de novo). */
function errorCard(row: MetricAccountRow, e: unknown): AccountMetrics {
  const expired = e instanceof MetaError && e.code === 190;
  const detail = e instanceof MetaError ? ` (Meta: ${e.message.slice(0, 160)})` : "";
  return {
    accountId: row.id,
    network: row.network === "instagram" ? "instagram" : "facebook",
    username: row.username ?? row.network,
    picture: safeUrl(row.picture_url),
    followers: null,
    postsCount: null,
    reach30: null,
    interactions30: null,
    profileViews30: null,
    recent: [],
    notice: null,
    error: expired
      ? `A Meta encerrou a conexão desta conta. Reconecte em Redes sociais.${detail}`
      : `Não foi possível ler os números desta conta agora.${detail}`,
  };
}

export async function accountMetrics(rows: MetricAccountRow[]): Promise<AccountMetrics[]> {
  return Promise.all(
    rows
      .filter((r) => (r.network === "instagram" || r.network === "facebook") && r.external_id)
      // a chave muda quando a conta é reconectada (token novo), então os números atualizam na hora
      .map((r) => {
        const v = createHash("sha256").update(r.token_encrypted).digest("hex").slice(0, 12);
        // só resultado bom fica guardado; erro é refeito na próxima visita
        return unstable_cache(() => fetchMetrics(r), ["metricas-v3", r.id, v], { revalidate: 3600 })().catch((e) => errorCard(r, e));
      }),
  );
}
