"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { memberCan, requireMember, type MemberContext } from "@/lib/auth/session";
import type { ActionResult } from "@/features/configuracoes/actions";
import { credentialSchema } from "./schemas";
import { credentialsConfigured, openPassword, sealPassword } from "./crypto";

const uuid = z.string().uuid();
const NO_PERMISSION: ActionResult<never> = { ok: false, error: "Só quem edita clientes pode mexer nos acessos." };
const NO_KEY: ActionResult<never> = {
  ok: false,
  error: "A proteção das senhas ainda não está configurada no servidor (CREDENTIALS_KEY). Fale com o administrador.",
};

async function editor(): Promise<MemberContext | null> {
  const ctx = await requireMember();
  return memberCan(ctx, "clientes", "editar") ? ctx : null;
}

function fail(error: { message: string }): ActionResult<never> {
  console.error("[acessos]", error.message);
  return { ok: false, error: "Não foi possível salvar. Tente de novo." };
}

/** Cria ou edita um acesso. Senha em branco ao editar mantém a atual. */
export async function saveCredential(clientId: string, id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const ctx = await editor();
  if (!ctx || !uuid.safeParse(clientId).success || (id !== null && !uuid.safeParse(id).success)) return NO_PERMISSION;
  const parsed = credentialSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Confira os campos destacados.", fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { password, ...fields } = parsed.data;
  if (password && !credentialsConfigured()) return NO_KEY;
  const supabase = await createClient();

  let credId = id;
  if (id) {
    const { data, error } = await supabase
      .from("client_credentials")
      .update(fields)
      .eq("id", id)
      .eq("client_id", clientId)
      .eq("agency_id", ctx.agency.id)
      .select("id");
    if (error) return fail(error);
    if (!data?.length) return { ok: false, error: "Esse acesso não existe mais. Recarregue a página." };
  } else {
    const { data, error } = await supabase
      .from("client_credentials")
      .insert({ ...fields, client_id: clientId, agency_id: ctx.agency.id, created_by: ctx.userId })
      .select("id")
      .single();
    if (error) return fail(error);
    credId = data.id;
  }

  if (password) {
    const { error } = await supabase.rpc("credential_set_secret", { cred: credId!, cipher: sealPassword(password) });
    if (error) {
      // acesso novo sem a senha não serve: desfaz
      if (!id) await supabase.from("client_credentials").delete().eq("id", credId!);
      return fail(error);
    }
  }
  revalidatePath(`/clientes/${clientId}`);
  return { ok: true, data: { id: credId! } };
}

export async function deleteCredential(clientId: string, id: string): Promise<ActionResult> {
  const ctx = await editor();
  if (!ctx || !uuid.safeParse(id).success) return NO_PERMISSION;
  const supabase = await createClient();
  const { error } = await supabase.from("client_credentials").delete().eq("id", id).eq("agency_id", ctx.agency.id);
  if (error) return fail(error);
  revalidatePath(`/clientes/${clientId}`);
  return { ok: true };
}

/** Revela a senha para quem edita clientes. Cada revelação fica registrada na auditoria (no banco). */
export async function revealCredential(id: string): Promise<ActionResult<{ password: string }>> {
  const ctx = await editor();
  if (!ctx || !uuid.safeParse(id).success) return NO_PERMISSION;
  if (!credentialsConfigured()) return NO_KEY;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("credential_reveal", { cred: id });
  if (error) return error.code === "42501" ? NO_PERMISSION : fail(error);
  if (!data) return { ok: false, error: "Esse acesso não tem senha salva." };
  try {
    return { ok: true, data: { password: openPassword(data) } };
  } catch {
    return { ok: false, error: "Não foi possível abrir a senha (a chave de proteção mudou?)." };
  }
}
