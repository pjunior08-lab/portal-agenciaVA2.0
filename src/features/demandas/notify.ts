/**
 * Botão "Avisar" da demanda: monta os links de e-mail e WhatsApp para o responsável.
 * Nada é enviado pelo portal: o link abre o e-mail ou o WhatsApp de quem clicou, já com a mensagem pronta.
 */

/** Celular brasileiro em formato internacional (só dígitos) ou nulo se não der para usar. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  return null;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
const brDate = (iso: string) => iso.split("-").reverse().join("/");

export function notifyMessage(
  p: { name: string },
  task: { title: string; due_date: string | null },
  url: string,
) {
  const due = task.due_date ? ` (prazo: ${brDate(task.due_date)})` : "";
  return `Olá, ${firstName(p.name)}! Você é responsável pela demanda "${task.title}"${due}. Abra no portal: ${url}`;
}

export function notifyLinks(
  p: { name: string; email?: string | null; phone?: string | null },
  task: { title: string; due_date: string | null },
  url: string,
): { email: string | null; whatsapp: string | null } {
  const text = notifyMessage(p, task, url);
  const wa = whatsappNumber(p.phone);
  return {
    email: p.email
      ? `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent(`Nova demanda: ${task.title}`)}&body=${encodeURIComponent(text)}`
      : null,
    whatsapp: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}` : null,
  };
}
