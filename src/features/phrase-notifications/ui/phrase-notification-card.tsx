"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PHRASE_MAX_LENGTH, phraseFields } from "@/entities/daily-phrase";
import { request } from "@/shared/api/request";
import { appPath } from "@/shared/config/app-path";
import { Button } from "@/shared/ui/button";

export function PhraseNotificationCard() {
  const params = useSearchParams();
  const day = params.get("phraseDay");
  const encoded = params.get("quote");
  let text = "";
  if (encoded && encoded.length <= PHRASE_MAX_LENGTH * 4) {
    try {
      const bytes = Uint8Array.from(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
      const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      if (decoded.length <= PHRASE_MAX_LENGTH) text = decoded;
    } catch { /* Повреждённую ссылку читаем по дате. */ }
  }
  return day ? <PhraseDialog key={day + ":" + text} day={day} text={text} /> : null;
}

function PhraseDialog({ day, text }: { day: string; text: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [phrase, setPhrase] = useState<ReturnType<typeof phraseFields> | null>(() => text ? phraseFields(text) : null);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current?.showModal();
    if (text) return;
    const abort = new AbortController();
    request<{ text: string }>(`/api/my-phrase?day=${encodeURIComponent(day)}`, { signal: abort.signal })
      .then(({ text }) => setPhrase(phraseFields(text)))
      .catch((cause) => { if (!abort.signal.aborted) setError(cause.message || "Не удалось загрузить фразу"); });
    return () => abort.abort();
  }, [day, text]);
  function dismiss() {
    const url = new URL(window.location.href);
    url.searchParams.delete("phraseDay");
    url.searchParams.delete("quote");
    window.history.replaceState(null, "", url);
  }
  return (
    <dialog ref={dialog} onClose={dismiss} aria-labelledby="phrase-title"
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-32px)] max-w-[410px] overflow-y-auto border-0 bg-transparent bg-[length:100%_100%] px-7 pt-12 pb-7 text-foreground backdrop:bg-black/35"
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
