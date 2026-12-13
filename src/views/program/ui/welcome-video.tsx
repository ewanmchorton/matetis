"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { inOfflineShell } from "@/shared/pwa/offline-navigation";
import { useIsClient } from "@/shared/lib/use-is-client";
import { youTubeEmbedUrl, youTubeThumbnailUrl } from "@/shared/lib/youtube";
import { Button } from "@/shared/ui/button";
import { VideoCover } from "@/shared/ui/video-cover";
import { YouTubePlayer } from "@/shared/ui/youtube-player";

export function WelcomeVideo({ video, replay, onSave, onStarted, onClose }: {
  video: { videoUrl: string };
  replay: boolean;
  onSave: (defer: boolean) => Promise<void>;
  onStarted: () => void;
  onClose: () => void;
}) {
  const isClient = useIsClient();
  // Без сети оставляем приветствие до следующего открытия с интернетом.
  const [disconnected, setDisconnected] = useState(false);
  useEffect(() => {
    const defer = () => setDisconnected(true);
    window.addEventListener("offline", defer);
    return () => window.removeEventListener("offline", defer);
  }, []);
  const embed = youTubeEmbedUrl(video.videoUrl);
  const [isRepeat] = useState(replay);
  const [failure, setFailure] = useState<"playback" | "save" | null>(null);
  const playback = useRef<Promise<void> | null>(null);
  const closing = useRef(false);
  const began = useRef(false);
  const closeRequested = useRef(false);

  function start() {
    began.current = true;
    onStarted();
    setFailure(null);
    playback.current ??= onSave(false).catch((error: unknown) => {
      playback.current = null;
      setFailure("save");
      throw error;
    });
    return playback.current;
  }

  async function finish(played: boolean) {
    if (closing.current) return;
    closeRequested.current = true;
    closing.current = true;
    setFailure(null);
    try {
      if (played || playback.current) await start();
      else await onSave(!isRepeat);
      onClose();
    } catch {
      setFailure("save");
    } finally {
      closing.current = false;
    }
  }

  if (!isClient || disconnected || inOfflineShell() || navigator.onLine === false) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Приветственное видео"
      className="fixed inset-0 z-50 flex h-dvh flex-col bg-black text-white"
    >
      <div className="flex justify-end px-3 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          type="button"
          aria-label="Свернуть видео"
          className="grid size-11 place-items-center"
          onClick={() => void finish(began.current)}
        >
          <X aria-hidden className="size-6" />
        </button>
      </div>
      {embed && (
        <div className="relative mx-auto min-h-0 w-full max-w-[max(440px,56.25dvh)] flex-1">
          <VideoCover
            src={youTubeThumbnailUrl(video.videoUrl)}
            className="absolute inset-0 size-full object-cover"
          />
          <YouTubePlayer
            embed={embed}
            title="Приветственное видео"
            onStarted={() => {
              void start().catch(() => undefined);
            }}
            onEnded={() => void finish(true)}
            onError={() => setFailure("playback")}
            className="absolute inset-0"
          />
        </div>
      )}
      {(!embed || failure) && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-black/90 px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <p role="alert">
            {failure === "save" ? "Не удалось сохранить просмотр." : "Не удалось открыть приветственное видео."}
          </p>
          {failure === "save" && <Button onClick={() => {
            if (closeRequested.current) void finish(began.current);
            else void start().catch(() => undefined);
          }}>Повторить</Button>}
        </div>
      )}
    </div>,
    document.body,
  );
}
