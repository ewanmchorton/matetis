"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BirthDateInput } from "@/entities/birth-reading";
import type { TypeTest } from "@/entities/type-test";
import type { RequestError } from "@/shared/api/request";
import { routes } from "@/shared/config/routes";
import { BackButton } from "@/shared/ui/back-button";
import { Button } from "@/shared/ui/button";
import { GlassCard } from "@/shared/ui/glass-card";
import { TextGlow } from "@/shared/ui/text-glow";
import { TextField } from "@/shared/ui/text-field";
import { ScreenLayout } from "@/widgets/screen-layout";

import { saveTestResult } from "../api/save-test-result";
import { useMyName } from "../api/use-my-name";
import { useTestTaken } from "../api/use-test-taken";
import { calculateType, type TestAnswers } from "../model/calculate-type";
import { SectionChoice } from "./section-choice";
import { StepProgress } from "./step-progress";

const shortRules = [
  "Вам будут представлены две группы описаний. В каждой – выберите один пункт, который лучше всего описывает вас.",
  "Не обязательно соглашаться с каждым словом: достаточно 80% ощущения, что «это про меня».",
  "Не перепроверяйте выбор – доверяйте интуиции.",
];

/** Подписи вариантов первой группы – буквы, как в исходном тесте. Во второй группе – цифры. */
const groupOneMarkers = ["А", "Б", "В"];

function FullInstruction({ test }: { test: TypeTest }) {
  return (
    <GlassCard className="p-0">
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 type-secondary text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-5 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
          Полная инструкция от Жанны
        </summary>
        <div className="space-y-3 px-5 pb-5 type-secondary text-muted-foreground">
          {test.instruction.map((paragraph) => (
            <p key={paragraph.slice(0, 24)}>{paragraph}</p>
          ))}
        </div>
      </details>
    </GlassCard>
  );
}

/** Инструкция → по одной группе → имя → дата рождения → сохранение и экран результата. */
export function TypeTestFlow({ test }: { test: TypeTest }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<TestAnswers>({});
  const [name, setName] = useMyName();
  const [birthDate, setBirthDate] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const testTaken = useTestTaken();

  // Инструкция, группы, имя, дата рождения.
  const totalSteps = test.groups.length + 3;
  const group = step >= 1 && step <= test.groups.length ? test.groups[step - 1] : undefined;
  const nameStep = test.groups.length + 1;

  function goTo(next: number) {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  }

  async function finish() {
    const type = calculateType(test, answers);
    const [group1, group2] = test.groups.map(
      (testGroup) => testGroup.sections.find((section) => section.id === answers[testGroup.id])?.code ?? "",
    );
    if (!type) return setError("Выберите по одному описанию в каждой группе");

    setPending(true);
    setError(null);
    try {
      await saveTestResult({ group1, group2 }, name.trim(), birthDate, type);
      router.push(routes.typeResult);
    } catch (saveError) {
      if ((saveError as RequestError).status === 401) return router.replace(routes.auth);
      setError((saveError as Error).message);
      setPending(false);
    }
  }

  // Пока проверяем, не пройден ли тест, ничего не показываем – чтобы не мелькнула инструкция.
  if (testTaken === null) return null;

  if (testTaken && !pending) {
    return (
      <ScreenLayout
        variant="page"
        background="03_1_test"
        haze
        afterHaze={
          <Button
            variant="outline"
            size="cta"
            className="border-white/60 bg-background/80"
            onClick={() => router.push(routes.typeResult)}
          >
            Мой результат
          </Button>
        }
        title="Тест уже пройден"
        actions={
          <Button size="cta" onClick={() => router.push(routes.program)}>
            Перейти к программе
          </Button>
        }
      >
        <p className="type-body text-foreground">Повторно пройти тест можно будет после окончания текущей стихии.</p>
      </ScreenLayout>
    );
  }

  if (step === 0) {
    return (
      <ScreenLayout
        variant="page"
        background="03_1_test"
        haze
        afterHaze={<FullInstruction test={test} />}
        beforeTitle={<StepProgress current={1} total={totalSteps} />}
        title="Тест на тип"
        actions={
          <Button size="cta" className="flex-1" onClick={() => goTo(1)}>
            Начать
          </Button>
        }
      >
        <ul className="list-disc space-y-4 pl-6 type-body text-foreground marker:text-foreground">
          {shortRules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </ScreenLayout>
    );
  }

  if (group) {
    return (
      <ScreenLayout
        variant="page"
        background="03_1_test"
        beforeTitle={<StepProgress current={step + 1} total={totalSteps} label={group.title} />}
        title="Какое описание больше всего похоже на вас?"
        actions={
          <>
            <BackButton onClick={() => goTo(step - 1)} />
            <Button size="cta" className="flex-1" disabled={!answers[group.id]} onClick={() => goTo(step + 1)}>
              Дальше
            </Button>
          </>
        }
      >
        <SectionChoice
          group={group}
          markers={step === 1 ? groupOneMarkers : undefined}
          value={answers[group.id]}
          onChange={(id) => setAnswers({ ...answers, [group.id]: id })}
        />
      </ScreenLayout>
    );
  }

  if (step === nameStep) {
    return (
      <ScreenLayout
        variant="hero"
        background="03_name"
        fullImage
        haze
        beforeTitle={<StepProgress current={step + 1} total={totalSteps} />}
        title="Как вас зовут?"
        actions={
          <>
            <BackButton onClick={() => goTo(step - 1)} />
            <Button size="cta" className="flex-1" disabled={!name.trim()} onClick={() => goTo(step + 1)}>
              Дальше
            </Button>
          </>
        }
      >
        <TextField
          onPicture
          id="name"
          label="Имя"
          autoComplete="given-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && name.trim()) goTo(step + 1);
          }}
        />
      </ScreenLayout>
    );
  }

  return (
    <ScreenLayout
      variant="hero"
      background="03_birth"
      fullImage
      haze
      beforeTitle={<StepProgress current={totalSteps} total={totalSteps} />}
      title="Укажите вашу дату рождения"
      actions={
        <>
          <BackButton onClick={() => goTo(step - 1)} />
          <Button size="cta" className="flex-1" disabled={!birthDate || pending} onClick={() => void finish()}>
            Дальше
          </Button>
        </>
      }
    >
      <div className="grid gap-1">
        <TextGlow kind="text">
          <label htmlFor="birth-date" className="type-secondary leading-tight text-muted-foreground">
            Дата рождения
          </label>
        </TextGlow>
        <BirthDateInput
          id="birth-date"
          value={birthDate}
          disabled={pending}
          onChange={(value) => {
            setError(null);
            setBirthDate(value);
          }}
        />
      </div>
      {error && (
        <TextGlow kind="text">
          <p role="alert" className="-mt-3 type-secondary text-destructive">
            {error}
          </p>
        </TextGlow>
      )}
    </ScreenLayout>
  );
}
