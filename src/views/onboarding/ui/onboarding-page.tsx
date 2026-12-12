"use client";

import { TextGlow } from "@/shared/ui/text-glow";
import { designImageSrc } from "@/shared/config/screen-backgrounds";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import { Share, SquarePlus } from "lucide-react";

import { ElementBadge, getElements } from "@/entities/element";
import { progressActions } from "@/entities/progress";
import {
  detectDevice,
  IPhoneShareInstruction,
  InstallSheet,
  markShown,
  openedFromHomeScreen,
  installHandoff,
  readReminderState,
  saveReminderState,
  useInstallPrompt,
} from "@/features/install-app";
import { APP_NAME } from "@/shared/config/brand";
import { isStaticPrototype } from "@/shared/config/env";
import { routes } from "@/shared/config/routes";
import { cn } from "@/shared/lib/utils";
import { typograph } from "@/shared/lib/typograph";
import { Button, buttonVariants } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { backgroundSrc, ScreenLayout, type ScreenBackground } from "@/widgets/screen-layout";

/** Значок, вырезанный из макета в design/screens, а не нарисованный заново. */
const mockIcon = (name: string) => designImageSrc(`/onboarding/${name}.png`);

type Slide = {
  /** page – заголовок сверху, картинка видна целиком под карточками (как в макете 02_3). */
  variant?: "hero" | "page";
  background: ScreenBackground;
  /** Текст узкой колонкой по центру, вписан в картинку. */
  centered?: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  body?: ReactNode;
  /** Светлое пятно под текстом: картинка за ним пёстрая (шары стихий). */
  /** Полоски после текста: вне пятна, у них своя подложка. */
  after?: ReactNode;
};

function ElementsList() {
  return (
    // Тонкие полоски: показать все пять стихий и не закрыть шары на картинке.
    <ul className="space-y-1">
      {getElements().map((element) => (
        <li
          key={element.id}
          className="flex h-8 items-center justify-between rounded-xl border border-white/60 bg-background/68 px-3 backdrop-blur-[6px]"
        >
          <ElementBadge element={element} />
          <span className="type-caption text-muted-foreground">{element.season}</span>
        </li>
      ))}
    </ul>
  );
}

// Размер кружка – как на макете: у «Вместе» он меньше, чем у программы.
const togetherParts = [
  { image: mockIcon("together-friends"), imageSize: "size-10", title: "Друзья", text: "Добавляйте людей, которые тоже проходят программу." },
  { image: mockIcon("together-practice"), imageSize: "size-10", title: "Совместная практика", text: "Одна практика на двоих. Каждый проходит её в своё время." },
  { image: mockIcon("together-support"), imageSize: "size-10", title: "Поддержка", text: "В ленте видны важные шаги друзей: их можно поддержать." },
];

const programParts = [
  { image: mockIcon("program-practice"), imageSize: "size-[45px]", title: "Практика на сегодня", text: "Набор коротких практик и медитаций на каждый день." },
  {
    image: mockIcon("program-rituals"),
    imageSize: "size-[45px]",
    title: "Ритуалы недели",
    text: "Зарядка, медитации, которые можно выполнять в удобное время среди недели.",
  },
  { image: mockIcon("program-library"), imageSize: "size-[45px]", title: "Библиотека", text: "Видео, книги и фильмы в библиотеке." },
];

function IconCard({
  icon: Icon,
  image,
  imageSize = "size-11",
  title,
  text,
  compact = false,
}: {
  icon?: ComponentType<{ className?: string }>;
  /** Кружок со значком, вырезанный из макета. */
  image?: string;
  imageSize?: string;
  title?: string;
  text: ReactNode;
  /** Плотнее: внизу картинки должно остаться место для графики. */
  compact?: boolean;
}) {
  return (
    <GlassCard className={cn("flex", compact ? "gap-3 p-4" : "gap-4")}>
      {image ? (
        <img src={image} alt="" className={cn("shrink-0", imageSize)} />
      ) : (
        <span
          className={cn(
            "grid shrink-0 place-items-center rounded-full bg-primary/8 text-primary",
            compact ? "size-10" : "size-12",
          )}
        >
          {Icon && <Icon className="size-6" />}
        </span>
      )}
      <div className="space-y-1">
        {title && <p className="type-block">{title}</p>}
        <p className="type-secondary text-muted-foreground">{typeof text === "string" ? typograph(text) : text}</p>
      </div>
    </GlassCard>
  );
}

const slides: Slide[] = [
  {
    background: "02_0_intro_underlay",
    centered: true,
    title: "Дорогой Матэтис",
    body: (
      <div className="type-secondary space-y-3 text-foreground">
        <TextGlow kind="text">
          <p>
            {typograph(
              "Только это слово может наиболее чётко описать весь смысл не просто ученика или последователя. Оно несёт смысл мыслителя, постигающего идеал точного знания.",
            )}
          </p>
        </TextGlow>
        <TextGlow kind="text">
          <p>
            {typograph(
              "Матэтис – тот, кто обладает таким способом мышления, который может делить всё сложное на простые элементы, классифицировать их, выстраивая в чёткую схему, а затем синтезировать.",
            )}
          </p>
        </TextGlow>
      </div>
    ),
  },
  {
    background: "02_1_onboard",
    title: `Ваш путь развития в ${APP_NAME}`,
    subtitle: "Короткий тест определит ваш психотип и поможет составить программу развития.",
  },
  {
    background: "02_2_onboard",
    title: "5 стихий – 5 сезонов",
    subtitle: "Стихии сменяются вместе со временем года, а с ними обновляется и ваша программа.",
    after: <ElementsList />,
  },
  {
    variant: "page",
    background: "02_3_onboard",
    title: "Как устроена программа",
    body: (
      <div className="space-y-2">
        {programParts.map((part) => (
          <IconCard key={part.title} compact {...part} />
        ))}
      </div>
    ),
  },
  {
    variant: "page",
    background: "02_4_together",
    title: "Путь можно пройти вместе",
    body: (
      <div className="space-y-2">
        {togetherParts.map((part) => (
          <IconCard key={part.title} compact {...part} />
        ))}
      </div>
    ),
  },
];

const installCards = {
  iphone: {
    icon: Share,
    title: "iPhone",
    text: <>
      <IPhoneShareInstruction />
      {typograph(", затем «На экран „Домой“» и «Добавить».")}
    </>,
  },
  android: {
    icon: SquarePlus,
    title: "Android",
    text: "Меню браузера → «Установить приложение» или «Добавить на главный экран».",
  },

};

function InstallScreen() {
  const router = useRouter();
  const install = useInstallPrompt();
  const openedForInstall = new URLSearchParams(location.search).get("help") === "install";
  const [help, setHelp] = useState(openedForInstall);
  const previewInApp = process.env.NODE_ENV === "development" &&
    new URLSearchParams(location.search).get("preview") === "in-app";
  const device = detectDevice(navigator.userAgent, navigator.maxTouchPoints);

  // Экран установки считается показом напоминания: следующее – не раньше чем через 3 дня.
  useEffect(() => {
    if (!previewInApp) saveReminderState(markShown("onboarding", readReminderState(), Date.now()));
  }, [previewInApp]);
  const handoff = device === "inApp" || device === "iphone" ? installHandoff() : null;
  const iphone = device === "iphone" || handoff?.browser === "Safari";
  const iphoneSteps = [
    {
      icon: Share,
      text: <>
        {typograph("Откройте страницу в Safari.")}{" "}
        <IPhoneShareInstruction />
      </>,
    },
    {
      icon: SquarePlus,
      text: "Пролистайте вниз и выберите «Добавить на экран „Домой“».",
    },
  ];
  let cards;
  if (handoff?.browser === "Chrome") {
    cards = [
      { icon: SquarePlus, text: "Откройте страницу в Chrome. В меню выберите «Установить приложение» или «Добавить на главный экран»." },
    ];
  } else if (device === "android") {
    cards = [installCards.android];
  } else {
    cards = device === "other" ? [installCards.iphone, installCards.android] : iphoneSteps;
  }

  async function onInstall() {
    if (!(await install.prompt())) setHelp(true);
  }

  const mainAction =
    handoff?.href && !(iphone && openedForInstall) ? (
      <a href={handoff.href} onClick={iphone ? () => setHelp(true) : undefined} className={buttonVariants({ size: "cta" })}>
        {iphone ? "Установить приложение" : "Открыть в Chrome"}
      </a>
    ) : (
      !install.installed && (
        <Button size="cta" onClick={() => iphone ? setHelp(true) : void onInstall()}>
          Установить приложение
        </Button>
      )
    );

  return (
    <ScreenLayout
      variant="hero"
      background="02_5_onboard"
      compact
      narrow
      title="Установите приложение"
      subtitle={
        install.installed
          ? `Готово! Откройте ${APP_NAME} с иконки и войдите.`
          : (
              <>
                Сайт откроется как приложение.
                <br />
                {typograph("Тест удобно пройти уже с иконки.")}
              </>
            )
      }
      actions={
        <div className="flex w-full flex-col gap-2">
          {mainAction}
          <Button variant="ghost" size="cta" className="text-muted-foreground" onClick={() => continueToTest(router)}>
            {device === "inApp" ? "Продолжить здесь" : "Продолжить в браузере"}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {cards.map((card, index) => (
          <IconCard key={index} compact {...card} />
        ))}
        <InstallSheet device={iphone ? "iphone" : device} open={help} onOpenChange={setHelp} />
      </div>
    </ScreenLayout>
  );
}

/**
 * Листание касанием, как в сторис: правая половина экрана – вперёд, левая – назад.
 * Свайп влево и вправо тоже листает. Кнопки и ссылки работают как обычно.
 */
function TapNavigation({ onNext, onBack, children }: { onNext?: () => void; onBack?: () => void; children: ReactNode }) {
  // Где начался свайп. В ref, а не в состоянии: касание не должно перерисовывать экран.
  const touchX = useRef<number | null>(null);

  function onClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    // Нажатия в подсказке поверх экрана (она в портале) и по кнопкам не листают.
    if (!event.currentTarget.contains(target) || target.closest("a, button, input")) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (event.clientX - left > width / 2) onNext?.();
    else onBack?.();
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    if (touchX.current === null) return;
    const dx = event.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 50) return;
    if (dx < 0) onNext?.();
    else onBack?.();
  }

  return (
    <div
      // Safari на iPhone подсвечивает нажатый блок серым – здесь блок на весь экран, подсветка не нужна.
      className="flex flex-1 flex-col [-webkit-tap-highlight-color:transparent]"
      onClick={onClick}
      onTouchStart={(event) => {
        touchX.current = event.touches[0].clientX;
      }}
      onTouchEnd={onTouchEnd}
    >
      {children}
    </div>
  );
}

/**
 * Онбординг: показывается один раз, сразу после регистрации.
 * Последний экран – установка на «Домой», без точек шагов.
 * После входа (в том числе в установленном приложении) человек попадает в тест или программу, а не сюда.
 * На сайте-прототипе каждый проход заканчивается вопросами теста, даже если его уже проходили в этом браузере.
 */

/** После онбординга – тест. На сайте-прототипе прошлый результат в браузере проход не сокращает. */
function continueToTest(router: { push: (href: string) => void }) {
  if (isStaticPrototype) progressActions.forgetTest();
  router.push(routes.typeTest);
}

function subscribeStep(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("matetis-install-step", update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("matetis-install-step", update);
  };
}

function setInstallStep(open: boolean) {
  const url = new URL(window.location.href);
  if (open) url.searchParams.set("step", "install");
  else url.searchParams.delete("step");
  window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event("matetis-install-step"));
}

export function OnboardingPage() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const installStep = useSyncExternalStore(subscribeStep, () => new URLSearchParams(location.search).get("step") === "install", () => false);

  // Картинки следующих экранов грузим заранее, пока человек читает первый.
  useEffect(() => {
    for (const background of [...slides.map((slide) => slide.background), "02_5_onboard" as const]) {
      new Image().src = backgroundSrc(background);
    }
  }, []);

  // Из установленного приложения шаг установки не нужен.
  function finish() {
    if (openedFromHomeScreen()) continueToTest(router);
    else setInstallStep(true);
  }

  if (installStep) {
    return (
      <TapNavigation onBack={() => setInstallStep(false)}>
        <div className="[--hero-min-title-top:var(--header-height)]"><InstallScreen /></div>
      </TapNavigation>
    );
  }

  const slide = slides[index];
  const isLast = index === slides.length - 1;
  const next = () => (isLast ? finish() : setIndex(index + 1));

  return (
    <TapNavigation onNext={next} onBack={index > 0 ? () => setIndex(index - 1) : undefined}>
      <ScreenLayout
        key={index}
        variant={slide.variant ?? "hero"}
        background={slide.background}
        centered={slide.centered}
        afterHaze={slide.after}
        // Кроме первого экрана: там текст и так узкой колонкой во вратах.
        narrow={!slide.centered}
        headerAction={
          <TextGlow kind="text">
            <button type="button" onClick={finish} className="type-secondary -mr-2 min-h-11 px-2 text-muted-foreground">
              Пропустить
            </button>
          </TextGlow>
        }
        title={slide.title}
        subtitle={slide.subtitle}
        // Последняя точка – экран установки: на нём самом точек нет.
        steps={{ count: slides.length + 1, current: index }}
        actions={
          <Button size="cta" onClick={next}>
            Дальше
          </Button>
        }
      >
        {slide.body}
      </ScreenLayout>
    </TapNavigation>
  );
}
