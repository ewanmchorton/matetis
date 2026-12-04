"use client";

import { Pause, Play } from "lucide-react";

let activeAudio: HTMLAudioElement | null = null;

/** Активная запись одна: запуск другой ставит предыдущую на паузу. */
export async function toggleAudio(media: HTMLAudioElement | null, setFailed: (failed: boolean) => void) {
  if (!media) return;
  if (!media.paused) {
    media.pause();
    return;
  }
  if (activeAudio !== media) activeAudio?.pause();
  activeAudio = media;
  setFailed(false);
  try {
    await media.play();
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
  }
}

export function AudioPlayButton({
  playing,
  disabled,
  title,
  onClick,
}: {
  playing: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}) {
  const Icon = playing ? Pause : Play;
  const action = playing ? "Поставить запись на паузу" : "Слушать запись";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={title ? `${action} «${title}»` : action}
      onClick={onClick}
      className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
    >
      <Icon aria-hidden className={playing ? "size-5 fill-current" : "size-5 translate-x-px fill-current"} />
    </button>
  );
}
