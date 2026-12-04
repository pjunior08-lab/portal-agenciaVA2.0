"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button, Input, Select } from "@/components/ui";
import { cn } from "@/lib/utils";
import { createLabel, deleteLabel, updateLabel } from "@/features/demandas/actions";
import { LABEL_COLORS, labelSchema } from "@/features/demandas/schemas";
import type { DemandasData } from "@/features/demandas/types";

type Editing = { id: string | null; name: string; color: string };

/** Campo de etiqueta da demanda: escolher, criar e editar (nome e cor), como no Trello. */
export function LabelField({ data, value, onChange }: { data: DemandasData; value: string; onChange: (v: string) => void }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const current = data.labels.find((l) => l.id === value);

  function open(next: Editing) {
    setEditing(next);
    setConfirmDelete(false);
    setError("");
  }

  function save() {
    if (!editing) return;
    const parsed = labelSchema.safeParse({ name: editing.name, color: editing.color });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Confira os dados.");
    start(async () => {
      if (editing.id) {
        const r = await updateLabel(editing.id, parsed.data);
        if (!r.ok) return setError(r.error);
      } else {
        const r = await createLabel(parsed.data);
        if (!r.ok) return setError(r.error);
        onChange(r.data!.id);
      }
      setEditing(null);
      router.refresh();
    });
  }

  function remove() {
    if (!editing?.id) return;
    const id = editing.id;
    start(async () => {
      const r = await deleteLabel(id);
      if (!r.ok) return setError(r.error);
      if (value === id) onChange("");
      setEditing(null);
      router.refresh();
    });
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted">{editing.id ? "Editar etiqueta" : "Nova etiqueta"}</span>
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
          <Button size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={pending}>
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
        {confirmDelete && <p className="text-xs text-muted">A etiqueta sai de todas as demandas que a usam. As demandas não são apagadas.</p>}
      </div>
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
          <Select id="t-label" value={value} onChange={(e) => onChange(e.target.value)} className={cn(current && "pl-7")}>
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
            onClick={() => open({ id: current.id, name: current.name, color: current.color })}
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
            onClick={() => open({ id: null, name: "", color: LABEL_COLORS[0].value })}
          >
            <Plus />
          </Button>
        )}
      </div>
    </div>
  );
}

function LabelChip({ name, color }: { name: string; color: string }) {
  return (
    <span className="max-w-40 truncate rounded-full px-2 py-0.5 text-[11px] font-medium text-white" style={{ background: color }}>
      {name}
    </span>
  );
}
