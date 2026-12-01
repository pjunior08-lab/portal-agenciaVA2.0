"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Check, Minus, X } from "lucide-react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { setTasksArchived } from "@/features/demandas/actions";

export interface Selection {
  ids: Set<string>;
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  /** liga ou desliga várias de uma vez (ex.: "todas da coluna") */
  setMany: (ids: string[], on: boolean) => void;
  clear: () => void;
}

export function useSelection(): Selection {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  const toggle = useCallback(
    (id: string) =>
      setIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      }),
    [],
  );
  const setMany = useCallback(
    (list: string[], on: boolean) =>
      setIds((prev) => {
        const next = new Set(prev);
        for (const id of list) {
          if (on) next.add(id);
          else next.delete(id);
        }
        return next;
      }),
    [],
  );
  const clear = useCallback(() => setIds(new Set()), []);
  return useMemo(() => ({ ids, has: (id: string) => ids.has(id), toggle, setMany, clear }), [ids, toggle, setMany, clear]);
}

/** Caixinha de seleção redonda usada nos cards e na lista. */
export function SelectBox({
  checked,
  indeterminate,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
        checked || indeterminate ? "border-brand bg-brand text-brand-ink" : "border-line-2 bg-surface hover:border-muted",
        className,
      )}
    >
      {indeterminate ? <Minus className="size-3.5" aria-hidden /> : checked && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
    </button>
  );
}

/** Barra fixa embaixo da tela com as ações para as demandas selecionadas. */
export function BulkBar({ selection, archived }: { selection: Selection; archived: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const count = selection.ids.size;
  if (!count) return null;

  const run = (archive: boolean) =>
    start(async () => {
      setError("");
      const r = await setTasksArchived([...selection.ids], archive);
      if (!r.ok) return setError(r.error);
      selection.clear();
      router.refresh();
    });

  return (
    <div
      role="region"
      aria-label="Ações das demandas selecionadas"
      className="animate-pop-in fixed inset-x-4 bottom-20 z-40 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-2xl bg-panel px-4 py-3 text-panel-ink shadow-xl md:bottom-6"
    >
      <span className="flex-1 text-sm font-medium" aria-live="polite">
        {count} {count === 1 ? "demanda selecionada" : "demandas selecionadas"}
      </span>
      {error && <span className="w-full text-xs text-danger md:order-last">{error}</span>}
      {archived ? (
        <Button size="sm" loading={pending} onClick={() => run(false)}>
          <ArchiveRestore /> Restaurar
        </Button>
      ) : (
        <Button size="sm" loading={pending} onClick={() => run(true)}>
          <Archive /> Arquivar
        </Button>
      )}
      <Button size="sm" variant="ghost" className="text-panel-ink hover:bg-panel-2" onClick={selection.clear} disabled={pending}>
        <X /> Limpar
      </Button>
    </div>
  );
}
