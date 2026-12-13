"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inOfflineShell } from "@/shared/pwa/offline-navigation";

import { youTubeEmbedUrl, youTubeThumbnailUrl } from "@/shared/lib/youtube";

import { VideoCover } from "./video-cover";
import { VideoPlayMark } from "./video-play-mark";
import { YouTubePlayer } from "./youtube-player";

export function FullscreenVideo({
  videoUrl,
  title,
  onEnded,
}: {
  videoUrl?: string | null;
  title: string;
  onEnded?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState(false);
  const [needsNetwork, setNeedsNetwork] = useState(false);
  const [failed, setFailed] = useState(false);
  const embed = videoUrl ? youTubeEmbedUrl(videoUrl) : null;
  const cover = videoUrl ? youTubeThumbnailUrl(videoUrl) : null;

  function closeVideo() {
    dialog.current?.close();
    setPlaying(false);
  }

  useEffect(() => {
    const refresh = () => setNeedsNetwork(!navigator.onLine || inOfflineShell());
    refresh();
    window.addEventListener("offline", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.removeEventListener("offline", refresh);
      window.removeEventListener("online", refresh);
    };
  }, []);

  if (needsNetwork && embed) {
    return <p role="status" className="flex aspect-video items-center justify-center rounded-2xl bg-foreground/5 px-4 text-center type-secondary">
      Для просмотра видео нужен интернет.
    </p>;
  }

  if (!embed) {
    return <p className="type-secondary text-muted-foreground">{videoUrl ? "Видео недоступно." : "Видео пока не добавлено."}</p>;
  }

  return (
    <>
      <button
        type="button"
        aria-label={title}
        className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl bg-foreground/5 px-4 text-primary"
        onClick={() => {
          setNeedsNetwork(!navigator.onLine);
          if (!navigator.onLine) return;
          dialog.current?.showModal();
          setFailed(false);
          setPlaying(true);
        }}
      >
        <VideoCover src={cover} className="absolute inset-0 size-full object-cover" />
        <VideoPlayMark />
      </button>
      <dialog
        ref={dialog}
        aria-label={title}
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-black p-0 text-white"
        onCancel={(event) => {
          event.preventDefault();
          closeVideo();
        }}
      >
        <div className="flex h-full flex-col">
          <div className="flex justify-end px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <button
              type="button"
              aria-label="Свернуть видео"
              className="grid size-11 place-items-center"
              onClick={closeVideo}
            >
              <X aria-hidden className="size-6" />
            </button>
          </div>
          {playing && (
            <YouTubePlayer
              embed={embed}
              title={title}
              onEnded={() => {
                closeVideo();
                onEnded?.();
              }}
              onError={() => setFailed(true)}
              className="min-h-0 flex-1"
            />
          )}
          {failed && <p role="status" className="px-4 pb-4 text-center">Не удалось подключить плеер. Сверните видео и попробуйте ещё раз.</p>}
        </div>
      </dialog>
    </>
  );
}
