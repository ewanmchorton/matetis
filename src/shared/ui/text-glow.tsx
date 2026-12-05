import type { ReactNode } from "react";

const glow =
  "radial-gradient(farthest-side, rgb(250 247 242 / 0.6) 35%, rgb(250 247 242 / 0.25) 70%, transparent)";

/** Мягкая дымка под открытым текстом на картинке. */
export function TextGlow({ children, kind }: { children: ReactNode; kind: "title" | "text" }) {
  const title = kind === "title";

  return (
    <div className="relative isolate w-fit max-w-full">
      <span
        aria-hidden
        className={
          title
            ? "pointer-events-none absolute -inset-x-2.5 -inset-y-[7px] -z-10"
            : "pointer-events-none absolute inset-y-0 -inset-x-[7px] -z-10"
        }
        style={{ background: glow }}
      />
      {children}
    </div>
  );
}
