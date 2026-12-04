"use client";

import { type CSSProperties, type ReactNode } from "react";
import { createPortal, preload } from "react-dom";

import { typograph } from "@/shared/lib/typograph";
import { useIsClient } from "@/shared/lib/use-is-client";
import { cn } from "@/shared/lib/utils";
import { AppLogo } from "./app-logo";
import { StepDots } from "@/shared/ui/step-dots";

/**
 * Фоны из design/backgrounds, уменьшенные до 780 px в ширину (2× от 390). Лежат в public/backgrounds.
 * 04_earth_* – фоны экранов программы для стихии Земля; у других стихий будут свои.
 */
export type ScreenBackground =
  | "01_reg"
  | "02_0_intro_underlay"
  | "02_1_onboard"
  | "02_2_onboard"
  | "02_3_onboard"
  | "02_4_together"
  | "02_5_onboard"
  | "03_1_test"
  | "03_name"
  | "03_birth"
  | "03_result"
  | "04_earth_01_program"
  | "04_earth_02_navigator"
  | "04_earth_03_lizard"
  | "04_earth_04_practice"
  | "04_expired"
  | "07_transition_curtains"
  | "07_transition_steps"
  | "07_transition_path"
  | "07_new_period"
  | "08_together"
  | "09_profile"
  | "09_friend"
  | "11_library"
  | "11_water"
  | "11_books";

/**
 * Для экранов с картинкой: на какой высоте картинки (в ширинах экрана) должен оказаться
 * верх заголовка. Выше этой точки – пейзаж, ниже – светлая часть, на которой лежит текст.
 */
const heroTextLine: Partial<Record<ScreenBackground, number>> = {
  "01_reg": 1.15,
  "02_1_onboard": 1.5,
};

/**
 * Экраны fullImage: на какой высоте картинки (в ширинах экрана) начинается текст – строка «Шаг N из M».
 * Выше – арка, ниже текста картинка продолжается до кнопок.
 */
const fullImageTextTop: Partial<Record<ScreenBackground, number>> = {
  "03_name": 0.92,
  "03_birth": 0.79,
  // Экраны спутника: сразу под логотипом – спутник, текст под ним.
  "07_transition_curtains": 0,
  "07_transition_steps": 0,
  "07_transition_path": 0,
  "07_new_period": 0,
};

/**
 * Картинки, у которых главное – вверху (онбординг 02_1, 02_2): на коротком телефоне
 * верх не уходит за край экрана, картинка прижимается к верху, а текст ложится на светлый низ.
 */
const keepImageTop: ScreenBackground[] = ["02_1_onboard", "02_2_onboard"];

/**
 * Экраны page: картинка прижата к верху. Здесь – насколько её поднять, если она выше экрана
 * (0 % – верх, 100 % – низ). 02_3: шар у воды должен оказаться между карточками и кнопкой.
 */
const pageImageY: Partial<Record<ScreenBackground, string>> = {
  "02_3_onboard": "60%",
  // Лента ниже середины: между карточками и кнопкой, арки остаются у заголовка.
  "02_4_together": "72%",
};

/**
 * Для экранов-вкладок: на сколько поднять картинку (в ширинах экрана), чтобы важная деталь
 * не уходила под кнопку и панель браузера. Низ картинки растворяется в Ivory.
 * 03_result: шар должен быть виден целиком над кнопкой «Перейти к программе».
 */
const pageImageLift: Partial<Record<ScreenBackground, number>> = {
  "03_result": 0.2,
};

/** Высота фоновых картинок в ширинах экрана: 1690 / 780. */
const BACKGROUND_RATIO = 1690 / 780;

type ScreenLayoutProps = {
  /**
   * hero – картинка сверху, текст и кнопка прижаты к низу экрана (вход, онбординг).
   * page – заголовок сразу под логотипом, длинная прокрутка (вкладки приложения, шаги теста).
   */
  variant: "hero" | "page";
  background?: ScreenBackground;
  /** Своя картинка вместо файла фона. Как картинка ляжет, по-прежнему берётся из background. */
  imageSrc?: string | null;
  /**
   * Общая плавная светлая область под логотипом, строкой над заголовком, заголовком и подзаголовком
   * (page): светлее всего у левого края, уходит вправо и вниз. Заменяет пятно под заголовком.
   */
  titleGlow?: boolean;
  /**
   * Текст по центру, содержимое под заголовком – узкой колонкой (hero): вписано в просвет картинки,
   * например во врата на первом экране онбординга.
   */
  centered?: boolean;
  /** Шире поля по бокам: по краям картинки графика (листья), на ней текст плохо читается. */
  narrow?: boolean;
  /**
   * Картинка на весь экран (hero), как в макетах шагов «Имя» и «Дата рождения»: текст – в светлой середине
   * картинки, кнопки – внизу поверх неё. Без fullImage картинка только над текстом.
   */
  fullImage?: boolean;
  /** Плотнее: подзаголовок 15 px и меньше промежутки. Для экранов с длинной формой. */
  compact?: boolean;
  /** Правая часть строки с логотипом: например, «Пропустить». */
  headerAction?: ReactNode;
  /**
   * Текст лежит прямо на картинке, без карточек (page): под заголовком и содержимым
   * светлая дымка, картинка за текстом приглушается.
   */
  haze?: boolean;
  /**
   * Мягкое светлое пятно под заголовком и подзаголовком, когда картинка за текстом пёстрая.
   * Только градиент: без размытия и масок, которые в Safari рисуются с резкими краями.
   */
  textGlow?: boolean;
  /** Блок после содержимого, уже без дымки: например, карточка, у которой своя подложка. */
  afterHaze?: ReactNode;
  /** Над заголовком: например, «Шаг 2 из 4» с полосой прогресса. */
  beforeTitle?: ReactNode;
  title: ReactNode;
  /** Читалка: страница книги на весь экран, название только для программ чтения с экрана. */
  hideHeading?: boolean;
  subtitle?: ReactNode;
  children?: ReactNode;
  /** Кнопки внизу экрана. В page – после содержимого, прижаты к низу экрана. */
  actions?: ReactNode;
  /**
   * Экран открыт внутри вкладок. Кнопки прижаты к низу видимой области,
   * сразу над нижним меню, а не плавают посреди картинки.
   */
  clearNav?: boolean;
  /** Кнопки закреплены у нижнего края на экране без вкладок. */
  pinActions?: boolean;
  /** Индикатор шагов над кнопками. */
  steps?: { count: number; current: number };
};

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const screenWidth = "min(100vw, 440px)";
const ivory = (alpha: number) => `rgb(250 247 242 / ${alpha})`;

/** Кнопки у нижнего края телефона, сразу над вкладками. Вне карточки экрана, чтобы картинка их не сдвигала. */
function PinnedActions({ children, aboveNav }: { children: ReactNode; aboveNav: boolean }) {
  if (!useIsClient()) return null;
  return createPortal(
    <div
      className="fixed inset-x-0 z-30 mx-auto flex w-full max-w-[440px] gap-3 px-(--screen-gutter)"
      style={{
        bottom: aboveNav
          ? "calc(max(var(--nav-bottom), var(--safe-bottom) - 12px) + var(--nav-height) + 12px)"
          : "calc(var(--safe-bottom) + var(--action-bottom))",
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

/**
 * Плавный переход из сплошного Ivory (как полоса под часами) в картинку за height пикселей.
 * Прозрачность убывает по плавной кривой, поэтому границы перехода не видно.
 */
function topFade(height: number, from = 1) {
  const stops = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map((t) => {
    const alpha = from * (1 - t) * (1 - t) * (1 + 2 * t); // плавное затухание без излома
    return `${ivory(Number(alpha.toFixed(3)))} ${Math.round(t * height)}px`;
  });
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}
/** Адрес фоновой картинки: для CSS и для предзагрузки следующих экранов. */
export const backgroundSrc = (background: ScreenBackground) => `${basePath}/backgrounds/${background}.webp`;
function withBase(src: string) {
  if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) return src;
  if (basePath && src.startsWith(basePath)) return src;
  return `${basePath}${src}`;
}
function pageBackgroundStyle(background: ScreenBackground, layer: string) {
  const lift = pageImageLift[background];
  if (lift) {
    const liftLength = `calc(${screenWidth} * ${lift})`;
    return {
      backgroundSize: "100% 100%, 100% 100%, 100% auto",
      backgroundPosition: `0 0, 0 0, center calc(-1 * ${liftLength})`,
      backgroundImage: [
        topFade(110),
        // Картинка поднята – её низ растворяется в Ivory до того, как она закончится.
        `linear-gradient(to bottom, ${ivory(0)} calc(100% - ${liftLength} - 120px), ${ivory(1)} calc(100% - ${liftLength}))`,
        layer,
      ].join(", "),
    };
  }
  return {
    backgroundPosition: pageImageY[background] && `center, center, center ${pageImageY[background]}`,
    backgroundImage: [
      // Мягкий переход из полосы под часами (Ivory) в картинку.
      topFade(110),
      // Низ уходит в сплошной Ivory: обрыва картинки над панелью браузера не видно.
      `linear-gradient(to bottom, ${ivory(0)} 85%, ${ivory(1)} 100%)`,
      layer,
    ].join(", "),
  };
}

/**
 * Общий каркас экрана. Положение логотипа, заголовка, индикатора шагов и кнопок
 * задаётся только здесь – цифры в docs/design-guide.md, раздел «Расположение».
 */
export function ScreenLayout({
  variant,
  background,
  imageSrc,
  titleGlow = false,
  compact = false,
  centered = false,
  narrow = false,
  fullImage = false,
  headerAction,
  haze = false,
  textGlow = false,
  afterHaze,
  beforeTitle,
  title,
  hideHeading = false,
  subtitle,
  children,
  actions,
  steps,
  clearNav = false,
  pinActions = false,
}: ScreenLayoutProps) {
  const header = (
    <header className="relative z-20 px-(--screen-gutter) pt-[calc(var(--safe-top)+var(--header-top))]">
      <div className="flex h-(--header-height) items-center justify-between gap-4">
        <AppLogo />
        {headerAction}
      </div>
    </header>
  );

  const pinned = clearNav || pinActions;
  const textLine = background ? (heroTextLine[background] ?? 0.9) : 0.9;
  const imageHref = background ? (imageSrc ? withBase(imageSrc) : backgroundSrc(background)) : null;
  // Фон задан в стилях, и без подсказки браузер начинает качать его последним – после кода страницы.
  if (imageHref) preload(imageHref, { as: "image", fetchPriority: "high" });
  const layer = imageHref ? `url(${imageHref})` : "";
  // Сколько картинки остаётся ниже верха заголовка.
  const belowTitle = `calc(${screenWidth} * ${BACKGROUND_RATIO - textLine})`;

  return (
    <div
      className={cn(
        "relative isolate flex min-h-dvh flex-1 flex-col overflow-clip",
        clearNav && "pb-[calc(max(var(--nav-bottom),var(--safe-bottom)-12px)+var(--nav-height)+12px+48px)]",
      )}
    >
      {background && variant === "page" && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-y-0 left-1/2 -z-10 w-full max-w-[440px] -translate-x-1/2 bg-background bg-cover bg-top"
          style={pageBackgroundStyle(background, layer)}
        />
      )}

      {background && variant === "page" && !titleGlow && (
        // Светлое пятно под заголовком экрана, как в макетах: заголовок читается, картинка вокруг – нет.
        <div
          aria-hidden
          className="pointer-events-none absolute top-[calc(var(--safe-top)+var(--header-top)+var(--header-height)+var(--page-title-gap)-30px)] left-0 -z-10 h-[100px] w-[260px] blur-xl"
          style={{
            background: `radial-gradient(ellipse 60% 50% at 38% 50%, ${ivory(0.92)} 0%, ${ivory(0.7)} 45%, ${ivory(0)} 100%)`,
          }}
        />
      )}

      {variant === "hero" && fullImage ? (
        <>
          {background && (
            <div
              aria-hidden
              className="pointer-events-none fixed inset-y-0 left-1/2 -z-10 w-full max-w-[440px] -translate-x-1/2 bg-background bg-cover bg-top"
              style={{ backgroundImage: [topFade(110), layer].join(", ") }}
            />
          )}
          {header}
          {/* Отступ до текста: верх текста ложится на ту же точку картинки, что в макете. */}
          <div
            aria-hidden
            style={{
              height: `max(24px, calc(${screenWidth} * ${(background && fullImageTextTop[background]) ?? 0.8} - var(--safe-top) - var(--header-top) - var(--header-height)))`,
            }}
          />
        </>
      ) : variant === "hero" ? (
        // Верхняя часть растягивается и опускает текст к низу экрана.
        // Картинка привязана к заголовку: над ним – пейзаж, под ним – светлая часть.
        <div className="relative flex flex-1 flex-col">
          {background && (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 -z-10 bg-background bg-bottom bg-no-repeat"
              style={{
                bottom: `calc(-1 * ${belowTitle})`,
                // keepImageTop: верх картинки не уходит за край экрана (max(0px, …)).
                // Второй переход – вместе с картинкой, остальные слои на весь блок.
                backgroundPosition: keepImageTop.includes(background)
                  ? "center, center max(0px, 100%), center, center max(0px, 100%)"
                  : undefined,
                // Если картинка ниже экрана, над ней остаётся Ivory: второй переход
                // привязан к верхнему краю картинки и прячет его.
                backgroundSize: `100% 100%, 100% calc(${screenWidth} * ${BACKGROUND_RATIO}), 100% 100%, 100% auto`,
                backgroundImage: [
                  topFade(110),
                  topFade(110),
                  `linear-gradient(to bottom, ${ivory(0)} calc(100% - ${belowTitle} - 60px), ${ivory(0.45)} calc(100% - ${belowTitle}), ${ivory(0.6)} 80%, ${ivory(1)} 100%)`,
                  layer,
                ].join(", "),
              }}
            />
          )}
          {header}
          <div
            aria-hidden
            className="min-h-[calc(var(--hero-min-title-top)-var(--header-top)-var(--header-height))] flex-1"
          />
        </div>
      ) : (
        header
      )}

      <main
        // narrow: свой отступ по бокам, на него же опирается дымка.
        style={narrow ? ({ "--screen-gutter": "var(--narrow-gutter)" } as CSSProperties) : undefined}
        className={cn(
          "flex flex-col px-(--screen-gutter)",
          // Отступ под нижним меню добавляет раскладка вкладок, здесь – только 24 px.
          pinActions
            ? "pb-[calc(var(--safe-bottom)+var(--action-bottom)+48px+24px)]"
            : variant === "hero" || actions
              ? "pb-[calc(var(--safe-bottom)+var(--action-bottom))]"
              : "pb-6",
          (variant === "page" || fullImage) && "flex-1",
        )}
      >
        <div className={cn("relative", centered && "text-center")}>
          {textGlow && (
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-(--screen-gutter) -top-6 -bottom-4 -z-10"
              style={{
                // Эллипс вписан в блок: к краям пятно растворяется полностью.
                background: `radial-gradient(ellipse 70% 50% at 45% 50%, ${ivory(0.6)} 45%, ${ivory(0)} 100%)`,
              }}
            />
          )}
          {haze && (
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-x-(--screen-gutter) -top-10 -bottom-6 -z-10 bg-background/60 backdrop-blur-[6px]"
              style={{
                // Края дымки растворяются: сверху за 40 px, снизу – в промежутке до следующего блока.
                maskImage: "linear-gradient(to bottom, transparent 0, black 40px, black calc(100% - 48px), transparent 100%)",
              }}
            />
          )}
          <div className="relative">
            {titleGlow && (
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-x-(--screen-gutter) -top-[140px] -bottom-12 -z-10"
                style={{
                  // Центр эллипса – посередине текста (область выше текста на 140 px, ниже на 48 px),
                  // высота – по тексту: чем больше строк, тем выше засветление. К краям – до нуля.
                  background: `radial-gradient(ellipse 110% 50% at 0% calc(50% + 46px), ${ivory(0.88)} 0%, ${ivory(0.8)} 55%, ${ivory(0.4)} 80%, ${ivory(0)} 100%)`,
                }}
              />
            )}
            {beforeTitle && (
              <div className={cn("mb-4", variant === "page" && "mt-(--page-title-gap)")}>{beforeTitle}</div>
            )}
            {hideHeading ? (
              <h1 className="sr-only">{typeof title === "string" ? typograph(title) : title}</h1>
            ) : (
              <div
                className={cn(
                  compact ? "space-y-1.5" : "space-y-2",
                  variant === "page" && !beforeTitle && "mt-(--page-title-gap)",
                )}
              >
                <h1 className="type-title text-foreground">{typeof title === "string" ? typograph(title) : title}</h1>
                {subtitle && (
                  <p className={cn(compact ? "type-secondary" : "type-body", "text-muted-foreground")}>
                    {typeof subtitle === "string" ? typograph(subtitle) : subtitle}
                  </p>
                )}
              </div>
            )}
          </div>

          {children && (
            <div
              className={cn(
                "flex flex-col",
                hideHeading ? "mt-2 gap-4" : compact ? "mt-4 gap-4" : "mt-6 gap-6",
                centered && "mx-auto w-full max-w-(--centered-text-width)",
              )}
            >
              {children}
            </div>
          )}
        </div>
        {afterHaze && <div className={cn("flex flex-col", compact ? "mt-4 gap-4" : "mt-6 gap-6")}>{afterHaze}</div>}

        {((actions && !pinned) || steps) && (
          <div className={cn("flex flex-col gap-6", compact ? "pt-4" : "pt-6", (variant === "page" || fullImage) && "mt-auto")}>
            {steps && <StepDots count={steps.count} current={steps.current} />}
            {actions && !pinned && <div className="flex gap-3">{actions}</div>}
          </div>
        )}
        {pinned && actions && <PinnedActions aboveNav={clearNav}>{actions}</PinnedActions>}
      </main>
    </div>
  );
}
