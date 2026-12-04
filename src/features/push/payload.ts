/** Conteúdo do push: curto (limite dos serviços de push) e só com link interno do portal. */
export function pushPayload(n: { id: string; title: string; body: string | null; link: string | null }): string {
  const link = n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "/inicio";
  return JSON.stringify({
    id: n.id,
    title: n.title.slice(0, 120),
    body: (n.body ?? "").slice(0, 240),
    link,
  });
}

/** Chave pública VAPID (base64url) no formato que o navegador pede. */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
