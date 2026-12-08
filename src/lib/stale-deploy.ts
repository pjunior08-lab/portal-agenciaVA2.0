/**
 * Depois de uma atualização do portal, uma aba aberta antes ainda tem o código antigo e algumas ações
 * deixam de existir no servidor. Nesses casos basta recarregar a página uma vez.
 */
const KEY = "portal:recarregado-por-atualizacao";

export function isStaleDeployError(e: unknown): boolean {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? "");
  return /Server Action|unexpected response was received from the server|ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|older or newer deployment/i.test(msg);
}

/** Recarrega uma vez (evita ficar recarregando sem parar se o erro for outro). */
export function reloadOnce(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    window.sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // sem armazenamento: recarrega mesmo assim
  }
  window.location.reload();
  return true;
}
