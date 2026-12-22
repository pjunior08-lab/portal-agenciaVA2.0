"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { Archive, ArchiveRestore, ArrowRightLeft, Check, Minus, X } from "lucide-react";
import { Alert, Button, Field, Modal, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { moveTasks, setTasksArchived } from "@/features/demandas/actions";
import type { DemandasData } from "@/features/demandas/types";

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
  return useMemo(
    () => ({ ids, has: (id: string) => ids.has(id), toggle, setMany, clear }),
    [ids, toggle, setMany, clear],
  );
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
        checked || indeterminate
          ? "border-brand bg-brand text-brand-ink"
          : "border-line-2 bg-surface hover:border-muted",
        className,
      )}
    >
      {indeterminate ? (
        <Minus className="size-3.5" aria-hidden />
      ) : (
        checked && <Check className="size-3.5" strokeWidth={3} aria-hidden />
      )}
    </button>
  );
}

/** Barra fixa embaixo da tela com as ações para as demandas selecionadas. */
export function BulkBar({
  selection,
  archived,
  data,
}: {
  selection: Selection;
  archived: boolean;
  data: DemandasData;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [moving, setMoving] = useState(false);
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
      {!archived && (
        <Button size="sm" variant="secondary" onClick={() => setMoving(true)} disabled={pending}>
          <ArrowRightLeft /> Mover
        </Button>
      )}
      {archived ? (
        <Button size="sm" loading={pending} onClick={() => run(false)}>
          <ArchiveRestore /> Restaurar
        </Button>
      ) : (
        <Button size="sm" loading={pending} onClick={() => run(true)}>
          <Archive /> Arquivar
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="text-panel-ink hover:bg-panel-2"
        onClick={selection.clear}
        disabled={pending}
      >
        <X /> Limpar
      </Button>
      {moving && <MoveModal selection={selection} data={data} onClose={() => setMoving(false)} />}
    </div>
  );
}

/** Escolhe quadro e coluna de destino para as demandas selecionadas. */
function MoveModal({
  selection,
  data,
  onClose,
}: {
  selection: Selection;
  data: DemandasData;
  onClose: () => void;
}) {
  const router = useRouter();
  const [boardId, setBoardId] = useState(data.board.id);
  const columnsOf = (b: string) =>
    data.allColumns.filter((c) => c.board_id === b).sort((a, z) => a.position - z.position);
  const [columnId, setColumnId] = useState(columnsOf(data.board.id)[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const count = selection.ids.size;
  const columns = columnsOf(boardId);

  const submit = () =>
    start(async () => {
      setError("");
      const r = await moveTasks({ ids: [...selection.ids], boardId, columnId });
      if (!r.ok) return setError(r.error);
      selection.clear();
      onClose();
      router.refresh();
    });

  return (
    <Modal
      open
      onOpenChange={(v) => !v && onClose()}
      title="Mover"
      accent={count === 1 ? "1 demanda" : `${count} demandas`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button loading={pending} disabled={!columnId} onClick={submit}>
            Mover
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Alert>{error}</Alert>}
        <Field label="Quadro" htmlFor="move-board">
          <Select
            id="move-board"
            value={boardId}
            onChange={(e) => {
              setBoardId(e.target.value);
              setColumnId(columnsOf(e.target.value)[0]?.id ?? "");
            }}
          >
            {data.boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
                {b.id === data.board.id ? " (atual)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Coluna"
          htmlFor="move-column"
          error={columns.length ? undefined : "Esse quadro ainda não tem colunas."}
        >
          <Select
            id="move-column"
            value={columnId}
            onChange={(e) => setColumnId(e.target.value)}
            disabled={!columns.length}
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <p className="text-xs text-muted">
          As demandas vão para o fim da coluna escolhida, na mesma ordem em que estão.
        </p>
      </div>
    </Modal>
  );
}
