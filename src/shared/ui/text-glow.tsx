import type { ReactNode } from "react";

const lineGlow =
  "radial-gradient(farthest-side, rgb(250 247 242 / 0.6) 40%, rgb(250 247 242 / 0.30) 87%, transparent)";
const compactGlow =
  "radial-gradient(farthest-side, rgb(250 247 242 / 0.6) 35%, rgb(250 247 242 / 0.30) 70%, transparent)";
const textShadow = "0 0 4px rgb(250 247 242 / 0.95), 0 0 8px rgb(250 247 242 / 0.85)";

/** У каждой строки заголовка своя дымка от базовой линии до верха строчной буквы. */
export function TitleGlow({ children }: { children: ReactNode }) {
  return (
    <span
      className="-mx-[7px] box-decoration-clone px-[7px] [-webkit-box-decoration-break:clone]"
      style={{
        background: `${lineGlow} center calc(50% + (1cap - 1ex) / 2) / 100% calc(1ex - 1px) no-repeat`,
        textShadow: "0 0 2px rgb(250 247 242 / 0.95), 0 0 4px rgb(250 247 242 / 0.85)",
      }}
    >
      {children}
    </span>
  );
}

/** Мягкая дымка под открытым текстом на картинке. */
export function TextGlow({ children, kind }: { children: ReactNode; kind: "section" | "text" }) {
  return (
    <div className="relative isolate w-fit max-w-full" style={{ textShadow }}>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 -inset-x-[7px] -z-10"
        style={{ background: kind === "section" ? compactGlow : lineGlow }}
      />
      {children}
    </div>
  );
}
