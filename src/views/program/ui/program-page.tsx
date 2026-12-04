"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ElementBadge, getElement } from "@/entities/element";
import { awarenessPreview, opensPracticeScreen, programAudioSrc } from "@/entities/program";
import type { MyProgram, ProgramPractice } from "@/entities/program/server";
import { PhrasePrompt } from "@/features/phrase-notifications";
import { routes } from "@/shared/config/routes";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { ScreenLayout } from "@/widgets/screen-layout";

import { useMyProgram } from "../api/program-api";
import { CompanionScreen } from "./companion-screen";
import { PracticeRow } from "./practice-row";
import { WeekLetters } from "./week-letters";
import { WelcomeVideo } from "./welcome-video";

const weekdays = ["понедельник", "вторник", "среду", "четверг", "пятницу", "субботу", "воскресенье"];

/** «2026-12-25» → «Пятница, 25 декабря». */
function longDate(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  const text = date.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Подпись под еженедельной практикой: когда сделана или что внутри. */
function weeklyMeta(practice: ProgramPractice) {
  if (practice.doneOn) {
    const index = (new Date(`${practice.doneOn}T12:00:00Z`).getUTCDay() + 6) % 7;
    return `Сделано в ${weekdays[index]}`;
  }
  return practiceMeta(practice);
}

function practiceMeta(practice: ProgramPractice) {
  if (practice.hasVideo) return "Видео";
  if (practice.hasAudio) return "Аудио";
  return undefined;
}

/** Заголовок как в макете 04_01: «Доброе утро, Ваня». */
function greeting(name: string) {
  const firstName = name.split(" ")[0];
  return firstName ? `Доброе утро, ${firstName}` : "Доброе утро";
}

/** Заголовок блока прямо на картинке: подложка по размеру текста, чтобы он читался. */
function SectionTitle({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="space-y-1">
        <TextGlow kind="title">
          <h2 className="type-section text-foreground">{title}</h2>
        </TextGlow>
        {note && (
          <TextGlow kind="text">
            <p className="type-caption text-muted-foreground">{note}</p>
          </TextGlow>
        )}
      </div>
      {action}
    </div>
  );
}

function DayBlock({
  title,
  practices,
  onDone,
}: {
  title: string;
  practices: ProgramPractice[];
  onDone: (ids: string[], done: boolean) => void;
}) {
  if (practices.length === 0) return null;
  const notDone = practices.filter((practice) => !practice.doneOn).map((practice) => practice.id);
  return (
    <section className="space-y-3" aria-label={title}>
      <SectionTitle
        title={title}
        action={
          notDone.length > 0 && (
            <Button
              variant="outline"
              size="cta-sm"
              className="h-9 rounded-xl border-white/60 bg-background/80 px-3 type-caption"
              onClick={() => onDone(notDone, true)}
            >
              Отметить всё
            </Button>
          )
        }
      />
      <GlassCard className="divide-y divide-foreground/8 px-5 py-1">
        {practices.map((practice) => (
          <PracticeRow
            key={practice.id}
            title={practice.title}
            meta={practiceMeta(practice)}
            audioSrc={practice.programAudio ? programAudioSrc(practice.id) : undefined}
            done={Boolean(practice.doneOn)}
            onDone={(done) => onDone([practice.id], done)}
            href={opensPracticeScreen(practice) ? `${routes.practice}/${practice.id}` : undefined}
          />
        ))}
      </GlassCard>
    </section>
  );
}

function NavigatorCard({ navigator }: { navigator: NonNullable<MyProgram["navigator"]> }) {
  return (
    <Link href={routes.navigator} className="block">
      <GlassCard className="space-y-3">
        <p className="type-caption text-muted-foreground">Навигатор дня</p>
        <h2 className="font-display text-[26px] leading-[1.2] font-medium text-foreground">{typograph(navigator.title)}</h2>
        <p className="flex items-center gap-1 type-secondary text-primary">
          {navigator.newTask ? "Новое задание" : "Внутри – задание на сегодня"}
          <ChevronRight className="size-4" aria-hidden />
        </p>
      </GlassCard>
    </Link>
  );
}

/** Главный экран программы: навигатор, утро, вечер, неделя, практики на стихию, осознания. */
export function ProgramPage() {
  const { state, actionError, companionScreen, markCompanionSeen, setDone, markWelcomeVideoSeen } = useMyProgram();
  const program = state.status === "ready" ? state.program : null;
  const element = program && getElement(program.season.elementId);
  const daily = program ? [...program.morning, ...program.evening] : [];
  const elementVideo = program?.elementVideo;

  const content = (
      <>
      {state.status === "loading" && <GlassCard aria-hidden className="h-72 animate-pulse" />}
      {state.status === "error" && (
        <GlassCard>
          <p role="alert" className="type-secondary text-destructive">
            {typograph(state.message)}
          </p>
        </GlassCard>
      )}

      {program && element && (
        <>
          <PhrasePrompt />
          {program.navigator && <NavigatorCard navigator={program.navigator} />}

          <DayBlock title="Утро" practices={program.morning} onDone={(ids, done) => void setDone(ids, done)} />
          <DayBlock title="Вечер" practices={program.evening} onDone={(ids, done) => void setDone(ids, done)} />

          <GlassCard className="space-y-3" aria-label="Эта неделя">
            <div className="flex items-center justify-between gap-3 type-caption text-muted-foreground">
              <span>Эта неделя</span>
              <span>
                Сегодня {daily.filter((practice) => practice.doneOn).length} из {daily.length}
              </span>
            </div>
            <WeekLetters week={program.week} today={program.today} />
            {program.programDay === 1 && (
              <p className="type-caption text-muted-foreground">
                {typograph("Буква заполняется после первой практики за день")}
              </p>
            )}
          </GlassCard>

          {(program.weekly.length > 0 || (elementVideo && !elementVideo.seen)) && (
            <section className="space-y-3" aria-label="На стихию">
              <SectionTitle title="На стихию" />
              <GlassCard className="divide-y divide-foreground/8 px-5 py-1">
                {elementVideo && !elementVideo.seen && (
                  <PracticeRow
                    title={`Видео по стихии ${element.genitive}`}
                    meta="Видео"
                    done={false}
                    href={routes.elementVideo}
                  />
                )}
                {program.weekly.map((practice) => (
                  <PracticeRow
                    key={practice.id}
                    title={practice.title}
                    meta={weeklyMeta(practice)}
                    href={practice.hasVideo ? `${routes.practice}/${practice.id}` : undefined}
                    done={Boolean(practice.doneOn)}
                    onDone={(done) => void setDone([practice.id], done)}
                  />
                ))}
              </GlassCard>
            </section>
          )}

          {program.awareness.length > 0 && (
            <section className="space-y-3" aria-label="Осознание">
              <SectionTitle title="Осознание" note="На стихию" />
              {program.awareness.map((practice) => (
                <Link key={practice.id} href={`${routes.practice}/${practice.id}`} className="block">
                  <GlassCard className="space-y-2">
                    <p className="flex items-center justify-between gap-3 type-caption text-muted-foreground">
                      <span>
                        {practice.weakElement
                          ? `Слабая стихия: ${getElement(practice.weakElement).name}`
                          : practice.title}
                      </span>
                      <ChevronRight className="size-4 shrink-0" aria-hidden />
                    </p>
                    {practice.body && (
                      <p className="type-body text-foreground">{typograph(awarenessPreview(practice.body))}</p>
                    )}
                  </GlassCard>
                </Link>
              ))}
            </section>
          )}

          {elementVideo?.seen && (
            <GlassCard className="px-5 py-1">
              <PracticeRow title={`Видео по стихии ${element.genitive}`} meta="Видео" done href={routes.elementVideo} />
            </GlassCard>
          )}

          {actionError && (
            <p role="alert" className="type-caption text-destructive">
              {typograph(actionError)}
            </p>
          )}

          {program.showWelcomeVideo && program.welcomeVideo && (
            <WelcomeVideo video={program.welcomeVideo} onSeen={() => void markWelcomeVideoSeen()} />
          )}
        </>
      )}

      {companionScreen && !(program?.showWelcomeVideo && program.welcomeVideo) && (
        <CompanionScreen
          key={JSON.stringify(companionScreen)}
          screen={companionScreen}
          onNext={() => void markCompanionSeen()}
        />
      )}
      </>
    );

  return (
    <ScreenLayout
      variant="page"
      background="04_earth_01_program"
      imageSrc={program?.backgrounds.main}
      title={program ? greeting(program.person.name) : "Программа"}
      subtitle={
        program && element ? (
          <span className="flex flex-col gap-2">
            <span className="flex flex-wrap items-center gap-2">
              {program.person.typeName && <span>Тип «{program.person.typeName}»</span>}
              {program.person.typeName && <span aria-hidden>·</span>}
              <span>стихия</span>
              <ElementBadge element={element} />
            </span>
            <span>{longDate(program.today)}</span>
          </span>
        ) : undefined
      }
      afterHaze={content}
    />
  );
}
