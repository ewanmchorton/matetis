"use client";

import { ChevronRight } from "lucide-react";
import { ProgramLink, ProgramNavigation } from "./program-link";
import { useEffect, useState, type ReactNode } from "react";

import { ElementBadge, getElement } from "@/entities/element";
import { awarenessPreview, opensPracticeScreen, programAudioSrc } from "@/entities/program";
import type { MyProgram, ProgramPractice } from "@/entities/program/server";
import { PhrasePrompt } from "@/features/phrase-notifications";
import { routes } from "@/shared/config/routes";
import { useIsClient } from "@/shared/lib/use-is-client";
import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { LaunchReady } from "@/shared/ui/launch-splash/launch-splash";
import { appPath } from "@/shared/config/app-path";
import { backgroundSrc, ScreenLayout } from "@/widgets/screen-layout";

import { hasPracticeContent } from "@/entities/program/model/has-practice-content";

import { useTabPreparation } from "@/shared/lib/tab-memory";
import { useMyProgram } from "../api/program-api";
import { CompanionScreen } from "./companion-screen";
import { PracticeRow } from "./practice-row";
import { WeekCard } from "./week-card";
import { WelcomeVideo } from "./welcome-video";

/** «2026-12-25» → «Пятница, 25 декабря». */
function longDate(day: string) {
  const date = new Date(`${day}T12:00:00Z`);
  const text = date.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const weeksFormat = new Intl.NumberFormat("ru", { style: "unit", unit: "week", unitDisplay: "long" });

function seasonalPracticeMeta(practice: ProgramPractice) {
  if (practice.strength) {
    const count = practice.strengthDays?.length ?? (practice.doneOn ? 1 : 0);
    return ["3 раза в неделю", "Вернитесь ещё дважды", "Вернитесь ещё раз"][count] ?? "Возвращайтесь по отклику";
  }
  if (practice.meditationWeeks === undefined) return "Раз в неделю";
  return practice.meditationWeeks === null ? "На всю стихию" : weeksFormat.format(practice.meditationWeeks);
}

function practiceMeta(practice: ProgramPractice) {
  if (practice.hasVideo) return "Видео";
  if (practice.hasAudio) return "Аудио";
  return undefined;
}

/**
 * Заголовок как в макете 04_01: «Доброе утро, Ваня». По часам телефона:
 * 3–12 – утро, 12–17 – день, 17–23 – вечер, 23–3 – ночь.
 */
function greeting(name: string, hour: number) {
  const words =
    hour >= 3 && hour < 12
      ? "Доброе утро"
      : hour >= 12 && hour < 17
        ? "Добрый день"
        : hour >= 17 && hour < 23
          ? "Добрый вечер"
          : "Доброй ночи";
  const firstName = name.split(" ")[0];
  return firstName ? `${words}, ${firstName}` : words;
}

/** Заголовок блока прямо на картинке: подложка по размеру текста, чтобы он читался. */
function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <TextGlow kind="section">
        <h2 className="type-section text-foreground">{title}</h2>
      </TextGlow>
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
            audioSrc={practice.programAudio ? programAudioSrc(practice.id, practice.audioVersion) : undefined}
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
  const task = navigator.read ? navigator.task?.trim() : undefined;
  return (
    <ProgramLink href={routes.navigator} className="block">
      <GlassCard className="space-y-3">
        <p className="type-caption text-muted-foreground">Навигатор дня</p>
        <h2 className="font-display text-[26px] leading-[1.2] font-medium whitespace-pre-line text-foreground">
          {typograph(task || navigator.title)}
        </h2>
        <p className="flex items-center gap-1 type-secondary text-primary">
          {navigator.read ? "Прочитано" : navigator.newTask ? "Новое задание" : "Внутри – задание на сегодня"}
          <ChevronRight className="size-4" aria-hidden />
        </p>
      </GlassCard>
    </ProgramLink>
  );
}

/** Главный экран программы: навигатор, утро, вечер, неделя, практики на стихию, осознания. */
// При переходе с конца длинной программы на короткую карточку iOS сбрасывает
// прокрутку документа и перестраивает закреплённые слои. Прокручиваем только список.
// Переносим отступ от меню из рамки вкладок внутрь прокручиваемой области.
type ProgramPageProps = { initialProgram?: MyProgram | null; initialHour?: number | null };

export function ProgramPage(props: ProgramPageProps) {
  return (
    <div data-program-scroll className="h-dvh flex-none overflow-y-auto -mb-[calc(var(--nav-inset)+var(--nav-height))] pb-[calc(var(--nav-inset)+var(--nav-height))]">
      <ProgramContent {...props} />
    </div>
  );
}

function ProgramContent({ initialProgram = null, initialHour = null }: ProgramPageProps) {
  // При первом рендере повторяем час из HTML, даже если за время загрузки уже наступил полдень.
  const hour = useIsClient() ? new Date().getHours() : initialHour;
  const {
    state, actionError, companionScreen, markCompanionSeen, setDone,
    markElementVideoSeen, markWelcomeVideoSeen,
  } = useMyProgram(initialProgram);
  const program = state.status === "ready" ? state.program : null;
  // Кеш хранит файл, но первый показ CSS-фона всё равно требует декодирования.
  // Подготавливаем уникальные картинки текущей программы, не задерживая открытие.
  const pictures = program?.backgrounds.practice;
  const memory = useTabPreparation();
  useEffect(() => {
    if (!pictures || !memory) return;
    const urls = pictures.length
      ? pictures.map(path => appPath(path))
      : [backgroundSrc("04_earth_03_lizard"), backgroundSrc("04_earth_04_practice")];
    // Только текущий набор и только до выхода из аккаунта. В localStorage картинки не пишем.
    const key = "practice-backgrounds";
    const previous = memory.read<Map<string, HTMLImageElement>>(key);
    const prepared = new Map<string, HTMLImageElement>();
    for (const url of new Set(urls)) {
      const existing = previous?.get(url);
      if (existing && (!existing.complete || existing.naturalWidth)) {
        prepared.set(url, existing);
        continue;
      }
      const image = new Image();
      image.fetchPriority = "low";
      image.src = url;
      prepared.set(url, image);
      void image.decode().catch(() => undefined);
    }
    memory.save(key, prepared);
  }, [pictures, memory]);
  const [welcomeStatus, setWelcomeStatus] = useState<"initial" | "playing" | "closed">("initial");
  const welcomeOpen = welcomeStatus === "playing" || (welcomeStatus === "initial" && program?.showWelcomeVideo);
  const element = program && getElement(program.season.elementId);
  const elementVideo = program?.elementVideo;
  const visibleElementVideo = elementVideo && (!elementVideo.seen || elementVideo.seenThisWeek) ? elementVideo : null;
  const morning = program?.morning.filter(hasPracticeContent) ?? [];
  const evening = program?.evening.filter(hasPracticeContent) ?? [];
  const weekly = program?.weekly.filter(hasPracticeContent) ?? [];
  const awareness = program?.awareness.filter(hasPracticeContent) ?? [];

  const [leaving, setLeaving] = useState(false);
  const content = (
      <ProgramNavigation.Provider value={setLeaving}>
      {program && <LaunchReady background={program.backgrounds.main ? appPath(program.backgrounds.main) : backgroundSrc("04_earth_01_program")} />}
      {state.status === "error" && <LaunchReady />}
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

          <DayBlock title="Утро" practices={morning} onDone={(ids, done) => void setDone(ids, done)} />
          <DayBlock title="Вечер" practices={evening} onDone={(ids, done) => void setDone(ids, done)} />

          <WeekCard week={program.week} today={program.today} userId={program.userId} confirmedDays={program.confirmedWeekDays} />

          {(weekly.length > 0 || visibleElementVideo) && (
            <section className="space-y-3" aria-label="На стихию">
              <SectionTitle title="На стихию" />
              <GlassCard className="divide-y divide-foreground/8 px-5 py-1">
                {visibleElementVideo && (
                  <PracticeRow
                    title={`Видео по стихии ${element.genitive}`}
                    meta={visibleElementVideo.seen ? "Видео доступно в Библиотеке до конца стихии" : "Видео"}
                    done={visibleElementVideo.seen}
                    onDone={visibleElementVideo.seen ? undefined : (done) => {
                      if (done) void markElementVideoSeen();
                    }}
                    href={`${routes.libraryElement}?from=program`}
                  />
                )}
                {weekly.map((practice) => (
                  <PracticeRow
                    key={practice.id}
                    title={practice.title}
                    meta={seasonalPracticeMeta(practice)}
                    href={opensPracticeScreen(practice) ? `${routes.practice}/${practice.id}` : undefined}
                    done={Boolean(practice.doneOn)}
                    onDone={practice.strength && practice.doneOn && practice.doneOn !== program.today
                      ? undefined
                      : (done) => void setDone([practice.id], done)}
                  />
                ))}
              </GlassCard>
            </section>
          )}

          {awareness.length > 0 && (
            <section className="space-y-3" aria-label="Осознание">
              <SectionTitle title="Осознание" />
              {awareness.map((practice) => (
                <ProgramLink key={practice.id} href={`${routes.practice}/${practice.id}`} className="block">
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
                </ProgramLink>
              ))}
            </section>
          )}

          {actionError && (
            <TextGlow kind="text">
              <p role="alert" className="type-caption text-destructive">
                {typograph(actionError)}
              </p>
            </TextGlow>
          )}

          {welcomeOpen && program.welcomeVideo && (
            <WelcomeVideo video={program.welcomeVideo} replay={program.welcomeReplay} onSave={markWelcomeVideoSeen}
              onStarted={() => setWelcomeStatus("playing")} onClose={() => setWelcomeStatus("closed")} />
          )}
        </>
      )}

      {!leaving && companionScreen && !(welcomeOpen && program?.welcomeVideo) && (
        <CompanionScreen
          key={JSON.stringify(companionScreen)}
          screen={companionScreen}
          onNext={() => void markCompanionSeen()}
        />
      )}
      </ProgramNavigation.Provider>
    );

  return (
    <ScreenLayout
      variant="page"
      localBackground
      background="04_earth_01_program"
      imageSrc={program?.backgrounds.main}
      title={program && hour !== null ? greeting(program.person.name, hour) : "Программа"}
      subtitle={
        program && element ? [
          <span key="type" className="inline-flex flex-wrap items-center gap-2">
            {program.person.typeName && <span>Тип «{program.person.typeName}»</span>}
            {program.person.typeName && <span aria-hidden>·</span>}
            <span>стихия</span>
          </span>,
          <span key="date">{longDate(program.today)}</span>,
        ] : undefined
      }
      subtitleBadge={program && element ? <ElementBadge element={element} /> : undefined}
      afterHaze={content}
    />
  );
}
