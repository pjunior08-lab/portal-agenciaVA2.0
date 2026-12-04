"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Smartphone } from "lucide-react";
import { removePushSubscription, savePushSubscription } from "@/features/push/actions";
import { urlBase64ToUint8Array } from "@/features/push/payload";

type State = "carregando" | "sem-suporte" | "iphone-fora-do-app" | "bloqueado" | "desligado" | "ligado";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Registra o service worker uma vez (necessário para o push chegar com o app fechado). */
export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

/** Botão no sininho: liga/desliga as notificações push neste aparelho. */
export function PushToggle() {
  const [state, setState] = useState<State>("carregando");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      if (!PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone só tem push com o portal adicionado à Tela de Início
        return setState(isIos() && !isStandalone() ? "iphone-fora-do-app" : "sem-suporte");
      }
      if (Notification.permission === "denied") return setState("bloqueado");
      const reg = await registerServiceWorker();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub && Notification.permission === "granted" ? "ligado" : "desligado");
    })();
  }, []);

  const enable = async () => {
    setBusy(true);
    setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setState(permission === "denied" ? "bloqueado" : "desligado");
      const reg = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(PUBLIC_KEY) }));
      const r = await savePushSubscription(sub.toJSON(), navigator.userAgent);
      if (!r.ok) return setError(r.error);
      setState("ligado");
    } catch {
      setError("Não foi possível ativar neste aparelho.");
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("desligado");
    } finally {
      setBusy(false);
    }
  };

  const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px]";
  if (state === "carregando" || state === "sem-suporte") return null;
  if (state === "iphone-fora-do-app") {
    return (
      <p className={`${chip} bg-surface-2 text-muted`}>
        <Smartphone className="size-3.5" aria-hidden /> No iPhone: Compartilhar › Adicionar à Tela de Início, e ative pelo app
      </p>
    );
  }
  if (state === "bloqueado") {
    return (
      <p className={`${chip} bg-surface-2 text-muted`}>
        <BellOff className="size-3.5" aria-hidden /> Notificações bloqueadas: libere nos ajustes do celular/navegador
      </p>
    );
  }
  return (
    <>
      {state === "ligado" ? (
        <button type="button" onClick={disable} disabled={busy} className={`${chip} bg-success/15 text-ink hover:opacity-90`}>
          <BellRing className="size-3.5" aria-hidden /> Notificações neste aparelho: ligadas
        </button>
      ) : (
        <button type="button" onClick={enable} disabled={busy} className={`${chip} bg-brand font-medium text-brand-ink hover:opacity-90`}>
          <BellRing className="size-3.5" aria-hidden /> {busy ? "Ativando…" : "Ativar notificações neste aparelho"}
        </button>
      )}
      {error && <p className="w-full text-[11px] text-danger">{error}</p>}
    </>
  );
}
