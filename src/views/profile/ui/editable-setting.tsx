import { useId, useRef, useState, type FormEvent } from "react";

import { typograph } from "@/shared/lib/typograph";
import { Button } from "@/shared/ui/button";

export function EditableSetting({
  label,
  value,
  type = "text",
  hint,
  onSave,
}: {
  label: string;
  value: string;
  type?: "text" | "date";
  hint?: string;
  onSave: (value: string) => Promise<void>;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = draft?.trim();
    if (!next || saveInProgress.current) return;
    if (next === value) {
      setDraft(null);
      return;
    }

    saveInProgress.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      setDraft(null);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось сохранить изменение.");
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  if (draft === null) {
    const displayValue = type === "date" && value ? value.split("-").reverse().join(".") : value;
    return (
      <div className="flex min-h-11 items-center justify-between gap-3">
        <dt className="shrink-0 type-secondary text-muted-foreground">{label}</dt>
        <dd className="min-w-0">
          <button
            type="button"
            className="block min-h-11 max-w-full cursor-pointer truncate text-right type-secondary text-primary underline underline-offset-4"
            aria-label={`Изменить: ${label}${displayValue ? `, ${displayValue}` : ""}`}
            onClick={() => setDraft(value)}
          >
            {displayValue || "Указать"}
          </button>
        </dd>
      </div>
    );
  }

  return (
    <div className="space-y-1 py-3">
      <dt className="type-secondary text-muted-foreground"><label htmlFor={id}>{label}</label></dt>
      <dd>
        <form className="space-y-3" onSubmit={(event) => void submit(event)}>
          <input
            id={id}
            type={type}
            autoFocus={type === "text"}
            required
            disabled={saving}
            aria-describedby={hint ? `${id}-hint` : undefined}
            className="block h-(--field-height) w-full min-w-0 max-w-full appearance-none rounded-2xl border border-input bg-background/70 px-4 py-0 text-left type-body leading-[calc(var(--field-height)-2px)] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:leading-[calc(var(--field-height)-2px)]"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          {hint && <p id={`${id}-hint`} className="type-secondary text-muted-foreground">{typograph(hint)}</p>}
          {error && <p role="alert" className="type-secondary text-destructive">{typograph(error)}</p>}
          <div className="flex gap-3">
            <Button type="submit" size="cta" className="flex-1" disabled={saving || !draft.trim()}>
              {saving ? "Сохраняем…" : "Сохранить"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="cta"
              className="w-auto"
              disabled={saving}
              onClick={() => {
                setError(null);
                setDraft(null);
              }}
            >
              Отмена
            </Button>
          </div>
        </form>
      </dd>
    </div>
  );
}
