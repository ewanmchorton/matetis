"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { phraseFields } from "@/entities/daily-phrase";
import { request } from "@/shared/api/request";
import { appPath } from "@/shared/config/app-path";
import { Button } from "@/shared/ui/button";

export function PhraseNotificationCard() {
  const day = useSearchParams().get("phraseDay");
  return day ? <PhraseDialog key={day} day={day} /> : null;
}

function PhraseDialog({ day }: { day: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phrase, setPhrase] = useState<ReturnType<typeof phraseFields> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    const abort = new AbortController();
    request<{ text: string }>(`/api/my-phrase?day=${encodeURIComponent(day)}`, { signal: abort.signal })
      .then(({ text }) => setPhrase(phraseFields(text)))
      .catch((cause) => { if (!abort.signal.aborted) setError(cause.message || "Не удалось загрузить фразу"); });
    return () => abort.abort();
  }, [day]);
  function dismiss() {
    const url = new URL(window.location.href);
    url.searchParams.delete("phraseDay");
    window.history.replaceState(null, "", url);
  }
  return (
    <dialog ref={dialog} onClose={dismiss} aria-labelledby="phrase-title"
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-32px)] max-w-[410px] overflow-y-auto rounded-3xl bg-background bg-[length:100%_100%] px-7 pt-12 pb-7 text-foreground shadow-lg backdrop:bg-black/35"
      style={{ backgroundImage: `url("${appPath("/backgrounds/daily-phrase.webp")}")` }}>
      <h2 id="phrase-title" className="type-title text-primary">Фраза дня</h2>
      <div className="my-5 space-y-3 break-words" aria-live="polite">
        {phrase ? <>
          <blockquote className="type-body whitespace-pre-line">{phrase.text}</blockquote>
          {phrase.author && <p className="type-secondary text-primary">{phrase.author}</p>}
        </> : <p>{error || "Загружаем фразу…"}</p>}
      </div>
      <Button size="cta" onClick={() => dialog.current?.close()}>Закрыть</Button>
    </dialog>
  );
}
