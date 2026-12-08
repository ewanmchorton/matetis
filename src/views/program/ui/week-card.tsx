"use client";

import { useEffect, useRef } from "react";
import type { MyProgram } from "@/entities/program/server";
import { GlassCard } from "@/shared/ui/glass-card";
import { WeekLetters } from "./week-letters";
import { createWeekEffect } from "./week-soft";
import "./week-soft.css";

type Props = {
  week: MyProgram["week"];
  today: string;
  userId: string;
  confirmedDays: number;
  previewRun?: number;
};

export function WeekCard({ week, today, userId, confirmedDays, previewRun }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const effect = useRef<ReturnType<typeof createWeekEffect> | null>(null);
  const weekId = week[0]?.day;
  const ready = week.length === 7;

  useEffect(() => {
    if (!ready || !host.current || !card.current) return;
    const controller = createWeekEffect({
      host: host.current,
      card: card.current,
      circles: card.current.querySelectorAll("[data-week-circle]"),
    });
    effect.current = controller;
    return () => {
      controller.destroy();
      effect.current = null;
    };
  }, [weekId, ready]);

  useEffect(() => {
    if (previewRun !== undefined) {
      if (previewRun > 0) effect.current?.replayPreview();
    } else if (ready && weekId && userId) {
      void effect.current?.update({ userId, weekId, completed: confirmedDays });
    }
  }, [userId, weekId, ready, confirmedDays, previewRun]);

  return (
    <div className="matetis-week-host" ref={host}>
      <GlassCard ref={card} className="space-y-3" aria-label="Эта неделя">
        <p className="type-caption text-muted-foreground">Эта неделя</p>
        <WeekLetters week={week} today={today} />
      </GlassCard>
    </div>
  );
}
