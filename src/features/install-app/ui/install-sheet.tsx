"use client";

import type { ComponentType, ReactNode } from "react";
import { Ellipsis, Menu, Share, SquarePlus } from "lucide-react";

import { APP_NAME } from "@/shared/config/brand";
import { typograph } from "@/shared/lib/typograph";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/ui/sheet";

import { browserMenuHelp, installHandoff, type Device } from "../model/device";
import { useInstallPrompt } from "../model/install-prompt";

type StepIconProps = { className?: string; strokeWidth?: number; "aria-label"?: string };

/** Меню Safari в адресной строке: две длинные полоски и короткая снизу, с одного левого края. */
function SafariMenuIcon({ className }: StepIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h10.5" />
    </svg>
  );
}

/** Значок в тексте шага – заметным кружком, как кнопка внизу Safari. */
function InlineIcon({ icon: Icon, label }: { icon: ComponentType<StepIconProps>; label: string }) {
  return (
    <span className="mx-0.5 inline-grid size-7 place-items-center rounded-full bg-background align-middle text-foreground shadow-[0_1px_4px_rgb(41_44_40/0.12)]">
      <Icon className="size-4" strokeWidth={2.5} aria-label={label} />
    </span>
  );
}

export function IPhoneShareInstruction() {
  return (
    <>
      {typograph("Нажмите меню внизу в браузере")} <InlineIcon icon={SafariMenuIcon} label="Меню" />{" "}
      {typograph("и выберите «Поделиться»")} <InlineIcon icon={Share} label="Поделиться" />
    </>
  );
}

const installSteps = {
  iphone: [
    {
      icon: Share,
      text: <IPhoneShareInstruction />,
    },
    { icon: SquarePlus, text: "Пролистайте вниз и выберите «Добавить на экран „Домой“»" },
  ],
  inApp: [
    { icon: Ellipsis, text: "Нажмите меню ⋯ и выберите «Открыть в браузере»" },
    { icon: SquarePlus, text: "В браузере добавьте МАТЭТИС на экран «Домой»" },
  ],
  other: [
    { icon: Menu, text: "Откройте меню браузера" },
    { icon: SquarePlus, text: "Выберите «Установить приложение» или «Добавить на главный экран»" },
  ],
};

/** «⋯» в тексте шага – заметным кружком, как кнопка меню в Safari. */
function withMenuButton(text: string): ReactNode {
  const [before, after] = text.split("⋯");
  if (after === undefined) return text;
  return (
    <>
      {before}
      <span className="mx-0.5 inline-grid size-7 place-items-center rounded-full bg-background align-middle text-foreground shadow-[0_1px_4px_rgb(41_44_40/0.12)]">
        <Ellipsis className="size-5" strokeWidth={3} aria-label="Меню" />
      </span>
      {after}
    </>
  );
}

/**
 * Нижнее окно с шагами установки на «Домой».
 * reminder – напоминание: короткая причина сверху и кнопка «Не сейчас»; на Android, если браузер
 * даёт системное окно установки, вместо шагов – кнопка «Установить приложение».
 */
export function InstallSheet({
  device,
  open,
  onOpenChange,
  reminder = false,
}: {
  device: Device;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reminder?: boolean;
}) {
  const install = useInstallPrompt();
  const steps = device === "iphone" ? installSteps.iphone : device === "inApp" ? installSteps.inApp : installSteps.other;
  const handoff = device === "inApp" ? installHandoff() : null;
  const oneTap = reminder && install.canPrompt;

  async function onInstall() {
    await install.prompt();
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl bg-background px-(--screen-gutter) pt-6 pb-[calc(var(--safe-bottom)+24px)]"
      >
        <SheetHeader className="p-0">
          <SheetTitle className="type-section!">{reminder ? "Установите приложение" : "Установка приложения"}</SheetTitle>
        </SheetHeader>
        {handoff ? (
          <>
            <p className="type-body">{typograph(`Сначала откройте МАТЭТИС в ${handoff.browser}. Там появится инструкция по установке.`)}</p>
            <a href={handoff.href} className={buttonVariants({ size: "cta" })}>Открыть в {handoff.browser}</a>
          </>
        ) : oneTap ? (
          <Button size="cta" onClick={() => void onInstall()}>
            Установить приложение
          </Button>
        ) : (
          <ol className="space-y-3">
            {steps.map((step, index) => (
              <li key={index} className="flex items-center gap-4 rounded-2xl bg-secondary/55 p-4">
                <step.icon className="size-6 shrink-0 text-primary" />
                <span className="type-body">
                  {typeof step.text === "string" ? withMenuButton(typograph(step.text)) : step.text}
                </span>
              </li>
            ))}
          </ol>
        )}
        <SheetDescription className="type-secondary!">
          {typograph(handoff ? browserMenuHelp :
            `После установки откройте ${APP_NAME} с иконки на главном экране и войдите. Приложение будет открываться в одно касание, и можно будет настроить уведомления, чтобы не пропускать практики.`,
          )}
        </SheetDescription>
        {reminder && (
          <Button variant="ghost" size="cta" className="text-muted-foreground" onClick={() => onOpenChange(false)}>
            Не сейчас
          </Button>
        )}
      </SheetContent>
    </Sheet>
  );
}

