"use client";

import { saveOfflineMarks, sendOrQueueMark } from "@/entities/program/api/offline-marks";

import { XIcon } from "lucide-react";
import { openOfflineScreen } from "@/shared/pwa/offline-navigation";
import { useProgramDate } from "@/entities/program/api/use-program-date";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { demoProgram, loadMyProgram, markDemoNavigatorRead } from "@/entities/program";
import { useBackgroundSave, usePendingSaves, useRemembered, useTabState } from "@/shared/lib/tab-memory";
import type { MyProgram, NavigatorToday } from "@/entities/program/server";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { typograph } from "@/shared/lib/typograph";
import { BackButton } from "@/shared/ui/back-button";
import { Button } from "@/shared/ui/button";
import { ContentParagraphs } from "@/shared/ui/content-paragraphs";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { ScreenLayout } from "@/widgets/screen-layout";

import { partBody } from "./part-body";

type NavigatorScreenContent = NavigatorToday & { imageSrc?: string | null };

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; navigator: NavigatorScreenContent | null };

/** Источник посланий Мастеров. Один на все, в базе не хранится. */
const MASTERS_BOOK = "«Книга Мудрости» Т.Н. Микушина";

/** «2006-07-04» → «4 июля 2006 года». */
function messageDate(givenOn: string) {
  const [year, month, day] = givenOn.split("-").map(Number);
  const dayMonth = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return `${dayMonth} ${year} года`;
}

const partTitleClass = "font-display text-[26px] leading-[1.2] font-medium text-foreground";

/** Экран навигатора дня: часть послания (на 7-й день – послание полностью), источник, задание, «Прочитано». */
export function NavigatorPage() {
  const day = useProgramDate(routes.navigator);
  return <NavigatorForDay key={day} day={day} />;
}

function NavigatorForDay({ day }: { day: string }) {
  const router = useRouter();
  function goBack() {
    if (!openOfflineScreen(routes.program)) router.push(routes.program);
  }
  const save = useBackgroundSave();
  const previous = useRemembered<{ program: MyProgram }>("program");
  const [state, setState, remember] = useTabState<State>(`navigator:${day}`, () => {
    const program = isStaticPrototype ? demoProgram() : previous?.program;
    if (!program || (!isStaticPrototype && program.today !== day)) return { status: "loading" };
    const navigator = program.navigator;
    return { status: "ready", navigator: navigator && { ...navigator, imageSrc: program.backgrounds.practice[0] ?? program.backgrounds.main } };
  });
  const [sourceOpen, setSourceOpen] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (isStaticPrototype) void loadMyProgram().then(({ navigator }) => setState({ status: "ready", navigator }));
  }, [setState]);

  useContentRefresh(async (signal) => {
    try {
      const navigator = await request<NavigatorScreenContent | null>("/api/program/navigator", { signal });
      if (!signal.aborted) setState({ status: "ready", navigator });
    } catch (error) {
      if (!signal.aborted) setState((current) => current.status === "ready" ? current : { status: "error", message: (error as Error).message });
    }
  }, "navigator");

  useEffect(() => {
    if (!sourceOpen) return;
    const close = (event: KeyboardEvent) => event.key === "Escape" && setSourceOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [sourceOpen]);

  const navigator = state.status === "ready" ? state.navigator : null;

  const readPending = usePendingSaves().includes("navigator");
  const read = Boolean(navigator?.read) || readPending;

  function markRead() {
    if (!navigator || read || pending) return;
    setPending(true);
    const readState = { status: "ready", navigator: { ...navigator, read: true } } as const;
    if (saveOfflineMarks([{ kind: "read", id: navigator.messageId, cycleDay: navigator.cycleDay }])) {
      goBack();
      return;
    }
    if (isStaticPrototype) {
      markDemoNavigatorRead();
      remember(readState);
    } else {
      save("navigator", async () => {
        await sendOrQueueMark({ kind: "read", id: navigator.messageId, cycleDay: navigator.cycleDay }, async () => {
          const result = await request<{ marked?: boolean }>("/api/program/navigator", {
            method: "POST", keepalive: true, signal: AbortSignal.timeout(10000),
            body: JSON.stringify({ messageId: navigator.messageId, cycleDay: navigator.cycleDay }),
          });
          if (result.marked !== false) remember(readState);
        });
      });
    }
    goBack();
  }

  const content = (
    <>
      {state.status === "loading" && <GlassCard aria-hidden className="h-96 animate-pulse" />}
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}
      {state.status === "ready" && !navigator && (
        <GlassCard>
          <p className="type-body text-muted-foreground">{typograph("Послание на сегодня пока не готово.")}</p>
        </GlassCard>
      )}

      {navigator && (
        <>
          <GlassCard className="flex flex-col gap-4 bg-background/80">
            {navigator.kind === "full" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <h2 className={partTitleClass}>{typograph(navigator.title)}</h2>
                  <p className="type-caption text-muted-foreground">
                    {navigator.masterName} · {messageDate(navigator.givenOn)}
                  </p>
                </div>
                {navigator.intro && <ContentParagraphs text={navigator.intro} />}
              </div>
            )}
            {navigator.parts.map((part, index) => {
              const body = partBody(part.title, part.body);
              return (
                <div key={index} className="flex flex-col gap-4">
                  <h2 className={partTitleClass}>{typograph(part.title)}</h2>
                  {body && <ContentParagraphs text={body} />}
                </div>
              );
            })}
            {navigator.closing && <ContentParagraphs text={navigator.closing} />}
            <button
              type="button"
              className="-my-3 min-h-11 self-start type-caption text-muted-foreground underline underline-offset-3"
              onClick={() => setSourceOpen(true)}
            >
              Источник
            </button>
          </GlassCard>

          {navigator.task && (
            <GlassCard className="space-y-2 border-primary/10 bg-[linear-gradient(rgb(53_88_70/0.08),rgb(53_88_70/0.08))] bg-background/80">
              <p className="type-caption text-primary">
                {navigator.newTask ? "Новое задание" : "Задание"} · день {navigator.cycleDay}
              </p>
              <ContentParagraphs text={navigator.task} />
            </GlassCard>
          )}

          {sourceOpen && (
            <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Источник">
              <button
                type="button"
                aria-label="Закрыть"
                className="absolute inset-0 bg-foreground/35"
                onClick={() => setSourceOpen(false)}
              />
              <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[440px] flex-col gap-3 rounded-t-3xl bg-background px-6 pt-3 pb-[calc(var(--safe-bottom)+28px)] shadow-[0_-4px_24px_rgb(41_44_40/0.12)]">
                <span aria-hidden className="h-1 w-10 self-center rounded-full bg-foreground/20" />
                <button
                  type="button"
                  aria-label="Закрыть"
                  className="absolute top-2 right-3 grid size-11 place-items-center text-muted-foreground"
                  onClick={() => setSourceOpen(false)}
                >
                  <XIcon className="size-5" />
                </button>
                <p className="mt-2 type-secondary text-muted-foreground">
                  {MASTERS_BOOK}
                  <br />
                  {navigator.masterName}
                </p>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );

  const date = new Date().toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

  return (
    <ScreenLayout
      variant="page"
      background={state.status === "loading" ? undefined : "04_earth_02_navigator"}
      imageSrc={navigator?.imageSrc}
      beforeTitle={
        <TextGlow kind="text">
          <p className="type-caption text-muted-foreground">{date}</p>
        </TextGlow>
      }
      title="Навигатор дня"
      subtitle={navigator?.newTask ? "Прочитайте послание ещё раз и выполните новое задание" : undefined}
      actions={
        <>
          <BackButton onClick={goBack} />
          <Button size="cta" className={read ? "flex-1 bg-primary/15 text-primary disabled:opacity-100" : "flex-1"} disabled={pending || !navigator || read} onClick={markRead}>
            Прочитано
          </Button>
        </>
      }
      afterHaze={content}
    />
  );
}
