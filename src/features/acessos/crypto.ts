import "server-only";
import { decryptToken, encryptToken } from "@/features/social/meta/crypto";

/**
 * Senhas dos acessos: AES-256-GCM com uma chave só delas (CREDENTIALS_KEY, 32 bytes em base64),
 * separada da chave das redes sociais. Roda só no servidor.
 */
function key(): string | null {
  const raw = process.env.CREDENTIALS_KEY;
  return raw && Buffer.from(raw, "base64").length === 32 ? raw : null;
}

export const credentialsConfigured = () => key() !== null;

export function sealPassword(plain: string): string {
  const k = key();
  if (!k) throw new Error("CREDENTIALS_KEY ausente ou inválida.");
  return encryptToken(plain, k);
}

export function openPassword(sealed: string): string {
  const k = key();
  if (!k) throw new Error("CREDENTIALS_KEY ausente ou inválida.");
  return decryptToken(sealed, k);
}
