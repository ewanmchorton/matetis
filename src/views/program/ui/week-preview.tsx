"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { ScreenLayout } from "@/widgets/screen-layout";
import { WeekCard } from "./week-card";

const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];

export function WeekPreview() {
  const [run, setRun] = useState(0);
  const week = days.map((day, i) => ({ day, done: i < 6 || run > 0 }));
  return (
    <ScreenLayout variant="page" title="Эта неделя" hideHeading background="04_earth_01_program">
      <WeekCard week={week} today={days[6]} userId="preview" confirmedDays={run ? 7 : 6} previewRun={run} />
      <Button onClick={() => setRun((value) => value + 1)}>
        {run ? "Повторить анимацию" : "Собрать последнюю букву"}
      </Button>
    </ScreenLayout>
  );
}
