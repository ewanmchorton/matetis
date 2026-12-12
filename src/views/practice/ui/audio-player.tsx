"use client";

import { useEffect, useRef, useState } from "react";

import { offlineMember } from "@/shared/lib/member-snapshots";
import { saveAudio, useOfflineAudio } from "@/shared/pwa/offline-audio";
import { AudioPlayButton, toggleAudio } from "@/shared/ui/audio-play-button";
import { GlassCard } from "@/shared/ui/glass-card";

/** 300 → «5:00». */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Плеер практики. Без файла показывает макет с заданной длительностью. */
export function AudioPlayer({ src, durationSeconds = 0, onEnded }: { src?: string; durationSeconds?: number; onEnded?: () => void }) {
  const source = useOfflineAudio(src);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const media = audio.current;
    return () => media?.pause();
  }, []);

  return (
    <GlassCard className="flex items-center gap-4 bg-background/80 px-5 py-4">
      {src && (
        <audio
          ref={audio}
          src={source}
          preload="metadata"
          onDurationChange={({ currentTarget }) =>
            setDuration(Number.isFinite(currentTarget.duration) ? currentTarget.duration : 0)
          }
          onTimeUpdate={({ currentTarget }) => setCurrent(currentTarget.currentTime)}
          onPlay={() => {
            setPlaying(true);
            // В отличие от программы, записи библиотеки сохраняем только после запуска.
            const owner = offlineMember()?.owner;
            if (owner && source === src && src.includes("?v=")) {
              void saveAudio(owner, src).catch(() => undefined);
            }
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            onEnded?.();
          }}
          onError={() => {
            setPlaying(false);
            setFailed(true);
          }}
        />
      )}
      <AudioPlayButton
        disabled={!src}
        playing={playing}
        onClick={() => void toggleAudio(audio.current, setFailed)}
      />
      <div className="min-w-0 flex-1">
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
