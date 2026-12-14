"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PHRASE_MAX_LENGTH, phraseFields } from "@/entities/daily-phrase";
import { request } from "@/shared/api/request";
import { bundledBackgroundPath } from "@/shared/config/screen-backgrounds";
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
      // У картинки по бокам прозрачные поля (28 и 30 из 960 px). Совмещаем видимую рамку с краями карточек.
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(min(100%,440px)-2*var(--screen-gutter))] max-w-none min-[441px]:max-w-[calc(438px-2*var(--screen-gutter))] overflow-y-auto border-0 bg-transparent bg-[length:106.43%_100%] bg-[position:48.28%_center] bg-no-repeat px-5 pt-[clamp(48px,16vw,72px)] pb-[clamp(32px,10vw,44px)] text-foreground backdrop:bg-black/35"
      style={{ backgroundImage: `url("${appPath(bundledBackgroundPath("daily-phrase"))}")` }}>
      <h2 id="phrase-title" tabIndex={-1} autoFocus className="type-title mx-2 text-primary outline-none">Фраза дня</h2>
      <div className="mx-2 mt-6 mb-6 space-y-4 break-words" aria-live="polite">
        {phrase ? <>
          <blockquote className="type-body whitespace-pre-line">{phrase.text}</blockquote>
          {phrase.author && <p className="type-secondary text-primary">{phrase.author}</p>}
        </> : <p>{error || "Загружаем фразу…"}</p>}
      </div>
      <Button size="cta" onClick={() => dialog.current?.close()}>Закрыть</Button>
    </dialog>
  );
}
