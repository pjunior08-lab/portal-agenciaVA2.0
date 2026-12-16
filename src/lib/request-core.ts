// Regras puras (sem Next) para endereço do site e IP do visitante — testadas em request.test.ts.

type HeaderReader = Pick<Headers, "get">;

/** SITE_URL válido (https, sem caminho) vira a origem; senão cai no Host da requisição. */
export function siteUrlFrom(configured: string | undefined, h: HeaderReader): string {
  if (configured) {
    try {
      const u = new URL(configured);
      if (u.protocol === "https:" || u.hostname === "localhost") return u.origin;
    } catch {
      // valor inválido: segue para o Host
    }
  }
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : "";
}

const IP = /^[0-9a-f.:]{3,45}$/i;

/**
 * IP do visitante. CLIENT_IP_HEADER diz qual cabeçalho a hospedagem preenche e sobrescreve
 * (ninguém de fora consegue forjar). Sem ele, usa o da Netlify; o X-Forwarded-For
 * (que o visitante pode inventar) só entra como último recurso.
 */
export function clientIpFrom(trustedHeader: string | undefined, h: HeaderReader): string | null {
  const pick = (name: string, last = false) => {
    const parts = (h.get(name) ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const v = last ? parts.at(-1) : parts[0];
    return v && IP.test(v) ? v : null;
  };
  const trusted = trustedHeader?.trim().toLowerCase();
  if (trusted) {
    // "x-forwarded-for:last" = o último IP da lista, que é o que o proxy da hospedagem acrescentou
    const [name, mode] = trusted.split(":");
    return pick(name, mode === "last");
  }
  return pick("x-nf-client-connection-ip") ?? pick("x-forwarded-for") ?? pick("x-real-ip");
}
