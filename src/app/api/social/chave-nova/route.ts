import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { planRewrap } from "@/features/social/meta/rewrap";

/**
 * Troca única da chave das conexões da Meta: decifra com SOCIAL_TOKEN_KEY e cifra com
 * SOCIAL_TOKEN_KEY_NEXT. Protegida pelo segredo do agendador; sem SOCIAL_TOKEN_KEY_NEXT, não faz nada.
 */
export const maxDuration = 26;

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const validKey = (k: string | undefined) => !!k && Buffer.from(k, "base64").length === 32;

export async function POST(req: NextRequest) {
  const secret = process.env.SOCIAL_CRON_SECRET ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  if (secret.length < 32 || !same(got, secret)) return NextResponse.json({ ok: false }, { status: 401 });
  const current = process.env.SOCIAL_TOKEN_KEY;
  const next = process.env.SOCIAL_TOKEN_KEY_NEXT;
  if (!validKey(current) || !validKey(next) || current === next)
    return NextResponse.json({ ok: false, erro: "chaves" }, { status: 503 });

  const env = requireSupabaseEnv();
  const supabase = createClient<Database>(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("social_tokens_export", { secret });
  if (error) return NextResponse.json({ ok: false, erro: "export" }, { status: 500 });

  const plan = planRewrap(data ?? [], current!, next!);
  let saved = 0;
  if (plan.items.length) {
    const r = await supabase.rpc("social_tokens_rewrap", { secret, items: plan.items });
    if (r.error) return NextResponse.json({ ok: false, erro: "rewrap" }, { status: 500 });
    saved = r.data ?? 0;
  }
  // só contagens: nada de token na resposta
  return NextResponse.json({
    ok: plan.failed.length === 0,
    total: (data ?? []).length,
    trocadas: saved,
    ja_na_nova: plan.alreadyNew,
    falharam: plan.failed.length,
  });
}
