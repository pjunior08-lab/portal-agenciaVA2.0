import type { NextConfig } from "next";

// Projeto Supabase: única origem externa de dados que o navegador pode acessar.
const SUPABASE = "https://vjclcqslgojxtceityii.supabase.co";

// De onde o portal pode carregar coisas: só dele mesmo e do Supabase do projeto
// (scripts/estilos inline são exigência do Next.js; imagens podem vir de qualquer endereço HTTPS).
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  `media-src 'self' blob: ${SUPABASE}`,
  `connect-src 'self' ${SUPABASE} ${SUPABASE.replace("https://", "wss://")}`,
  "font-src 'self' data:",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
].join("; ");

/**
 * Cabeçalhos de segurança de todas as páginas. Ficam no próprio portal (e não na hospedagem)
 * para valerem igual na Netlify, na Hostinger ou em qualquer outro lugar.
 */
export const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // só HTTPS por 2 anos (inclui subdomínios)
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: CSP },
];

const nextConfig: NextConfig = {
  // não anuncia "X-Powered-By: Next.js"
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;
