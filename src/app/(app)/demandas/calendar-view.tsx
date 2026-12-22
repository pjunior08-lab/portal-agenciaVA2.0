"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui";
import { MonthCalendar } from "@/components/ui/month-calendar";
import { today } from "@/lib/dates";
import { isOverdue, type TaskDisplay } from "@/features/demandas/schemas";
import { setTaskDone } from "@/features/demandas/actions";
import type { ColumnRow, LabelRow } from "@/lib/supabase/database.types";
import type { TaskView } from "@/features/demandas/types";

/**
 * Demandas no calendário pelo prazo; as sem prazo aparecem listadas abaixo.
 * O que aparece em cada demanda (cliente, etiqueta, status, concluída) vem de "Exibir".
 */
export function CalendarView({
  tasks,
  columns,
  labels,
  display,
  hideDone,
  onOpen,
}: {
  tasks: TaskView[];
  columns: ColumnRow[];
  labels: LabelRow[];
  display: TaskDisplay;
  /** filtro "Ocultar concluídas" ligado: some na hora ao marcar */
  hideDone?: boolean;
  onOpen: (t: TaskView) => void;
}) {
  const [month, setMonth] = useState(today());
  const colById = new Map(columns.map((c) => [c.id, c]));
  const labelById = new Map(labels.map((l) => [l.id, l]));
  const router = useRouter();
  const [, startTransition] = useTransition();
  // marcação otimista enquanto o servidor confirma
  const [pending, setPending] = useState<Map<string, boolean>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const isDone = (t: TaskView) => pending.get(t.id) ?? !!t.completed_at;
  const shown = tasks.filter((t) => !(hideDone && isDone(t)));
  const withDate = shown.filter((t) => t.due_date);
  const without = shown.filter((t) => !t.due_date);

  const toggle = (t: TaskView) => {
    const next = !isDone(t);
    setError(null);
    setPending((m) => new Map(m).set(t.id, next));
    startTransition(async () => {
      const r = await setTaskDone(t.id, next);
      if (!r.ok) setError(r.error);
      router.refresh();
      setPending((m) => {
        const copy = new Map(m);
        copy.delete(t.id);
        return copy;
      });
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert>{error}</Alert>}
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        maxPerDay={display.client || display.label || display.status ? 4 : 3}
        items={withDate.map((t) => {
          const col = colById.get(t.column_id);
          const label = t.label_id ? labelById.get(t.label_id) : undefined;
          const parts = [
            display.client && t.clientName && (
              <span key="c" className="w-full truncate">
                {t.clientName}
              </span>
            ),
            display.label && label && (
              <span
                key="l"
                className="max-w-full truncate rounded-full px-1.5 py-px text-[9px] font-semibold tracking-wide text-white uppercase"
                style={{ background: label.color }}
              >
                {label.name}
              </span>
            ),
            display.status && col && (
              <span
                key="s"
                className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-surface-2 px-1.5 py-px text-[9px] font-medium text-ink"
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: col.color ?? undefined }}
                  aria-hidden
                />
                {col.name}
              </span>
            ),
          ].filter(Boolean);
          return {
            id: t.id,
            day: t.due_date!,
            label: t.title,
            color: col?.color,
            muted: isDone(t),
            done: isDone(t),
            danger: !isDone(t) && isOverdue(t),
            onToggleDone: display.done ? () => toggle(t) : undefined,
            busy: pending.has(t.id),
            meta: parts.length ? parts : undefined,
            onClick: () => onOpen(t),
          };
        })}
      />
      {without.length > 0 && (
        <p className="text-xs text-muted">
          {without.length} demanda(s) sem prazo não aparecem no calendário. Veja na visão Lista.
        </p>
      )}
    </div>
  );
}
