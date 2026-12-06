"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { PHRASE_MAX_LENGTH, type DailyPhraseDto } from "@/entities/daily-phrase";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { previewPhrases } from "@/shared/demo/admin-preview";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

type ListState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; phrases: DailyPhraseDto[] };
type PhraseFields = { text: string; author: string };

function phraseFields(text: string): PhraseFields {
  const line = text.lastIndexOf("\n");
  if (line > 0) return { text: text.slice(0, line).trim(), author: text.slice(line + 1).trim() };
  const old = /^(.*?)\s+\(([^()]+)\)$/.exec(text);
  return old ? { text: old[1], author: old[2] } : { text, author: "" };
}

function PhraseForm({ initial, save, cancel }: {
  initial?: PhraseFields;
  save: (fields: PhraseFields) => Promise<void>;
  cancel?: () => void;
}) {
  const [text, setText] = useState(initial?.text ?? "");
  const [author, setAuthor] = useState(initial?.author ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = text.trim().length + author.trim().length + 1;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await save({ text, author });
      if (!initial) {
        setText("");
        setAuthor("");
      }
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="w-full space-y-3 rounded-2xl border bg-background p-4" onSubmit={(event) => void submit(event)}>
      <label className="block space-y-1 text-sm">
        <span>Текст фразы</span>
        <Textarea className="min-h-24" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <label className="block space-y-1 text-sm">
        <span>Автор</span>
        <Input placeholder="Марк Аврелий" value={author} onChange={(event) => setAuthor(event.target.value)} />
      </label>
      {length > PHRASE_MAX_LENGTH && <p className="text-sm text-destructive">Фраза с автором должна быть не длиннее {PHRASE_MAX_LENGTH} знаков.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={pending || !text.trim() || !author.trim() || length > PHRASE_MAX_LENGTH}>
          {initial ? "Сохранить" : "Добавить фразу"}
        </Button>
        {cancel && <Button type="button" className="h-11" variant="ghost" disabled={pending} onClick={cancel}>Отмена</Button>}
      </div>
    </form>
  );
}

export function PhrasesEditor() {
  const [state, setState] = useState<ListState>(
    isStaticPrototype ? { status: "ready", phrases: previewPhrases() } : { status: "loading" },
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    request<DailyPhraseDto[]>("/api/admin/phrases")
      .then((phrases) => setState({ status: "ready", phrases }))
      .catch((loadError: Error) => setState({ status: "error", message: loadError.message }));
  }, []);

  useEffect(load, [load]);

  async function save(fields: PhraseFields, id?: string) {
    const phrase = await request<DailyPhraseDto>("/api/admin/phrases", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify({ ...fields, id }),
    });
    setState((current) => current.status === "ready"
      ? { status: "ready", phrases: id ? current.phrases.map((row) => row.id === id ? phrase : row) : [phrase, ...current.phrases] }
      : current);
    if (id) setEditing((current) => current === id ? null : current);
  }

  async function remove(phrase: DailyPhraseDto) {
    if (!window.confirm(`Удалить фразу «${phrase.text}»?`)) return;
    setError(null);
    try {
      await request("/api/admin/phrases", { method: "DELETE", body: JSON.stringify({ id: phrase.id }) });
      load();
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Раз в день человек получает случайную фразу из общего списка в выбранное время.
        После всех фраз начинается новый круг.
      </p>
      <PhraseForm save={save} />

      <section className="rounded-2xl border bg-background">
        {error && <p role="alert" className="p-4 text-sm text-destructive">{error}</p>}
        {state.status === "loading" && <p className="p-4 text-sm text-muted-foreground">Загружаем…</p>}
        {state.status === "error" && <p role="alert" className="p-4 text-sm text-destructive">{state.message}</p>}
        {state.status === "ready" && state.phrases.length === 0 && <p className="p-4 text-sm text-muted-foreground">Фраз пока нет.</p>}
        <ul className="divide-y">
          {state.status === "ready" && state.phrases.map((phrase) => (
            <li key={phrase.id} className="flex items-start gap-3 px-4 py-3">
              {editing === phrase.id ? (
                <PhraseForm initial={phraseFields(phrase.text)} save={(fields) => save(fields, phrase.id)} cancel={() => setEditing(null)} />
              ) : (
                <>
                  <button type="button" className="flex min-w-0 flex-1 items-start gap-3 py-2 text-left" onClick={() => setEditing(phrase.id)}>
                    <span className="min-w-0 flex-1 whitespace-pre-line">{phrase.text}</span>
                    <Pencil aria-hidden className="size-4 shrink-0" />
                    <span className="sr-only">Редактировать фразу</span>
                  </button>
                  <Button variant="ghost" size="icon" aria-label="Удалить фразу" className="size-11 shrink-0" onClick={() => void remove(phrase)}>
                    <Trash2 />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
