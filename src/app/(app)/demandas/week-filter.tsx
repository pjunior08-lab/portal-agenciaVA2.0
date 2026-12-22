"use client";

import { CalendarRange, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { shiftWeek, weekLabel, weekStart } from "@/features/demandas/schemas";

const todaySP = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

/** Filtro por semana (segunda a domingo): mostra o que começa, termina ou está em andamento na semana. */
export function WeekFilter({ value, onChange }: { value: string; onChange: (week: string) => void }) {
  const current = weekStart(todaySP());
  if (!value) {
    return (
      <button
        type="button"
        onClick={() => onChange(current)}
        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-xs font-medium text-muted hover:text-ink"
      >
        <CalendarRange className="size-3.5" aria-hidden /> Semana
      </button>
    );
  }
  const name =
    value === current
      ? "Esta semana"
      : value === shiftWeek(current, 1)
        ? "Próxima semana"
        : value === shiftWeek(current, -1)
          ? "Semana passada"
          : null;
  const arrow = "inline-flex size-7 items-center justify-center rounded-full hover:bg-surface-2";
  return (
    <div
      role="group"
      aria-label="Filtro por semana"
      className="inline-flex h-8 items-center gap-0.5 rounded-full bg-brand-soft px-1 text-xs font-medium"
    >
      <button
        type="button"
        className={arrow}
        aria-label="Semana anterior"
        onClick={() => onChange(shiftWeek(value, -1))}
      >
        <ChevronLeft className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onChange(current)}
        title="Voltar para esta semana"
        className={cn("inline-flex items-center gap-1.5 px-1", value === current && "cursor-default")}
      >
        <CalendarRange className="size-3.5" aria-hidden />
        {name && <span>{name} ·</span>}
        <span>{weekLabel(value)}</span>
      </button>
      <button
        type="button"
        className={arrow}
        aria-label="Próxima semana"
        onClick={() => onChange(shiftWeek(value, 1))}
      >
        <ChevronRight className="size-3.5" />
      </button>
      <button
        type="button"
        className={arrow}
        aria-label="Tirar filtro de semana"
        onClick={() => onChange("")}
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
