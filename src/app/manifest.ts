import type { MetadataRoute } from "next";

/** Deixa o portal instalável como aplicativo (celular e computador), abrindo em tela cheia, sem barra do navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vai Aonde Capixaba? · Portal",
    short_name: "Portal VA",
    description: "Sistema de gestão da agência Vai Aonde Capixaba?",
    id: "/",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    lang: "pt-BR",
    categories: ["business", "productivity"],
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Demandas", url: "/demandas", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Aprovação", url: "/aprovacoes", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
      { name: "Agenda", url: "/agenda", icons: [{ src: "/brand/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
