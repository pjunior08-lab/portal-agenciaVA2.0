"use client";

import { useState } from "react";
import { ExternalLink, Eye, Heart, MessageCircle, Share2 } from "lucide-react";
import { Modal } from "@/components/ui";
import { FORMAT_LABELS, compact, percent, postRates, seconds, type RecentPost } from "./schemas";

const dayFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
const fullFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

/** Grade dos últimos posts; clicar abre os números completos do post. */
export function PostsGrid({ posts, network }: { posts: RecentPost[]; network: "instagram" | "facebook" }) {
  const [open, setOpen] = useState<RecentPost | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {posts.map((p) => (
          <li key={p.id} className="overflow-hidden rounded-xl bg-surface-2">
            <button type="button" onClick={() => setOpen(p)} className="flex h-full w-full flex-col text-left" aria-label={`Ver números do post de ${dayFmt.format(new Date(p.timestamp))}`}>
              <span className="relative block">
                {p.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element -- imagem vem da Meta (domínio variável)
                  <img src={p.thumbnail} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                ) : (
                  <span className="flex aspect-square items-center justify-center text-xs text-muted-2">sem imagem</span>
                )}
                {p.format && (
                  <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
                    {FORMAT_LABELS[p.format]}
                  </span>
                )}
              </span>
              <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 p-2 text-[11px] text-muted">
                {p.insights?.reach != null && (
                  <span className="inline-flex items-center gap-0.5" title="Alcance">
                    <Eye className="size-3" aria-hidden /> {compact(p.insights.reach)}
                  </span>
                )}
                <span className="inline-flex items-center gap-0.5" title="Curtidas">
                  <Heart className="size-3" aria-hidden /> {compact(p.likes)}
                </span>
                <span className="inline-flex items-center gap-0.5" title="Comentários">
                  <MessageCircle className="size-3" aria-hidden /> {compact(p.comments)}
                </span>
                {p.shares != null && (
                  <span className="inline-flex items-center gap-0.5" title="Compartilhamentos">
                    <Share2 className="size-3" aria-hidden /> {compact(p.shares)}
                  </span>
                )}
                <span className="ml-auto">{dayFmt.format(new Date(p.timestamp))}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && <PostModal post={open} network={network} onClose={() => setOpen(null)} />}
    </>
  );
}

function PostModal({ post, network, onClose }: { post: RecentPost; network: "instagram" | "facebook"; onClose: () => void }) {
  const i = post.insights;
  const r = postRates(i);
  const reels = post.format === "reels";
  const rows: [string, string, string?][] = i
    ? [
        ["Alcance", compact(i.reach), "contas diferentes que viram"],
        ["Visualizações", compact(i.views), "inclui quem viu mais de uma vez"],
        ["Curtidas", compact(i.likes ?? post.likes)],
        ["Comentários", compact(i.comments ?? post.comments)],
        ["Compartilhamentos", compact(i.shares)],
        ["Salvamentos", compact(i.saved)],
        ["Interações", compact(i.interactions), "curtidas, comentários, salvamentos e compartilhamentos"],
        ["Taxa de engajamento", percent(r.engagement), "interações ÷ alcance"],
        ["Taxa de salvamento", percent(r.saves), "salvamentos ÷ alcance"],
        ["Taxa de compartilhamento", percent(r.shares), "compartilhamentos ÷ alcance"],
        ...(reels
          ? ([
              ["Tempo médio assistido", seconds(i.avgWatchMs)],
              ["Retenção nos 3 primeiros segundos", percent(r.hold3s), "quem não pulou o Reels no começo"],
            ] as [string, string, string?][])
          : ([
              ["Visitas ao perfil", compact(i.profileVisits), "vindas deste post"],
              ["Novos seguidores", compact(i.follows), "vindos deste post"],
            ] as [string, string, string?][])),
      ]
    : [
        ["Curtidas / reações", compact(post.likes)],
        ["Comentários", compact(post.comments)],
        ...(post.shares != null ? ([["Compartilhamentos", compact(post.shares)]] as [string, string, string?][]) : []),
      ];
  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title={post.format ? FORMAT_LABELS[post.format] : "Post"} accent={fullFmt.format(new Date(post.timestamp))} size="md">
      <div className="flex flex-col gap-4">
        <div className="flex gap-3">
          {post.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element -- imagem vem da Meta
            <img src={post.thumbnail} alt="" className="size-20 shrink-0 rounded-xl object-cover" />
          )}
          <div className="min-w-0 text-sm">
            {post.caption && <p className="line-clamp-3 text-muted">{post.caption}</p>}
            {post.permalink && (
              <a href={post.permalink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-strong hover:underline">
                Abrir no {network === "instagram" ? "Instagram" : "Facebook"} <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
          </div>
        </div>
        {!i && network === "instagram" && (
          <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">
            A Meta não liberou o alcance e os demais números deste post. Confira se as permissões de estatísticas estão no app da Meta e reconecte a conta.
          </p>
        )}
        {rows.length > 0 && (
          <dl className="grid grid-cols-2 gap-2">
            {rows.map(([label, value, hint]) => (
              <div key={label} className="rounded-xl bg-surface-2 p-3">
                <dt className="text-[11px] text-muted">{label}</dt>
                <dd className="text-base font-medium tabular-nums">{value}</dd>
                {hint && <dd className="text-[10px] text-muted-2">{hint}</dd>}
              </div>
            ))}
          </dl>
        )}
        {reels && i && (
          <p className="text-[11px] text-muted-2">
            A Meta não entrega a curva completa de retenção do Reels pela integração; o que ela libera é o tempo médio assistido e quantos pularam nos 3 primeiros segundos.
          </p>
        )}
      </div>
    </Modal>
  );
}
