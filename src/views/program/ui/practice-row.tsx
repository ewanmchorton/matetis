"use client";

import { ChevronRight } from "lucide-react";
import { ProgramLink } from "./program-link";
import { useEffect, useRef, useState } from "react";

import { typograph } from "@/shared/lib/typograph";
import { useOfflineAudio } from "@/shared/pwa/offline-audio";
import { AudioPlayButton, toggleAudio } from "@/shared/ui/audio-play-button";
import { Checkbox } from "@/shared/ui/checkbox";

const checkboxClass = "size-6 rounded-md border-primary/40 bg-background/70 [&_svg]:size-4!";

/**
 * Строка практики: галочка «сделано», название, подпись. Стрелка – если у практики свой экран (href).
 * Без onDone галочку нажать нельзя: отметка ставится на экране практики.
 */
export function PracticeRow({
  title,
  meta,
  done,
  onDone,
  href,
  audioSrc,
}: {
  title: string;
  meta?: string;
  done: boolean;
  onDone?: (done: boolean) => void;
  href?: string;
  audioSrc?: string;
}) {
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block type-block text-foreground">{typograph(title)}</span>
      {meta && <span className="block type-caption text-muted-foreground">{meta}</span>}
    </span>
  );
  const arrow = <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />;

  return (
    <div className="flex min-h-14 flex-wrap items-center gap-x-4 py-2">
      <Checkbox
        className={`${checkboxClass} disabled:opacity-100`}
        aria-label={`${title}: сделано`}
        checked={done}
        disabled={!onDone}
        onCheckedChange={(value) => onDone?.(value === true)}
      />
      {href ? (
        <ProgramLink href={href} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
          {text}
          {!audioSrc && arrow}
        </ProgramLink>
      ) : (
        text
      )}
      {audioSrc && (
        <RowAudio key={audioSrc} src={audioSrc} title={title} onEnded={!done && onDone ? () => onDone(true) : undefined} />
      )}
    </div>
  );
}

function RowAudio({ src, title, onEnded }: { src: string; title: string; onEnded?: () => void }) {
  const source = useOfflineAudio(src);
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const media = audio.current;
    return () => media?.pause();
  }, []);
  return (
    <>
      <audio
        ref={audio}
        src={source}
        preload="none"
        onPlay={() => setPlaying(true)}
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
      <AudioPlayButton title={title} playing={playing} onClick={() => void toggleAudio(audio.current, setFailed)} />
      {failed && <p role="alert" className="w-full type-caption text-destructive">Не удалось воспроизвести запись.</p>}
    </>
  );
}
