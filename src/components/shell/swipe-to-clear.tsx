"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const THRESHOLD = 90;

/**
 * Linha que some ao arrastar para o lado (celular ou mouse). No computador também tem um X ao passar o mouse.
 * Rolar a lista para cima/baixo continua funcionando (só o arraste na horizontal limpa).
 */
export function SwipeToClear({ onClear, label, children }: { onClear: () => void; label: string; children: React.ReactNode }) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const dragged = useRef(false);

  const clear = (dir: 1 | -1) => {
    setLeaving(dir);
    setTimeout(onClear, 180);
  };

  return (
    <div className="group relative overflow-hidden rounded-xl">
      {/* fundo que aparece por baixo enquanto arrasta */}
      <div
        className={cn(
          "absolute inset-0 flex items-center px-4 text-xs font-medium text-muted",
          dx < 0 ? "justify-end" : "justify-start",
          Math.abs(dx) > THRESHOLD ? "bg-brand-soft text-ink" : "bg-surface-2",
        )}
        aria-hidden
      >
        {dx !== 0 && "Limpar"}
      </div>
      <div
        className={cn("relative bg-surface", !start.current && "transition-[transform,opacity] duration-200")}
        style={{
          transform: `translateX(${leaving ? `${leaving * 110}%` : `${dx}px`})`,
          opacity: leaving ? 0 : 1 - Math.min(Math.abs(dx) / 300, 0.5),
          touchAction: "pan-y",
        }}
        // links e imagens têm arraste próprio do navegador, que cancelaria o gesto
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
          dragged.current = false;
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (!s || s.id !== e.pointerId) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!dragged.current) {
            if (Math.abs(mx) < 10 || Math.abs(mx) < Math.abs(my)) return;
            dragged.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }
          setDx(mx);
        }}
        onPointerUp={() => {
          start.current = null;
          if (Math.abs(dx) > THRESHOLD) clear(dx > 0 ? 1 : -1);
          else setDx(0);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDx(0);
        }}
        // depois de arrastar, não abre o link
        onClickCapture={(e) => {
          if (dragged.current) {
            e.preventDefault();
            e.stopPropagation();
            dragged.current = false;
          }
        }}
      >
        {children}
        <button
          type="button"
          onClick={() => clear(1)}
          className="absolute top-1.5 right-1.5 inline-flex size-6 items-center justify-center rounded-full text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-2 hover:text-ink focus-visible:opacity-100 [@media(hover:none)]:hidden"
          aria-label={`Limpar: ${label}`}
          title="Limpar"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
