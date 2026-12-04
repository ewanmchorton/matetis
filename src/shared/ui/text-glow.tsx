import type { ReactNode } from "react";

const titleGlow =
  "radial-gradient(farthest-side, rgb(250 247 242 / 0.6) 35%, rgb(250 247 242 / 0.25) 70%, transparent)";

const captionGlow =
  "linear-gradient(to right, transparent, rgb(250 247 242 / 0.22) 1px, rgb(250 247 242 / 0.6) 4px, rgb(250 247 242 / 0.6) calc(100% - 9px), rgb(250 247 242 / 0.45) calc(100% - 6px), rgb(250 247 242 / 0.13) calc(100% - 3px), transparent)";

/** Дымка под открытым текстом на картинке. Маска смягчает только вертикальные края подписи. */
export function TextGlow({ children, kind }: { children: ReactNode; kind: "title" | "text" }) {
  const title = kind === "title";

  return (
    <div className="relative isolate w-fit max-w-full">
      <span
        aria-hidden
        className={
          title
            ? "pointer-events-none absolute -inset-x-2.5 -inset-y-[7px] -z-10"
            : "pointer-events-none absolute inset-y-[-3px] -right-[9px] left-0 -z-10"
        }
        style={{
          background: title ? titleGlow : captionGlow,
          maskImage: title
            ? undefined
            : "linear-gradient(to bottom, transparent, black 7px, black calc(100% - 7px), transparent)",
        }}
      />
      {children}
    </div>
  );
}
