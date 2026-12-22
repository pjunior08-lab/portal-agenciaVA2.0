"use client";

import type { ReactNode } from "react";
import { Check, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { WEEKDAYS_SHORT, addMonths, monthGrid, monthLabel, today } from "@/lib/dates";
import { Button } from "./button";

export interface CalendarItem {
  id: string;
  day: string; // AAAA-MM-DD
  label: string;
  color?: string | null;
  muted?: boolean;
  danger?: boolean;
  /** mostra o ícone de concluído antes do título */
  done?: boolean;
  /** linha extra abaixo do título (cliente, etiqueta, status...) */
  meta?: ReactNode;
  onClick?: () => void;
  /** quando presente, mostra a caixinha redonda de concluída antes do título */
  onToggleDone?: () => void;
  /** desabilita a caixinha enquanto salva */
  busy?: boolean;
}

/** Grade de mês (domingo a sábado) com itens por dia. Usada em Demandas e Agenda. */
export function MonthCalendar({
  month,
  onMonthChange,
  items,
  onDayClick,
  maxPerDay = 3,
}: {
  month: string;
  onMonthChange: (m: string) => void;
  items: CalendarItem[];
  onDayClick?: (day: string) => void;
  maxPerDay?: number;
}) {
  const days = monthGrid(month);
  const byDay = new Map<string, CalendarItem[]>();
  for (const it of items) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);
  const now = today();
  const currentMonth = month.slice(0, 7);

  return (
    <div className="rounded-card bg-surface p-3">
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-semibold capitalize">{monthLabel(month)}</h2>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => onMonthChange(now)}>
            Hoje
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Mês anterior"
            onClick={() => onMonthChange(addMonths(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Próximo mês"
            onClick={() => onMonthChange(addMonths(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl bg-line text-xs">
        {WEEKDAYS_SHORT.map((w) => (
          <div
            key={w}
            className="bg-surface px-2 py-1.5 text-center text-[10px] font-medium text-muted uppercase"
          >
            {w}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay.get(d) ?? [];
          const outside = d.slice(0, 7) !== currentMonth;
          return (
            <div
              key={d}
              className={cn("flex min-h-28 flex-col gap-1 bg-surface p-1.5", outside && "bg-surface-2/60")}
            >
              <button
                type="button"
                onClick={() => onDayClick?.(d)}
                disabled={!onDayClick}
                aria-label={`Dia ${Number(d.slice(8))}${list.length ? `, ${list.length} itens` : ""}`}
                className={cn(
                  "inline-flex size-6 items-center justify-center self-end rounded-full text-[11px]",
                  d === now
                    ? "bg-brand font-semibold text-brand-ink"
                    : outside
                      ? "text-muted-2"
                      : "text-muted",
                  onDayClick && "hover:bg-surface-3",
                )}
              >
                {Number(d.slice(8))}
              </button>
              {list.slice(0, maxPerDay).map((it) => (
                <CalendarEntry key={it.id} item={it} />
              ))}
              {list.length > maxPerDay && (
                <span className="px-1.5 text-[10px] text-muted">+{list.length - maxPerDay} mais</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Um item do dia: cartão com faixa de cor, caixinha opcional de concluída, título e detalhes. */
function CalendarEntry({ item: it }: { item: CalendarItem }) {
  const rich = !!it.meta || !!it.onToggleDone;
  const checked = !!it.done;
  return (
    <div
      className={cn(
        "group flex min-w-0 items-start gap-1.5 rounded-lg text-left text-[11px] leading-tight transition",
        rich
          ? "border border-line bg-surface px-1.5 py-1 shadow-sm hover:border-line-2 hover:shadow"
          : "px-1.5 py-0.5",
        !rich && (it.danger ? "bg-danger-soft text-danger" : "bg-surface-2 hover:bg-surface-3"),
        rich && it.danger && !checked && "border-danger/40 bg-danger-soft/60",
        rich && checked && "bg-surface-2/70 opacity-75",
      )}
      style={it.color && !it.danger ? { boxShadow: `inset 3px 0 0 ${it.color}` } : undefined}
    >
      {it.onToggleDone && (
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={
            checked ? `Desmarcar "${it.label}" como concluída` : `Marcar "${it.label}" como concluída`
          }
          disabled={it.busy}
          onClick={it.onToggleDone}
          className={cn(
            "mt-px ml-0.5 inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border transition",
            checked
              ? "border-success bg-success text-white"
              : "border-muted-2 bg-surface text-transparent hover:border-success hover:text-success",
            it.busy && "animate-pulse",
          )}
        >
          <Check className="size-2.5" strokeWidth={3} aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={it.onClick}
        title={it.label}
        className={cn("flex min-w-0 flex-1 flex-col gap-1 text-left", !rich && "gap-0.5")}
      >
        <span
          className={cn(
            "flex min-w-0 items-center gap-1",
            rich && "font-medium text-ink",
            it.muted && "text-muted line-through decoration-muted-2",
          )}
        >
          {checked && !it.onToggleDone && (
            <CheckCircle2 className="size-3 shrink-0 text-success" aria-label="Concluída" />
          )}
          <span className="truncate">{it.label}</span>
        </span>
        {it.meta && (
          <span className="flex min-w-0 flex-wrap items-center gap-1 text-[10px] text-muted">{it.meta}</span>
        )}
      </button>
    </div>
  );
}
