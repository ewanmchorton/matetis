import type { ReactNode } from "react";

const glow =
  "radial-gradient(farthest-side, rgb(250 247 242 / 0.6) 40%, rgb(250 247 242 / 0.30) 87%, transparent)";
const textShadow = "0 0 4px rgb(250 247 242 / 0.95), 0 0 8px rgb(250 247 242 / 0.85)";

/** Мягкая дымка под открытым текстом на картинке. */
export function TextGlow({ children, kind }: { children: ReactNode; kind: "title" | "text" }) {
  const title = kind === "title";

  return (
    <div className="relative isolate w-fit max-w-full" style={{ textShadow }}>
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
