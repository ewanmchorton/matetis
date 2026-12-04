"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { getElement } from "@/entities/element";
import { demoProgram, loadMyProgram } from "@/entities/program";
import type { MyProgram } from "@/entities/program/server";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { useContentRefresh } from "@/shared/lib/use-content-refresh";
import { typograph } from "@/shared/lib/typograph";
import { FullscreenVideo } from "@/shared/ui/fullscreen-video";
import { BackButton } from "@/shared/ui/back-button";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { ScreenLayout } from "@/widgets/screen-layout";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; program: MyProgram };

/** Карточка видео по стихии: видео смотрят здесь, «Просмотрено» убирает его из «На стихию». */
export function ElementVideoPage() {
  const router = useRouter();
  const [state, setState] = useState<State>(() => isStaticPrototype ? { status: "ready", program: demoProgram() } : { status: "loading" });
  const [pending, setPending] = useState(false);

  useContentRefresh(async (signal) => {
    try {
      const program = await loadMyProgram("", signal);
      if (!signal.aborted) setState({ status: "ready", program });
    } catch (error) {
      if (!signal.aborted) setState((current) => current.status === "ready" ? current : { status: "error", message: (error as Error).message });
    }
  }, "element-video");

  const program = state.status === "ready" ? state.program : null;
  const video = program?.elementVideo ?? null;

  async function markSeen() {
    setPending(true);
    try {
      await request("/api/program/element-video", { method: "POST" });
      router.push(routes.program);
    } catch (seenError) {
      setState({ status: "error", message: (seenError as Error).message });
      setPending(false);
    }
  }

  return (
    <ScreenLayout
      variant="page"
      background="11_water"
      imageSrc={program?.backgrounds.element ?? program?.backgrounds.main}
      title={program ? `Видео по стихии ${getElement(program.season.elementId).genitive}` : "Видео по стихии"}
      actions={
        <>
          <BackButton onClick={() => router.push(routes.program)} />
          {video && !video.seen && (
            <Button size="cta" className="flex-1" disabled={pending} onClick={() => void markSeen()}>
              Просмотрено
            </Button>
          )}
        </>
      }
    >
      {state.status === "loading" && <GlassCard aria-hidden className="h-56 animate-pulse" />}
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}
      {state.status === "ready" && !video && (
        <GlassCard>
          <p className="type-body text-muted-foreground">{typograph("Видео по стихии пока не добавлено.")}</p>
        </GlassCard>
      )}
      {video && (
        <>
          <FullscreenVideo videoUrl={video.videoUrl} title="Смотреть видео по стихии" />
          {video.body && (
            <GlassCard className="bg-background/80">
              <p className="type-body text-foreground">{typograph(video.body)}</p>
            </GlassCard>
          )}
        </>
      )}
    </ScreenLayout>
  );
}
