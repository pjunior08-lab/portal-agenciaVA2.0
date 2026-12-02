import { z } from "zod";
import type { CredentialPlatformT } from "@/lib/supabase/database.types";

export const PLATFORMS: { value: CredentialPlatformT; label: string }[] = [
  { value: "instagram", label: "Instagram" },
  { value: "facebook", label: "Facebook" },
  { value: "meta_business", label: "Meta Business (BM)" },
  { value: "google", label: "Google (Ads, Meu Negócio, Analytics)" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "site", label: "Site / hospedagem" },
  { value: "email", label: "E-mail" },
  { value: "outro", label: "Outro" },
];

export const platformLabel = (p: string) => PLATFORMS.find((x) => x.value === p)?.label ?? p;

const optionalUrl = z
  .string()
  .trim()
  .max(500, "Link muito longo.")
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Use um link que comece com http:// ou https://");

/**
 * Um acesso do cliente. A senha é opcional: vazia ao editar = manter a atual.
 * O mesmo esquema valida no formulário e no servidor.
 */
export const credentialSchema = z.object({
  platform: z.enum(PLATFORMS.map((p) => p.value) as [CredentialPlatformT, ...CredentialPlatformT[]], {
    message: "Escolha a plataforma.",
  }),
  label: z.string().trim().max(80, "Até 80 caracteres."),
  url: optionalUrl,
  username: z.string().trim().max(200, "Até 200 caracteres."),
  password: z.string().max(500, "Senha muito longa."),
  notes: z.string().trim().max(2000, "Até 2.000 caracteres."),
}).refine((v) => v.label !== "" || v.username !== "", { message: "Preencha o usuário/e-mail ou um nome para o acesso.", path: ["username"] });

export type CredentialInput = z.infer<typeof credentialSchema>;

export const EMPTY_CREDENTIAL: CredentialInput = { platform: "instagram", label: "", url: "", username: "", password: "", notes: "" };
