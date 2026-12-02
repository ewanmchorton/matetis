"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { detectDevice } from "@/features/install-app/model/device";
import { openedFromHomeScreen } from "@/features/install-app/model/install-prompt";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { currentSubscription, pushSupported, subscribeDevice } from "@/shared/push/browser";
import { Button } from "@/shared/ui/button";

type PushState = "checking" | "unsupported" | "denied" | "off" | "on";

const ASKED_KEY = "matetis.admin-push-asked";

function wasAsked() {
  try {
    return localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberAsked() {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // В приватном режиме запомнить негде: окно просто закроется до обновления страницы.
  }
}

/**
 * Один раз спрашивает администратора на этом устройстве, включить ли уведомления на телефон.
 * После «Включить» или «Не сейчас» больше не показывается и не занимает место в списке.
 */
export function PushToggle() {
  const [state, setState] = useState<PushState>("checking");
  const [asked, setAsked] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (isStaticPrototype) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAsked(wasAsked());
    const iphoneInSafari =
      detectDevice(navigator.userAgent, navigator.maxTouchPoints) === "iphone" && !openedFromHomeScreen();
    if (!pushSupported() || iphoneInSafari) return setState("unsupported");
    if (Notification.permission === "denied") return setState("denied");
    currentSubscription()
      .then((subscription) => setState(subscription ? "on" : "off"))
      .catch(() => setState("off"));
  }, []);

  function dismiss() {
    rememberAsked();
    setAsked(true);
  }

  async function enable() {
    setPending(true);
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        dismiss();
        return;
      }
      const { publicKey } = await request<{ publicKey: string | null }>("/api/admin/push");
      if (!publicKey) throw new Error("На сервере не заданы ключи уведомлений");
      const subscription = await subscribeDevice(publicKey);
      await request("/api/admin/push", { method: "POST", body: JSON.stringify(subscription.toJSON()) });
      setState("on");
      dismiss();
    } catch (enableError) {
      setError((enableError as Error).message || "Не удалось включить уведомления");
    } finally {
      setPending(false);
    }
  }

  if (isStaticPrototype || asked || state === "checking" || state === "on") return null;

  const canAsk = state === "off";
  const text =
    state === "unsupported"
      ? "Уведомления в этом браузере недоступны. На iPhone они работают, если добавить админку на экран «Домой»."
      : state === "denied"
        ? "Уведомления запрещены в настройках браузера для этого сайта."
        : "Чтобы узнавать о новой заявке и о том, что доступ скоро закончится, даже когда админка закрыта.";

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-push-title"
        className="w-full max-w-sm rounded-2xl bg-background p-5 shadow-lg"
      >
        <h2 id="admin-push-title" className="text-lg font-semibold">
          Уведомления на телефон
        </h2>
        <p className="mt-2 text-sm leading-relaxed">{text}</p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          {canAsk && (
            <Button className="h-11 w-full" disabled={pending} onClick={() => void enable()}>
              Включить
            </Button>
          )}
          <button type="button" className="min-h-11 text-sm text-muted-foreground" onClick={dismiss}>
            {canAsk ? "Не сейчас" : "Понятно"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
