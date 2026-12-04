import "server-only";

/** Chaves VAPID (identificam o portal para os serviços de push). A privada fica só no servidor. */
export function vapidConfig(): { subject: string; publicKey: string; privateKey: string } | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  if (publicKey.length < 80 || privateKey.length < 40) return null;
  return { subject: process.env.VAPID_SUBJECT || "mailto:comercial@vaiaondecapixaba.com.br", publicKey, privateKey };
}

export { pushPayload } from "./payload";
