"use client";

import { preload } from "react-dom";
import { createContext, useCallback, useContext, useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { appPath } from "@/shared/config/app-path";
import { openedFromHomeScreen } from "@/features/install-app/model/install-prompt";
import { useIsClient } from "@/shared/lib/use-is-client";
import styles from "./launch-splash.module.css";

// Сбрасывается при новом открытии документа, сохраняется при переходах по вкладкам.
let shownInThisDocument = false;

const Ready = createContext<(() => void) | null>(null);
const character = appPath("/character/launch-spirit-v1.webp");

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
  const [playing, setPlaying] = useState(false);
  const ready = useCallback(() => setScreenReady(true), []);
  const visible = eligible && !(waveDone && screenReady);
  if (visible) preload(character, { as: "image", fetchPriority: "high" });

  useEffect(() => {
    if (!eligible) return;
    shownInThisDocument = true;
    const image = new Image();
    image.src = character;
    let active = true;
    // Skip the effect if the image cannot be loaded.
    const deadline = setTimeout(() => { active = false; setWaveDone(true); }, 4000);
    image.decode().then(() => {
      if (!active) return;
      clearTimeout(deadline);
      setPlaying(true);
    }, () => { if (active) setWaveDone(true); });
    return () => { active = false; clearTimeout(deadline); };
  }, [eligible]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setWaveDone(true), 1500);
    return () => clearTimeout(timer);
  }, [playing]);

  return <Ready.Provider value={visible ? ready : null}>
    {(!isClient || visible) && <div role="status" aria-label="Загружается приложение" className={styles.splash} data-before-hydration={!isClient}>
      <div className={styles.spirit} data-playing={playing} style={{ "--character": `url("${character}")` } as CSSProperties}>
        <div className={styles.mask} />
      </div>
    </div>}
    <div className="contents" inert={visible}>{children}</div>
  </Ready.Provider>;
}
