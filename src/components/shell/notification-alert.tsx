"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Bell, X } from "lucide-react";

/** Aviso que aparece na tela quando chega uma notificação nova. */
export interface AlertItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
}

const SOUND_KEY = "notificacoes:som";
const SHOW_MS = 9000;

// ---------- estado compartilhado (há dois sininhos na tela: computador e celular) ----------
let toasts: AlertItem[] = [];
const seen = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function dismiss(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function soundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // sem armazenamento: vale só nesta visita
  }
}

/** Dois toques curtos, gerados no navegador (sem arquivo de áudio). */
export function playChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [
      [880, 0],
      [1318.5, 0.16],
    ].forEach(([freq, at]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.4);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch {
    // navegador bloqueou o som (ainda sem clique na página): segue só com o aviso
  }
}

/** Mostra o aviso na tela, toca o som e, com a aba em segundo plano, manda o aviso do sistema. Uma vez por notificação. */
export function announce(item: AlertItem) {
  if (seen.has(item.id)) return;
  seen.add(item.id);
  toasts = [...toasts.slice(-2), item];
  emit();
  setTimeout(() => dismiss(item.id), SHOW_MS);
  if (soundEnabled()) playChime();
  try {
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      const n = new Notification(item.title, { body: item.body ?? undefined, tag: item.id, icon: "/brand/simbolo-amarelo.png" });
      n.onclick = () => {
        window.focus();
        if (item.link?.startsWith("/") && !item.link.startsWith("//")) window.location.assign(item.link);
        n.close();
      };
    }
  } catch {
    // avisos do sistema indisponíveis
  }
}

/** Fica uma vez no layout; desenha os avisos no canto da tela. */
export function NotificationToasts() {
  const list = useSyncExternalStore(
    subscribe,
    () => toasts,
    () => toasts,
  );
  if (typeof document === "undefined" || !list.length) return null;
  return createPortal(
    <div className="pointer-events-none fixed right-4 bottom-20 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 md:top-4 md:bottom-auto" aria-live="polite">
      {list.map((t) => {
        const internal = t.link?.startsWith("/") && !t.link.startsWith("//");
        const body = (
          <>
            <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-brand-ink">
              <Bell className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t.title}</span>
              {t.body && <span className="line-clamp-2 block text-xs text-muted">{t.body}</span>}
              {internal && <span className="mt-1 block text-xs font-medium text-brand-strong">Abrir</span>}
            </span>
          </>
        );
        return (
          <div key={t.id} role="status" className="animate-pop-in pointer-events-auto relative rounded-2xl bg-surface p-3 pr-9 shadow-xl ring-1 ring-line">
            {internal ? (
              <Link href={t.link!} className="flex gap-3" onClick={() => dismiss(t.id)}>
                {body}
              </Link>
            ) : (
              <div className="flex gap-3">{body}</div>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="absolute top-2 right-2 inline-flex size-6 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="Fechar aviso"
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
