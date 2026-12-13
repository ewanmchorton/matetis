"use client";

import { saveOfflineMarks, sendOrQueueMark } from "@/entities/program/api/offline-marks";

import { CheckIcon } from "lucide-react";

import { TextGlow } from "@/shared/ui/text-glow";
import { inOfflineShell, openOfflineScreen } from "@/shared/pwa/offline-navigation";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  isAudioPractice,
  isAwarenessPractice,
  isThinkingPractice,
  loadMyProgram,
  numberedSteps,
  programAudioSrc,
  demoProgram,
} from "@/entities/program";
import { useBackgroundSave, usePendingSaves, useRemembered } from "@/shared/lib/tab-memory";
import type { MyProgram, ProgramPractice } from "@/entities/program/server";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { typograph } from "@/shared/lib/typograph";
import { BackButton } from "@/shared/ui/back-button";
import { Button } from "@/shared/ui/button";
import { FullscreenVideo } from "@/shared/ui/fullscreen-video";
import { ContentParagraphs } from "@/shared/ui/content-paragraphs";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

import { AudioPlayer } from "./audio-player";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; practice: ProgramPractice; reading: boolean; today: string; imageSrc: string | null };

const daypartNames = { morning: "Утро", evening: "Вечер" } as const;

/** Длительность записи, пока аудио не загружено в админке. */
const PLACEHOLDER_AUDIO_SECONDS = 5 * 60;

/**
 * Экран практики. «Мышление по навигатору дня» – текст и заметки для себя;
 * практика с аудио («Внутренняя улыбка») – плеер и текст, без заметок.
 */
export function PracticePage({ practiceId }: { practiceId: string }) {
  const router = useRouter();
  function goBack() {
    if (!openOfflineScreen(routes.program)) router.push(routes.program);
  }
  const save = useBackgroundSave();
  const previous = useRemembered<{ program: MyProgram }>("program");
  const [state, setState] = useState<State>(() => {
    const program = isStaticPrototype ? demoProgram() : previous?.program;
    return program ? practiceState(program, practiceId) : { status: "loading" };
  });
  const [note, setNote] = useState("");
  const edited = useRef(false);
  const [savedNote, setSavedNote] = useState("");
  const [pending, setPending] = useState(false);
  const markRequest = useRef<{ id: string; promise: Promise<unknown> } | null>(null);
  const notePath = `/api/program/notes/${encodeURIComponent(practiceId)}`;

  useContentRefresh(async (signal) => {
    try {
      const program = await loadMyProgram("", signal);
      if (signal.aborted) return;
      setState(practiceState(program, practiceId));
    } catch (error) {
      if (!signal.aborted) setState((current) => current.status === "ready" ? current : { status: "error", message: (error as Error).message });
    }
  }, practiceId);

  const withNotes = state.status === "ready" && isThinkingPractice(state.practice);
  useEffect(() => {
    if (!withNotes || isStaticPrototype || inOfflineShell()) return;
    const controller = new AbortController();
    request<{ text: string }>(notePath, { signal: controller.signal }).then((saved) => {
      if (controller.signal.aborted) return;
      if (!edited.current) setNote(saved.text);
      setSavedNote(saved.text);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [notePath, withNotes]);

  const practice = state.status === "ready" ? state.practice : null;
  const savingDone = usePendingSaves().includes(`done:${practiceId}`);
  const completed = Boolean(practice?.doneOn) || savingDone;
  const withAudio = practice ? isAudioPractice(practice) : false;
  const reading = state.status === "ready" && state.reading;
  const practiceImage = state.status === "ready" ? state.imageSrc : null;

  async function saveNote() {
    if (!withNotes || !edited.current) return;
    if (note.trim() !== savedNote) await request(notePath, { method: "PUT", keepalive: true, body: JSON.stringify({ text: note }) });
  }

  async function markDone() {
    if (state.status !== "ready" || state.practice.doneOn || isStaticPrototype) return;
    if (saveOfflineMarks([{ kind: "practice", id: practiceId, done: true }])) return;
    if (markRequest.current?.id === practiceId) {
      await markRequest.current.promise;
      return;
    }
    const promise = sendOrQueueMark({ kind: "practice", id: practiceId, done: true }, () => request(`/api/program/practices/${encodeURIComponent(practiceId)}`, {
      method: "POST",
      body: JSON.stringify({ done: true }),
      keepalive: true, signal: AbortSignal.timeout(10000),
    }));
    markRequest.current = { id: practiceId, promise };
    try {
      await promise;
      setState((current) =>
        current.status === "ready" && current.practice.id === practiceId && current.today === state.today
          ? { ...current, practice: { ...current.practice, doneOn: current.today } }
          : current,
      );
    } finally {
      if (markRequest.current?.promise === promise) markRequest.current = null;
    }
  }

  function mediaEnded() {
    if (practice && !completed && !isStaticPrototype) {
      save(`done:${practiceId}`, markDone);
    }
  }

  async function finish(done: boolean) {
    setPending(true);
    if (!isStaticPrototype && (done || (withNotes && edited.current))) {
      save(`${done ? "done" : "note"}:${practiceId}`, async () => {
        await saveNote();
        if (done) await markDone();
      });
    }
    goBack();
  }

  return (
    <ScreenLayout
      variant="page"
      localBackground
      pinActions={reading}
      background={practice ? (reading || withAudio || practice.strength ? "04_earth_04_practice" : "04_earth_03_lizard") : undefined}
      imageSrc={practiceImage}
      beforeTitle={
        practice?.daypart && (
          <TextGlow kind="text">
            <p className="type-caption text-muted-foreground">{daypartNames[practice.daypart]} · каждый день</p>
          </TextGlow>
        )
      }
      title={practice?.title ?? "Практика"}
      actions={
        reading ? (
          // На iOS создаём слой кнопки сразу, до первого касания и сдвига :active.
          <BackButton className="transform-gpu transition-colors" onClick={goBack} />
        ) : (
          <>
            <BackButton onClick={() => void finish(false)} />
            <Button
              size="cta"
              className={completed ? "flex-1 bg-primary/15 text-primary disabled:opacity-100" : "flex-1"}
              disabled={pending || !practice || completed}
              onClick={() => void finish(true)}
            >
              {completed && <CheckIcon aria-hidden />}
              Выполнено
            </Button>
          </>
        )
      }
    >
      {state.status === "loading" && <GlassCard aria-hidden className="h-40 animate-pulse" />}
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}
      {practice?.videoUrl && <FullscreenVideo onEnded={reading ? undefined : mediaEnded} videoUrl={practice.videoUrl} title={`Смотреть «${practice.title}»`} />}
      {practice && reading && (
        <GlassCard className="bg-background/80">
          <ContentParagraphs text={practice.body} />
        </GlassCard>
      )}
      {practice && !reading && withAudio && (
        <>
          {practice.programAudio ? (
            <AudioPlayer
              key={practice.id}
              src={programAudioSrc(practice.id, practice.audioVersion)}
              onEnded={mediaEnded}
            />
          ) : isStaticPrototype ? (
            <AudioPlayer durationSeconds={PLACEHOLDER_AUDIO_SECONDS} />
          ) : null}
          {practice.body && (
            <GlassCard className="bg-background/80">
              <PracticeText body={practice.body} />
            </GlassCard>
          )}
        </>
      )}
      {practice && !reading && !withAudio && practice.body && (
        <GlassCard className="bg-background/80">
          {practice.strength && (
            <div className="mb-4">
              <p className="type-caption text-muted-foreground">Ваше качество</p>
              <h2 className="mt-1 type-section text-primary">{typograph(practice.strength.quality)}</h2>
            </div>
          )}
          <PracticeText body={practice.body} />
        </GlassCard>
      )}
      {practice?.strength?.excerpt && (
        <GlassCard className="space-y-3 bg-background/80">
          <h2 className="type-section">{typograph(practice.strength.excerpt.title)}</h2>
          <ContentParagraphs text={practice.strength.excerpt.body} />
        </GlassCard>
      )}
      {withNotes && (
        <>
          <TextGlow kind="text">
            <label htmlFor="practice-note" className="block type-secondary text-muted-foreground">Заметки для себя</label>
          </TextGlow>
          <textarea
            id="practice-note"
            className="min-h-40 w-full resize-none rounded-3xl border border-white/60 bg-background/70 p-5 type-body text-foreground backdrop-blur-[6px] outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            readOnly={inOfflineShell()}
            placeholder={inOfflineShell() ? "Для записи в журнал нужен интернет" : "Пара строк, если хочется чем-то поделиться"}
            maxLength={2000}
            value={note}
            onChange={(event) => { edited.current = true; setNote(event.target.value); }}
          />
        </>
      )}
    </ScreenLayout>
  );
}

function findPractice(program: Awaited<ReturnType<typeof loadMyProgram>>, practiceId: string) {
  const practices = [...program.morning, ...program.evening, ...program.weekly, ...program.awareness];
  const position = practices.findIndex((practice) => practice.id === practiceId);
  return { practice: practices[position], position };
}

function practiceState(program: MyProgram, id: string): State {
  const { practice, position } = findPractice(program, id);
  if (!practice) return { status: "error", message: "Практика сейчас недоступна" };
  const backgrounds = program.backgrounds.practice;
  return { status: "ready", practice, reading: isAwarenessPractice(program, id), today: program.today, imageSrc: backgrounds[position % backgrounds.length] ?? null };
}

/** Пронумерованные шаги – списком с отступом под номером, остальное – абзацем. */
function PracticeText({ body }: { body: string }) {
  const steps = numberedSteps(body);
  if (!steps) return <ContentParagraphs text={body} />;
  return (
    <ol className="list-decimal space-y-0 pl-6 type-body text-foreground marker:text-foreground">
      {steps.map((step) => (
        <li key={step}>{typograph(step)}</li>
      ))}
    </ol>
  );
}
