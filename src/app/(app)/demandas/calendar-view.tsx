"use client";

import { useState } from "react";
import { MonthCalendar } from "@/components/ui/month-calendar";
import { today } from "@/lib/dates";
import { isOverdue, type TaskDisplay } from "@/features/demandas/schemas";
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
  onOpen,
}: {
  tasks: TaskView[];
  columns: ColumnRow[];
  labels: LabelRow[];
  display: TaskDisplay;
  onOpen: (t: TaskView) => void;
}) {
  const [month, setMonth] = useState(today());
  const colById = new Map(columns.map((c) => [c.id, c]));
  const labelById = new Map(labels.map((l) => [l.id, l]));
  const withDate = tasks.filter((t) => t.due_date);
  const without = tasks.filter((t) => !t.due_date);

  return (
    <div className="flex flex-col gap-3">
      <MonthCalendar
        month={month}
        onMonthChange={setMonth}
        maxPerDay={display.client || display.label || display.status ? 4 : 3}
        items={withDate.map((t) => {
          const col = colById.get(t.column_id);
          const label = t.label_id ? labelById.get(t.label_id) : undefined;
          const parts = [
            display.client && t.clientName && (
              <span key="c" className="truncate">
                {t.clientName}
              </span>
            ),
            display.label && label && (
              <span
                key="l"
                className="max-w-full truncate rounded-full px-1.5 text-[9px] font-medium text-white"
                style={{ background: label.color }}
              >
                {label.name}
              </span>
            ),
            display.status && col && (
              <span key="s" className="inline-flex max-w-full items-center gap-1 truncate">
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
            muted: !!t.completed_at,
            done: display.done && !!t.completed_at,
            danger: isOverdue(t),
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
