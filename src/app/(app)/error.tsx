"use client";

import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui";
import { isStaleDeployError, reloadOnce } from "@/lib/stale-deploy";

/** Erro inesperado dentro do portal: mostra uma tela amigável em vez da página branca. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const stale = isStaleDeployError(error);
  useEffect(() => {
    // o portal foi atualizado com a aba aberta: recarrega sozinho
    if (stale) reloadOnce();
    else console.error(error);
  }, [error, stale]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-card bg-surface p-8 text-center">
      <span className="inline-flex size-10 items-center justify-center rounded-full bg-surface-2 text-warning">
        <TriangleAlert className="size-5" aria-hidden />
      </span>
      <h1 className="text-base font-semibold">{stale ? "O portal foi atualizado" : "Algo deu errado nesta tela"}</h1>
      <p className="text-sm text-muted">
        {stale
          ? "Recarregue a página para usar a versão nova."
          : "Tente de novo. Se continuar, recarregue a página ou avise o administrador."}
      </p>
      <div className="flex gap-2">
        {!stale && (
          <Button variant="secondary" onClick={reset}>
            Tentar de novo
          </Button>
        )}
        <Button onClick={() => window.location.reload()}>
          <RotateCw /> Recarregar
        </Button>
      </div>
      {error.digest && <p className="text-[10px] text-muted-2">Código: {error.digest}</p>}
    </div>
  );
}
