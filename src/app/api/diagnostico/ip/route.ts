import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getMemberContext } from "@/lib/auth/session";

/**
 * Temporário (migração de hospedagem): mostra só para administradores quais cabeçalhos de IP
 * a hospedagem envia, para configurar CLIENT_IP_HEADER. Remover depois da migração.
 */
export async function GET() {
  const ctx = await getMemberContext();
  if (!ctx || ctx.role !== "admin") return NextResponse.json({ ok: false }, { status: 404 });
  const h = await headers();
  const names = [
    "x-forwarded-for",
    "x-real-ip",
    "x-client-ip",
    "cf-connecting-ip",
    "true-client-ip",
    "x-nf-client-connection-ip",
    "forwarded",
    "x-forwarded-host",
    "x-forwarded-proto",
    "host",
  ];
  return NextResponse.json(Object.fromEntries(names.map((n) => [n, h.get(n)])), {
    headers: { "cache-control": "no-store" },
  });
}
