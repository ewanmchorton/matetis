"use client";

import { useLayoutEffect } from "react";

/** Видимая область нужна фону и закреплённым элементам, в том числе кнопкам в портале. */
export function VisibleViewport() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const style = document.documentElement.style;
    let frame = 0;
    let lastHeight = "";
    let lastTop = "";

    const measure = () => {
      frame = 0;
      const actualSize = Math.abs(viewport.scale - 1) < 0.01 && viewport.height > 0;
      const height = actualSize ? `${viewport.height}px` : "";
      const top = actualSize ? `${Math.max(0, viewport.offsetTop)}px` : "";
      if (height !== lastHeight) {
        style.setProperty("--app-viewport-height", height);
        lastHeight = height;
      }
      if (top !== lastTop) {
        style.setProperty("--app-viewport-top", top);
        lastTop = top;
      }
    };

    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    measure();
    viewport.addEventListener("resize", schedule);
    viewport.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("orientationchange", schedule);
    window.addEventListener("pageshow", schedule);

    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", schedule);
      viewport.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("orientationchange", schedule);
      window.removeEventListener("pageshow", schedule);
      style.removeProperty("--app-viewport-height");
      style.removeProperty("--app-viewport-top");
    };
  }, []);

  return null;
}
