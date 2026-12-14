"use client";

import { Suspense, createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { appPath } from "@/shared/config/app-path";
import { openedFromHomeScreen } from "@/features/install-app/model/install-prompt";
import { useIsClient } from "@/shared/lib/use-is-client";
import styles from "./launch-splash.module.css";

// Сбрасывается при новом открытии документа, сохраняется при переходах по вкладкам.
let shownInThisDocument = false;

const Ready = createContext<(() => void) | null>(null);
const version = process.env.NEXT_PUBLIC_LAUNCH_SPIRIT_VERSION;
const character = appPath("/character/launch-spirit-v1.webp") + (version ? `?v=${version}` : "");

// Исполняется при разборе HTML. Время первого кадра сохраняется на элементе,
// чтобы после запуска React не начинать те же полторы секунды заново.
const earlyWave = `(() => {
  if (!matchMedia("(display-mode: standalone)").matches && !navigator.standalone) return;
  const spirit = document.currentScript.previousElementSibling;
  const image = new Image();
  image.src = spirit.dataset.src;
  image.decode().then(() => {
    if (!spirit.isConnected || spirit.dataset.started) return;
    const frame = spirit.parentElement;
    if (!frame.clientWidth || !spirit.offsetWidth) return;
    spirit.style.left = frame.clientWidth / 2 + "px";
    spirit.style.top = frame.clientHeight / 2 + "px";
    spirit.style.width = spirit.offsetWidth + "px";
    spirit.dataset.started = String(performance.now());
    spirit.dataset.playing = "true";
  }).catch(() => {});
})();`;

/** Signals that the destination has committed. Only the initial view waits for its background. */
export function LaunchReady({ background }: { background?: string }) {
  const ready = useContext(Ready);
  useEffect(() => {
    if (!ready) return;
    if (!background) { ready(); return; }
    let active = true;
    const image = new Image();
    image.src = background;
    const finish = () => { if (active) ready(); };
    // A stalled decorative image should not keep an otherwise usable screen covered.
    const timeout = window.setTimeout(finish, 3000);
    image.decode().then(finish, finish);
    return () => { active = false; clearTimeout(timeout); };
  }, [ready, background]);
  return null;
}

export function LaunchSplash({ children }: { children: ReactNode }) {
  const [alreadyShown] = useState(() => shownInThisDocument);
  const isClient = useIsClient();
  const eligible = isClient && !alreadyShown && openedFromHomeScreen();
  const [waveDone, setWaveDone] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const spiritRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const ready = useCallback(() => setScreenReady(true), []);
  const visible = eligible && !(waveDone && screenReady);

  useEffect(() => {
    if (!eligible) return;
    shownInThisDocument = true;
    if (spiritRef.current?.dataset.started) {
      setPlaying(true);
      return;
    }
    const image = new Image();
    image.src = character;
    let active = true;
    // Skip the effect if the image cannot be loaded.
    const deadline = setTimeout(() => { active = false; setWaveDone(true); }, 4000);
    image.decode().then(() => {
      if (!active) return;
      clearTimeout(deadline);
      const spirit = spiritRef.current;
      const frame = spirit?.parentElement;
      if (!spirit || !frame) return;
      // Центр фиксируется до первого видимого кадра, даже если iOS затем изменит высоту окна.
      if (!spirit.dataset.started) {
        spirit.style.left = `${frame.clientWidth / 2}px`;
        spirit.style.top = `${frame.clientHeight / 2}px`;
        spirit.style.width = `${spirit.offsetWidth}px`;
        spirit.dataset.started = String(performance.now());
      }
      setPlaying(true);
    }, () => { if (active) setWaveDone(true); });
    return () => { active = false; clearTimeout(deadline); };
  }, [eligible]);

  useEffect(() => {
    if (!playing) return;
    const started = Number(spiritRef.current?.dataset.started ?? performance.now());
    const timer = setTimeout(() => setWaveDone(true), Math.max(0, started + 1500 - performance.now()));
    return () => clearTimeout(timer);
  }, [playing]);

  useEffect(() => {
    const spirit = spiritRef.current;
    if (!playing || !visible || !spirit || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let previous: number | undefined;
    let elapsed = 0;
    let frame = 0;
    function float(now: number) {
      // После пропущенного кадра продолжаем с прежней позиции.
      elapsed += previous === undefined ? 0 : Math.min(now - previous, 32);
      previous = now;
      const y = 2 * (Math.cos(elapsed * Math.PI / 1600) - 1);
      spirit?.style.setProperty("--float-y", `${y}px`);
      frame = requestAnimationFrame(float);
    }
    frame = requestAnimationFrame(float);
    return () => cancelAnimationFrame(frame);
  }, [playing, visible]);

  return <Ready.Provider value={visible ? ready : null}>
    {(!isClient || visible) && <div role="status" aria-label="Загружается приложение" className={styles.splash} data-before-hydration={!isClient}>
      <div suppressHydrationWarning data-src={character} ref={spiritRef} className={styles.spirit} data-playing={playing} style={{ "--character": `url("${character}")` } as CSSProperties}>
        <div className={styles.mask} />
      </div>
      <script dangerouslySetInnerHTML={{ __html: earlyWave }} />
    </div>}
    {/* При запуске можно сразу отдать заставку. На повторных переходах
        сохраняем текущий экран до готовности следующего без второго фона. */}
    <div className="contents" inert={visible}>
      {alreadyShown ? children : <Suspense fallback={null}>{children}</Suspense>}
    </div>
  </Ready.Provider>;
}
