"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { Button, EmptyState, Input, Modal, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { createLabel, deleteLabel, updateLabel } from "@/features/demandas/actions";
import { LABEL_COLORS, labelSchema } from "@/features/demandas/schemas";
import type { DemandasData } from "@/features/demandas/types";

type Editing = { id: string | null; name: string; color: string };
const NEW_LABEL: Editing = { id: null, name: "", color: LABEL_COLORS[0].value };

/**
 * Editor de uma etiqueta (nome, cor, excluir). Usado no campo da demanda e na tela "Gerenciar etiquetas".
 */
export function LabelEditor({
  initial,
  onClose,
  onCreated,
  onDeleted,
}: {
  initial: Editing;
  onClose: () => void;
  onCreated?: (id: string) => void;
  onDeleted?: (id: string) => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function save() {
    const parsed = labelSchema.safeParse({ name: editing.name, color: editing.color });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
    start(async () => {
      if (editing.id) {
        const r = await updateLabel(editing.id, parsed.data);
        if (!r.ok) return setError(r.error);
      } else {
        const r = await createLabel(parsed.data);
        if (!r.ok) return setError(r.error);
        onCreated?.(r.data!.id);
      }
      onClose();
      router.refresh();
    });
  }

  function remove() {
    if (!editing.id) return;
    const id = editing.id;
    start(async () => {
      const r = await deleteLabel(id);
      if (!r.ok) return setError(r.error);
      onDeleted?.(id);
      onClose();
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">
          {editing.id ? "Editar etiqueta" : "Nova etiqueta"}
        </span>
        <LabelChip name={editing.name || "Etiqueta"} color={editing.color} />
      </div>
      <Input
        aria-label="Nome da etiqueta"
        placeholder="Ex.: nome do cliente"
        value={editing.name}
        maxLength={40}
        onChange={(e) => setEditing({ ...editing, name: e.target.value })}
        autoFocus
      />
      <div role="radiogroup" aria-label="Cor da etiqueta" className="grid grid-cols-6 gap-1.5">
        {LABEL_COLORS.map((c) => {
          const selected = editing.color.toLowerCase() === c.value;
          return (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={c.name}
              title={c.name}
              onClick={() => setEditing({ ...editing, color: c.value })}
              className={cn(
                "flex h-8 items-center justify-center rounded-lg text-white transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2",
                selected && "ring-2 ring-ink ring-offset-2 ring-offset-surface",
              )}
              style={{ background: c.value }}
            >
              {selected && <Check className="size-4" aria-hidden />}
            </button>
          );
        })}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" loading={pending} onClick={save}>
          {editing.id ? "Salvar" : "Criar"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose} disabled={pending}>
          Cancelar
        </Button>
        {editing.id && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto text-danger"
            disabled={pending}
            onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
          >
            <Trash2 />
            {confirmDelete ? "Confirmar exclusão" : "Excluir"}
          </Button>
        )}
      </div>
      {confirmDelete && (
        <p className="text-xs text-muted">
          A etiqueta sai de todas as demandas que a usam. As demandas não são apagadas.
        </p>
      )}
    </div>
  );
}

/** Campo de etiqueta da demanda: escolher, criar e editar (nome e cor), como no Trello. */
export function LabelField({
  data,
  value,
  onChange,
}: {
  data: DemandasData;
  value: string;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const current = data.labels.find((l) => l.id === value);

  if (editing) {
    return (
      <LabelEditor
        key={editing.id ?? "nova"}
        initial={editing}
        onClose={() => setEditing(null)}
        onCreated={onChange}
        onDeleted={(id) => value === id && onChange("")}
      />
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="t-label" className="text-xs font-medium text-muted">
        Etiqueta
      </label>
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          {current && (
            <span
              className="pointer-events-none absolute top-1/2 left-3 z-10 size-2.5 -translate-y-1/2 rounded-full"
              style={{ background: current.color }}
              aria-hidden
            />
          )}
          <Select
            id="t-label"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={cn(current && "pl-7")}
          >
            <option value="">Sem etiqueta</option>
            {data.labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </Select>
        </div>
        {current && (
          <Button
            size="icon"
            variant="secondary"
            aria-label={`Tirar a etiqueta ${current.name} desta demanda`}
            title="Tirar etiqueta desta demanda"
            onClick={() => onChange("")}
          >
            <X />
          </Button>
        )}
        {data.canEdit && current && (
          <Button
            size="icon"
            variant="secondary"
            aria-label="Editar nome e cor da etiqueta"
            title="Editar nome e cor"
            onClick={() => setEditing({ id: current.id, name: current.name, color: current.color })}
          >
            <Pencil />
          </Button>
        )}
        {data.canEdit && (
          <Button
            size="icon"
            variant="secondary"
            aria-label="Nova etiqueta"
            title="Nova etiqueta"
            onClick={() => setEditing(NEW_LABEL)}
          >
            <Plus />
          </Button>
        )}
      </div>
    </div>
  );
}

/** Tela "Gerenciar etiquetas": todas as etiquetas da agência, para editar, criar ou excluir. */
export function LabelsManager({ data, onClose }: { data: DemandasData; onClose: () => void }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const used = new Map<string, number>();
  for (const t of data.tasks) if (t.label_id) used.set(t.label_id, (used.get(t.label_id) ?? 0) + 1);

  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title="Gerenciar" accent="etiquetas">
      <div className="flex flex-col gap-3">
        {editing ? (
          <LabelEditor key={editing.id ?? "nova"} initial={editing} onClose={() => setEditing(null)} />
        ) : (
          <>
            {data.labels.length === 0 ? (
              <EmptyState
                icon={Tag}
                title="Nenhuma etiqueta ainda"
                description="Crie etiquetas para separar as demandas por cliente ou assunto."
              />
            ) : (
              <ul className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
                {data.labels.map((l) => {
                  const n = used.get(l.id) ?? 0;
                  return (
                    <li key={l.id}>
                      <button
                        type="button"
                        onClick={() => setEditing({ id: l.id, name: l.name, color: l.color })}
                        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-surface-2"
                        aria-label={`Editar ou excluir a etiqueta ${l.name}`}
                      >
                        <LabelChip name={l.name} color={l.color} />
                        <span className="flex-1 text-xs text-muted">
                          {n === 0
                            ? "sem demandas neste quadro"
                            : `${n} ${n === 1 ? "demanda" : "demandas"} neste quadro`}
                        </span>
                        <Pencil className="size-3.5 text-muted" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <Button variant="secondary" onClick={() => setEditing(NEW_LABEL)}>
              <Plus /> Nova etiqueta
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}

function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span
      className="max-w-40 truncate rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
      style={{ background: color }}
    >
      {name}
    </span>
  );
}
