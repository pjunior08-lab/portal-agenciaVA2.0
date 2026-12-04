import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { z } from "zod";
import { requireSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/lib/supabase/database.types";
import { pushPayload, vapidConfig } from "@/features/push/server";

// chamada pelo banco quando nasce uma notificação para alguém com push ativo
export const maxDuration = 15;

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const bodySchema = z.object({ id: z.string().uuid() });

export async function POST(req: NextRequest) {
  const secret = process.env.SOCIAL_CRON_SECRET ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  if (secret.length < 32 || !same(got, secret)) return NextResponse.json({ ok: false }, { status: 401 });
  const vapid = vapidConfig();
  if (!vapid) return NextResponse.json({ ok: false, erro: "push não configurado" }, { status: 503 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  const env = requireSupabaseEnv();
  // sem sessão: as funções do banco conferem o mesmo segredo
  const supabase = createClient<Database>(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: targets, error } = await supabase.rpc("push_targets", { secret, notif: parsed.data.id });
  if (error) return NextResponse.json({ ok: false, erro: "alvos" }, { status: 500 });

  let sent = 0;
  await Promise.all(
    (targets ?? []).map(async (t) => {
      try {
        await webpush.sendNotification(
          { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          pushPayload({ id: parsed.data.id, title: t.title, body: t.body, link: t.link }),
          { vapidDetails: vapid, TTL: 60 * 60 * 24, urgency: "high", topic: parsed.data.id.replace(/-/g, "").slice(0, 32) },
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        // aparelho desinstalou o app ou tirou a permissão
        if (status === 404 || status === 410) await supabase.rpc("push_drop", { secret, ep: t.endpoint });
        else console.error("[push]", status, (e as Error).message);
      }
    }),
  );
  return NextResponse.json({ ok: true, enviados: sent });
}
