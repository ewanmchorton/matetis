"use client";

import { X } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";

import { youTubeEmbedUrl, youTubeThumbnailUrl } from "@/shared/lib/youtube";
import { Button } from "@/shared/ui/button";
import { VideoCover } from "@/shared/ui/video-cover";
import { YouTubePlayer } from "@/shared/ui/youtube-player";

export function WelcomeVideo({ video, onSeen }: { video: { videoUrl: string }; onSeen: () => Promise<void> }) {
  const embed = youTubeEmbedUrl(video.videoUrl);
  const [closed, setClosed] = useState(false);
  const [failure, setFailure] = useState<"playback" | "save" | null>(null);
  const saving = useRef(false);

  async function finish() {
    if (saving.current) return;
    saving.current = true;
    setFailure(null);
    try {
      await onSeen();
      setClosed(true);
    } catch {
      setFailure("save");
    } finally {
      saving.current = false;
    }
  }

  if (closed) return null;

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
          onClick={() => setClosed(true)}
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
            onEnded={() => void finish()}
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
          {failure === "save" && <Button onClick={() => void finish()}>Повторить</Button>}
        </div>
      )}
    </div>,
    document.body,
  );
}
