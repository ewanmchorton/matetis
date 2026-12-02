"use client";

import { useState } from "react";

import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SHARE_TEXT = "Присоединяйтесь ко мне в МАТЭТИС – будем заниматься вместе.";

/** «Пригласить друга»: меню «Поделиться» телефона, а где его нет – ссылка копируется. */
export function InviteFriendButton() {
  const [note, setNote] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function invite() {
    setNote(null);
    setPending(true);
    try {
      const code = isStaticPrototype ? "demo" : (await request<{ code: string }>("/api/invite")).code;
      const url = `${window.location.origin}${basePath}${routes.invite}?code=${encodeURIComponent(code)}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: "МАТЭТИС", text: SHARE_TEXT, url });
        } catch (error) {
          // Человек закрыл меню – это не ошибка.
          if ((error as Error).name !== "AbortError") throw error;
        }
      } else {
        await navigator.clipboard.writeText(`${SHARE_TEXT} ${url}`);
        setNote("Ссылка скопирована");
      }
    } catch (error) {
      setNote((error as Error).message || "Не получилось. Попробуйте ещё раз");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button size="cta" variant="outline" disabled={pending} onClick={() => void invite()}>
        Пригласить друга
      </Button>
      {note && (
        <p role="status" className="type-caption text-muted-foreground">
          {typograph(note)}
        </p>
      )}
    </div>
  );
}
