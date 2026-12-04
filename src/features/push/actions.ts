"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireMember } from "@/lib/auth/session";
import type { ActionResult } from "@/features/configuracoes/actions";

const subscriptionSchema = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }),
});

/** Liga o push neste aparelho para a pessoa logada. */
export async function savePushSubscription(input: unknown, userAgent: string): Promise<ActionResult> {
  const ctx = await requireMember();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "O navegador devolveu uma inscrição inválida. Tente de novo." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_subscribe", {
    a: ctx.agency.id,
    ep: parsed.data.endpoint,
    key_p256dh: parsed.data.keys.p256dh,
    key_auth: parsed.data.keys.auth,
    ua: String(userAgent ?? "").slice(0, 300),
  });
  if (error) return { ok: false, error: "Não foi possível ativar. Tente de novo." };
  return { ok: true };
}

/** Desliga o push neste aparelho. */
export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  await requireMember();
  if (!z.string().url().safeParse(endpoint).success) return { ok: true };
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}
