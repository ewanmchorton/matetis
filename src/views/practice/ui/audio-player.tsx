"use client";

import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";

import { GlassCard } from "@/shared/ui/glass-card";

/** 300 → «5:00». */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Плеер практики. Без файла показывает макет с заданной длительностью. */
export function AudioPlayer({ src, durationSeconds = 0 }: { src?: string; durationSeconds?: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [failed, setFailed] = useState(false);

  async function togglePlayback() {
    const media = audio.current;
    if (!media) return;
    if (!media.paused) {
      media.pause();
      return;
    }
    setFailed(false);
    try {
      await media.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setFailed(true);
    }
  }

  const PlaybackIcon = playing ? Pause : Play;

  return (
    <GlassCard className="flex items-center gap-4 bg-background/80 px-5 py-4">
      {src && (
        <audio
          ref={audio}
          src={src}
          preload="metadata"
          onDurationChange={({ currentTarget }) =>
            setDuration(Number.isFinite(currentTarget.duration) ? currentTarget.duration : 0)
          }
          onTimeUpdate={({ currentTarget }) => setCurrent(currentTarget.currentTime)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => {
            setPlaying(false);
            setFailed(true);
          }}
        />
      )}
      <button
        type="button"
        disabled={!src}
        onClick={() => void togglePlayback()}
        aria-label={playing ? "Поставить запись на паузу" : "Слушать запись"}
        className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
      >
        <PlaybackIcon aria-hidden className={playing ? "size-5 fill-current" : "size-5 translate-x-px fill-current"} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="type-block text-foreground">Аудиозапись</p>
        {src ? (
          <input
            type="range"
            aria-label="Позиция воспроизведения"
            className="mt-1 block h-6 w-full accent-primary"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(current, duration)}
            disabled={!duration}
            onChange={(event) => {
              const media = audio.current;
              if (!media) return;
              media.currentTime = event.currentTarget.valueAsNumber;
              setCurrent(media.currentTime);
            }}
          />
        ) : (
          <div className="mt-2 h-1 rounded-full bg-primary/15" />
        )}
        <div className="mt-1.5 flex justify-between type-caption text-muted-foreground">
          <span>{clock(Math.floor(current))}</span>
          <span>{duration ? clock(Math.floor(duration)) : "…"}</span>
        </div>
        {failed && <p role="alert" className="mt-2 type-caption text-destructive">Не удалось воспроизвести запись.</p>}
      </div>
    </GlassCard>
  );
}
