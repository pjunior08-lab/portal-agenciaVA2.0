import "server-only";
import { headers } from "next/headers";
import { clientIpFrom, siteUrlFrom } from "./request-core";

/**
 * Endereço público do site (para links de proposta, contrato, retorno da Meta...).
 * Com SITE_URL definido, usa sempre ele: o cabeçalho Host vem de quem faz a requisição
 * e poderia ser forjado para gerar links apontando para outro site.
 */
export async function siteUrl() {
  return siteUrlFrom(process.env.SITE_URL, await headers());
}

/** IP de quem fez a requisição, lido só do cabeçalho em que a hospedagem confia (ver request-core). */
export async function clientIp() {
  return clientIpFrom(process.env.CLIENT_IP_HEADER, await headers());
}

export async function userAgent() {
  return ((await headers()).get("user-agent") ?? "").slice(0, 400) || null;
}
