"use client";

import { ChevronDown } from "lucide-react";
import { useState, type FormEvent } from "react";

import { stageNames, type CompanionEntry } from "@/entities/companion";
import { getElements } from "@/entities/element";
import { request } from "@/shared/api/request";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Textarea } from "@/shared/ui/textarea";

const endpoint = "/api/admin/practices/companion";
const elements = getElements();

export function CompanionEditor() {
  const [open, setOpen] = useState(false);
  const [element, setElement] = useState(elements[0].id);
  const [entries, setEntries] = useState<CompanionEntry[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    setError("");
    setLoading(true);
    try {
      setEntries(await request<CompanionEntry[]>(endpoint));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border bg-background">
      <button
        type="button"
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
        aria-expanded={open}
        onClick={() => {
          if (!open && !entries && !loading) void load();
          setOpen(!open);
        }}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Спутник</span>
          <span className="block text-xs text-muted-foreground">Тексты для Спутника</span>
        </span>
        <ChevronDown className={cn("size-4 text-muted-foreground", open && "rotate-180")} />
      </button>
      <div hidden={!open} className="space-y-4 border-t p-4">
        {loading && <p role="status" className="text-sm text-muted-foreground">Загружаем…</p>}
        {error && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>Повторить</Button>
          </div>
        )}
        {entries && (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Стихия">
              {elements.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === element}
                  onClick={() => setElement(id)}
                  className={cn("min-h-11 rounded-full border px-4 text-sm",
                    id === element ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground")}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Ориентир для заголовка – до 40 знаков, для текста – до 90. Сохраняйте каждое состояние отдельно.
            </p>
            {/* При смене стихии сохраняем в форме ещё не отправленные правки. */}
            {elements.map(({ id }) => (
              <div key={id} hidden={id !== element} className="space-y-3">
                {entries.filter((entry) => entry.element === id).map((entry) => (
                  <StageForm key={entry.stage} entry={entry} />
                ))}
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

function StageForm({ entry }: { entry: CompanionEntry }) {
  const { element, stage } = entry;
  const id = `companion-${element}-${stage}`;
  const [saved, setSaved] = useState(entry);
  const [draft, setDraft] = useState(entry);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const changed = saved.title !== draft.title || saved.text !== draft.text;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !changed) return;
    setPending(true);
    setError("");
    try {
      const result = await request<CompanionEntry>(endpoint, { method: "PUT", body: JSON.stringify(draft) });
      setSaved(result);
      setDraft(result);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form aria-labelledby={id} className="space-y-3 rounded-xl border p-3" onSubmit={submit} onChange={() => setError("")}>
      <h3 id={id} className="text-sm font-semibold">
        {stage}. {stageNames[stage]}
        {stage === 1 && " · Новая стихия"}
        {stage === 6 && " · Завершение цикла"}
      </h3>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-title`}>Заголовок</Label>
        <Input id={`${id}-title`} className="h-11" required disabled={pending} value={draft.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-text`}>Текст</Label>
        <Textarea id={`${id}-text`} className="min-h-20" required disabled={pending} value={draft.text}
          onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11" disabled={pending || !changed}>
          {pending ? "Сохраняем…" : "Сохранить"}
        </Button>
        {!changed && saved !== entry && <span role="status" className="text-sm text-primary">Сохранено</span>}
        {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
      </div>
    </form>
  );
}
