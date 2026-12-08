"use client";

import "./globals.css";
import { useEffect } from "react";
import { isStaleDeployError, reloadOnce } from "@/lib/stale-deploy";

/** Último recurso: erro no layout principal (substitui a página inteira). */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  const stale = isStaleDeployError(error);
  useEffect(() => {
    if (stale) reloadOnce();
  }, [stale]);
  return (
    <html lang="pt-BR">
      <body className="grid min-h-dvh place-items-center antialiased">
        <div className="max-w-sm p-6 text-center">
          <p className="font-semibold">{stale ? "O portal foi atualizado" : "Algo deu errado"}</p>
          <p className="mt-1 text-sm text-muted">Recarregue a página para continuar.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded-full bg-brand px-5 py-2 text-sm font-semibold text-brand-ink"
          >
            Recarregar
          </button>
        </div>
      </body>
    </html>
  );
}
