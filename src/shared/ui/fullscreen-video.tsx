"use client";

import { Play, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { youTubeEmbedUrl, youTubeThumbnailUrl } from "@/shared/lib/youtube";

import { VideoCover } from "./video-cover";

type YouTubeApi = {
  Player: new (
    frame: HTMLIFrameElement,
    options: { events: { onStateChange: (event: { data: number }) => void; onError: () => void } },
  ) => { destroy: () => void };
};

type PlayerWindow = Window & {
  YT?: YouTubeApi;
  onYouTubeIframeAPIReady?: () => void;
};

let apiRequest: Promise<YouTubeApi> | undefined;

function loadPlayerApi() {
  const page: PlayerWindow = window;
  if (page.YT?.Player) return Promise.resolve(page.YT);

  apiRequest ??= new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previousReady = page.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(fail, 15000);

    function cleanup() {
      window.clearTimeout(timeout);
      page.onYouTubeIframeAPIReady = previousReady;
    }

    function fail() {
      cleanup();
      script.remove();
      apiRequest = undefined;
      reject(new Error("Плеер недоступен"));
    }

    page.onYouTubeIframeAPIReady = () => {
      const api = page.YT;
      if (!api?.Player) return fail();
      cleanup();
      resolve(api);
      previousReady?.();
    };
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });

  return apiRequest;
}

export function FullscreenVideo({ videoUrl, title }: { videoUrl?: string | null; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const playerHost = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const embed = videoUrl ? youTubeEmbedUrl(videoUrl) : null;
  const cover = videoUrl ? youTubeThumbnailUrl(videoUrl) : null;

  function closeVideo() {
    dialog.current?.close();
    setPlaying(false);
  }

  useEffect(() => {
    const host = playerHost.current;
    const overlay = dialog.current;
    if (!playing || !embed || !host || !overlay) return;

    const url = new URL(embed);
    url.search = new URLSearchParams({
      autoplay: "1",
      enablejsapi: "1",
      fs: "0",
      origin: window.location.origin,
      playsinline: "1",
      rel: "0",
    }).toString();

    const frame = document.createElement("iframe");
    frame.src = url.href;
    frame.title = title;
    frame.allow = "autoplay; encrypted-media";
    frame.className = "h-full w-full border-0";
    host.append(frame);

    let active = true;
    let player: InstanceType<YouTubeApi["Player"]> | undefined;
    void loadPlayerApi()
      .then((api) => {
        if (!active) return;
        player = new api.Player(frame, {
          events: {
            onStateChange: ({ data }) => {
              if (active && data === 0) {
                closeVideo();
              }
            },
            onError: () => {
              if (active) setFailed(true);
            },
          },
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      player?.destroy();
      frame.remove();
    };
  }, [embed, playing, title]);

  if (!embed) {
    return <p className="type-secondary text-muted-foreground">{videoUrl ? "Видео недоступно." : "Видео пока не добавлено."}</p>;
  }

  return (
    <>
      <button
        type="button"
        className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl bg-foreground/5 px-4 text-primary"
        onClick={() => {
          dialog.current?.showModal();
          setFailed(false);
          setPlaying(true);
        }}
      >
        <VideoCover src={cover} className="absolute inset-0 size-full object-cover" />
        <span className="relative flex items-center gap-2 rounded-full bg-background/90 px-4 py-2">
          <Play aria-hidden className="size-5 shrink-0" />
          <span className="type-block">{title}</span>
        </span>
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
          <div ref={playerHost} className="min-h-0 flex-1" />
          {failed && <p role="status" className="px-4 pb-4 text-center">Не удалось подключить плеер. Сверните видео и попробуйте ещё раз.</p>}
        </div>
      </dialog>
    </>
  );
}
