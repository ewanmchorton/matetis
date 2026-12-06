"use client";

import { TextGlow } from "@/shared/ui/text-glow";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";

import {
  isAudioPractice,
  isAwarenessPractice,
  isThinkingPractice,
  loadMyProgram,
  numberedSteps,
  programAudioSrc,
  rememberedPractice,
} from "@/entities/program";
import type { ProgramPractice } from "@/entities/program/server";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { typograph } from "@/shared/lib/typograph";
import { BackButton } from "@/shared/ui/back-button";
import { Button } from "@/shared/ui/button";
import { FullscreenVideo } from "@/shared/ui/fullscreen-video";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

import { AudioPlayer } from "./audio-player";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; practice: ProgramPractice; imageSrc: string | null };

const daypartNames = { morning: "Утро", evening: "Вечер" } as const;

/** Длительность записи, пока аудио не загружено в админке. */
const PLACEHOLDER_AUDIO_SECONDS = 5 * 60;

/**
 * Экран практики. «Мышление по навигатору дня» – текст и заметки для себя;
 * практика с аудио («Внутренняя улыбка») – плеер и текст, без заметок.
 */
export function PracticePage({ practiceId }: { practiceId: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [note, setNote] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [pending, setPending] = useState(false);
  const notePath = `/api/program/notes/${encodeURIComponent(practiceId)}`;

  useLayoutEffect(() => {
    const practice = rememberedPractice(practiceId);
    if (!practice) {
      if (isStaticPrototype) void loadMyProgram().then(() => {
        const demo = rememberedPractice(practiceId);
        if (demo) setState({ status: "ready", practice: demo, imageSrc: null });
        else setState({ status: "error", message: "Практика не найдена" });
      });
      return;
    }
    setState({ status: "ready", practice, imageSrc: null });
  }, [practiceId]);

  useContentRefresh(async (signal) => {
    try {
      const program = await loadMyProgram("", signal);
      if (signal.aborted) return;
      const practices = [...program.morning, ...program.evening, ...program.weekly, ...program.awareness];
      const position = practices.findIndex((item) => item.id === practiceId);
      const practice = practices[position];
      if (!practice) {
        setState({ status: "error", message: "Практика сейчас недоступна" });
        return;
      }
      const backgrounds = program.backgrounds.practice;
      setState({ status: "ready", practice, imageSrc: backgrounds.length ? backgrounds[position % backgrounds.length] : null });
    } catch (error) {
      if (!signal.aborted) setState((current) => current.status === "ready" ? current : { status: "error", message: (error as Error).message });
    }
  }, practiceId);

  const withNotes = state.status === "ready" && isThinkingPractice(state.practice);
  useEffect(() => {
    if (!withNotes || isStaticPrototype) return;
    const controller = new AbortController();
    request<{ text: string }>(notePath, { signal: controller.signal }).then((saved) => {
      if (controller.signal.aborted) return;
      setNote(saved.text);
      setSavedNote(saved.text);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [notePath, withNotes]);

  const practice = state.status === "ready" ? state.practice : null;
  const withAudio = practice ? isAudioPractice(practice) : false;
  const reading = practice ? isAwarenessPractice(practice) : false;
  const practiceImage = state.status === "ready" ? state.imageSrc : null;

  // Пока практики нет, не рисуем экран: иначе на миг вспыхивает чужой фон и заголовок «Практика».
  if (state.status === "loading") return null;

  async function saveNote() {
    if (withAudio) return;
    if (note.trim() !== savedNote) await request(notePath, { method: "PUT", body: JSON.stringify({ text: note }) });
  }

  async function finish(done: boolean) {
    setPending(true);
    try {
      if (isStaticPrototype) return router.push(routes.program);
      await saveNote();
      if (done) {
        await request(`/api/program/practices/${encodeURIComponent(practiceId)}`, {
          method: "POST",
          body: JSON.stringify({ done: true }),
        });
      }
      router.push(routes.program);
    } catch (saveError) {
      setState({ status: "error", message: (saveError as Error).message });
      setPending(false);
    }
  }

  return (
    <ScreenLayout
      variant="page"
      background={reading || withAudio ? "04_earth_04_practice" : "04_earth_03_lizard"}
      imageSrc={practiceImage}
      beforeTitle={
        practice?.daypart && (
          <TextGlow kind="text">
            <p className="type-caption text-muted-foreground">{daypartNames[practice.daypart]} · каждый день</p>
          </TextGlow>
        )
      }
      title={practice?.title ?? "Практика"}
      pinActions={withAudio && !reading}
      actions={
        reading ? (
          <BackButton onClick={() => router.push(routes.program)} />
        ) : (
          <>
            <BackButton onClick={() => void finish(false)} />
            <Button size="cta" className="flex-1" disabled={pending || !practice} onClick={() => void finish(true)}>
              Выполнено
            </Button>
          </>
        )
      }
    >
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}
      {practice?.videoUrl && <FullscreenVideo videoUrl={practice.videoUrl} title={`Смотреть «${practice.title}»`} />}
      {practice && reading && (
        <GlassCard className="bg-background/80">
          <p className="type-body whitespace-pre-line text-foreground">{typograph(practice.body)}</p>
        </GlassCard>
      )}
      {practice && !reading && withAudio && (
        <>
          {practice.programAudio ? (
            <AudioPlayer
              key={practice.id}
              src={programAudioSrc(practice.id)}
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
          <p className="type-body text-foreground">{typograph(practice.body)}</p>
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
            placeholder="Пара строк, если хочется чем-то поделиться"
            maxLength={2000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </>
      )}
    </ScreenLayout>
  );
}

/** Пронумерованные шаги – списком с отступом под номером, остальное – абзацем. */
function PracticeText({ body }: { body: string }) {
  const steps = numberedSteps(body);
  if (!steps) return <p className="type-body whitespace-pre-line text-foreground">{typograph(body)}</p>;
  return (
    <ol className="list-decimal space-y-0 pl-6 type-body text-foreground marker:text-foreground">
      {steps.map((step) => (
        <li key={step}>{typograph(step)}</li>
      ))}
    </ol>
  );
}
