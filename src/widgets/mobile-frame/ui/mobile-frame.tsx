import type { ReactNode } from "react";

import { isServerBuild, isStaticPrototype } from "@/shared/config/env";
import { PrototypeScreensNav } from "@/widgets/prototype-screens-nav";

import { AppPresence } from "./app-presence";
import { VisibleViewport } from "./visible-viewport";

/** Мобильная рамка: на широком экране показываем «телефон» шириной 390 px по центру. */
export function MobileFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-background shadow-xl shadow-black/5 min-[441px]:border-x">
      <VisibleViewport />
      {/* Кнопка «Экраны» – только на время разработки. Висит поверх экрана и не сдвигает его. */}
      {!isServerBuild && (
        <div className="pointer-events-none fixed top-[calc(var(--safe-top)+2px)] left-1/2 z-50 flex w-full max-w-[440px] -translate-x-1/2 justify-end px-1">
          <PrototypeScreensNav />
        </div>
      )}
      {!isStaticPrototype && <AppPresence />}
      {children}
    </div>
  );
}
