"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { memberCan, requireMember, type MemberContext } from "@/lib/auth/session";
import { authErrorMessage } from "@/lib/auth/errors";
import type { ActionResult } from "@/features/configuracoes/actions";
import { itemSchema, scenesFromText, shootSchema, shootStatusSchema, type Scene } from "./schemas";

const uuid = z.string().uuid();
const NO_PERMISSION: ActionResult<never> = { ok: false, error: "Você não tem permissão para editar a Captação." };

async function editor(): Promise<MemberContext | null> {
  const ctx = await requireMember();
  return memberCan(ctx, "captacao", "editar") ? ctx : null;
}

function refresh(id?: string) {
  revalidatePath("/captacao");
  if (id) revalidatePath(`/captacao/${id}`);
  revalidatePath("/agenda");
}

const invalid = (e: z.ZodError): ActionResult<never> => ({
  ok: false,
  error: "Confira os campos destacados.",
  fieldErrors: e.flatten().fieldErrors as Record<string, string[]>,
});

export async function saveShoot(id: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const ctx = await editor();
  if (!ctx) return NO_PERMISSION;
  if (id !== null && !uuid.safeParse(id).success) return { ok: false, error: "Captação inválida." };
  const parsed = shootSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  if (id) {
    const { data, error } = await supabase.from("shoots").update(parsed.data).eq("id", id).eq("agency_id", ctx.agency.id).select("id");
    if (error) return { ok: false, error: authErrorMessage(error) };
    if (!data?.length) return NO_PERMISSION;
    refresh(id);
    return { ok: true, data: { id } };
  }
  const { data, error } = await supabase
    .from("shoots")
    .insert({ ...parsed.data, agency_id: ctx.agency.id, created_by: ctx.userId })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: authErrorMessage(error) };
  refresh(data.id);
  return { ok: true, data: { id: data.id } };
}

export async function setShootStatus(id: string, status: unknown): Promise<ActionResult> {
  const ctx = await editor();
  const parsed = shootStatusSchema.safeParse(status);
  if (!ctx) return NO_PERMISSION;
  if (!uuid.safeParse(id).success || !parsed.success) return { ok: false, error: "Status inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("shoots").update({ status: parsed.data }).eq("id", id).eq("agency_id", ctx.agency.id).select("id");
  if (error) return { ok: false, error: authErrorMessage(error) };
  if (!data?.length) return NO_PERMISSION;
  refresh(id);
  return { ok: true };
}

export async function deleteShoot(id: string): Promise<ActionResult> {
  const ctx = await editor();
  if (!ctx) return NO_PERMISSION;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Captação inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("shoots").delete().eq("id", id).eq("agency_id", ctx.agency.id);
  if (error) return { ok: false, error: authErrorMessage(error) };
  refresh();
  return { ok: true };
}

/** Cria ou edita um conteúdo (roteiro + checklist). Cenas que continuam iguais mantêm o "gravado". */
export async function saveItem(shootId: string, id: string | null, input: unknown): Promise<ActionResult> {
  const ctx = await editor();
  if (!ctx) return NO_PERMISSION;
  if (!uuid.safeParse(shootId).success || (id !== null && !uuid.safeParse(id).success)) return { ok: false, error: "Conteúdo inválido." };
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { scenes_text, ...fields } = parsed.data;
  const supabase = await createClient();
  if (id) {
    const { data: current } = await supabase.from("shoot_items").select("scenes").eq("id", id).maybeSingle();
    const scenes = scenesFromText(scenes_text, (current?.scenes as Scene[] | undefined) ?? []);
    const { data, error } = await supabase
      .from("shoot_items")
      .update({ ...fields, scenes })
      .eq("id", id)
      .eq("shoot_id", shootId)
      .eq("agency_id", ctx.agency.id)
      .select("id");
    if (error) return { ok: false, error: authErrorMessage(error) };
    if (!data?.length) return NO_PERMISSION;
  } else {
    const { data: last } = await supabase
      .from("shoot_items")
      .select("position")
      .eq("shoot_id", shootId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("shoot_items").insert({
      ...fields,
      scenes: scenesFromText(scenes_text),
      shoot_id: shootId,
      agency_id: ctx.agency.id,
      created_by: ctx.userId,
      position: (last?.position ?? 0) + 1000,
    });
    if (error) return { ok: false, error: authErrorMessage(error) };
  }
  refresh(shootId);
  return { ok: true };
}

export async function deleteItem(shootId: string, id: string): Promise<ActionResult> {
  const ctx = await editor();
  if (!ctx) return NO_PERMISSION;
  if (!uuid.safeParse(id).success) return { ok: false, error: "Conteúdo inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("shoot_items").delete().eq("id", id).eq("agency_id", ctx.agency.id);
  if (error) return { ok: false, error: authErrorMessage(error) };
  refresh(shootId);
  return { ok: true };
}

/** Marca uma cena como gravada (quem edita a Captação ou quem está na equipe do dia). */
export async function toggleScene(shootId: string, itemId: string, index: number, done: boolean): Promise<ActionResult> {
  await requireMember();
  if (!uuid.safeParse(itemId).success || !Number.isInteger(index) || index < 0 || index > 59) return { ok: false, error: "Item inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("toggle_shoot_scene", { item: itemId, idx: index, done: Boolean(done) });
  if (error) return { ok: false, error: error.code === "42501" ? "Só quem está na equipe da captação ou edita a Captação pode marcar." : authErrorMessage(error) };
  revalidatePath(`/captacao/${shootId}`);
  return { ok: true };
}
