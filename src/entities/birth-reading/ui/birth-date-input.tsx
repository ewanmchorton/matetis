"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";

import { toDateKey } from "@/shared/lib/date";
import { Input } from "@/shared/ui/input";

import { parseBirthDate } from "../model/calculate";

function formatTypedDate(text: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text.split("-").reverse().join(".");
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join(".");
}

function validDate(value: string) {
  try {
    parseBirthDate(value);
    return value;
  } catch {
    return "";
  }
}

/** Ручной ввод в привычном формате и системный календарь справа. */
export function BirthDateInput({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState(() => value.split("-").reverse().join("."));
  const [touched, setTouched] = useState(false);
  const invalid = touched && Boolean(text) && !value;

  return (
    <div className="space-y-1">
      <div className="relative">
        <Input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="bday"
          placeholder="ДД.ММ.ГГГГ"
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          disabled={disabled}
          value={text}
          onBlur={() => setTouched(true)}
          onChange={(event) => {
            const next = formatTypedDate(event.target.value);
            setText(next);
            onChange(validDate(next.split(".").reverse().join("-")));
          }}
          className="h-(--field-height) rounded-2xl bg-background/70 pr-14 pl-4 type-body backdrop-blur-sm md:text-[17px]"
        />
        <div className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-2xl text-primary focus-within:ring-3 focus-within:ring-ring/50">
          <CalendarDays aria-hidden className="size-5" />
          <input
            type="date"
            aria-label="Выбрать дату рождения в календаре"
            min="1900-01-01"
            max={toDateKey(new Date())}
            value={value}
            disabled={disabled}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full"
            onClick={(event) => {
              try {
                event.currentTarget.showPicker?.();
              } catch {
                // На iPhone системный календарь открывается обычным нажатием на поле даты.
              }
            }}
            onChange={(event) => {
              const next = validDate(event.target.value);
              if (!next) return;
              setText(next.split("-").reverse().join("."));
              onChange(next);
            }}
          />
        </div>
      </div>
      {invalid && <p id={`${id}-error`} className="type-secondary text-destructive">Укажите настоящую дату рождения.</p>}
    </div>
  );
}
