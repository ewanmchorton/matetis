"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { phraseFields, PHRASE_MAX_LENGTH, type DailyPhraseDto } from "@/entities/daily-phrase";
import { reminderContent, REMINDER_MAX_LENGTH, type ReminderPart } from "@/entities/person-settings/model/reminder-content";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { previewPhrases } from "@/shared/demo/admin-preview";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

type Item = Pick<DailyPhraseDto, "text" | "id">;
type ListState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; phrases: Item[] };
type TextFields = { text: string; author: string };

function TextForm({ initial, save, cancel, withAuthor }: {
  withAuthor: boolean;
  initial?: TextFields;
  save: (fields: TextFields) => Promise<void>;
  cancel?: () => void;
}) {
  const [text, setText] = useState(initial?.text ?? "");
  const [author, setAuthor] = useState(initial?.author ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const length = text.trim().length + (withAuthor ? author.trim().length + 1 : 0);
  const limit = withAuthor ? PHRASE_MAX_LENGTH : REMINDER_MAX_LENGTH;
  const disabled = pending || !text.trim() || (withAuthor && !author.trim()) || length > limit;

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
        <span>{withAuthor ? "Текст фразы" : "Текст уведомления"}</span>
        <Textarea className="min-h-24" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      {withAuthor && (
        <label className="block space-y-1 text-sm">
          <span>Автор</span>
          <Input placeholder="Марк Аврелий" value={author} onChange={(event) => setAuthor(event.target.value)} />
        </label>
      )}
      {length > limit && (
        <p className="text-sm text-destructive">{withAuthor ? "Фраза с автором" : "Текст уведомления"} – до {limit} знаков.</p>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-11" disabled={disabled}>
          {initial ? "Сохранить" : withAuthor ? "Добавить фразу" : "Добавить уведомление"}
        </Button>
        {cancel && <Button type="button" className="h-11" variant="ghost" disabled={pending} onClick={cancel}>Отмена</Button>}
      </div>
    </form>
  );
}

export function NotificationsEditor({ section }: { section: ReminderPart | "phrases" }) {
  const reminder = section === "phrases" ? null : reminderContent[section];
  const endpoint = reminder ? `/api/admin/reminders?part=${section}` : "/api/admin/phrases";
  const label = reminder ? "уведомление" : "фразу";
  const [state, setState] = useState<ListState>(
    isStaticPrototype ? { status: "ready", phrases: reminder ? [] : previewPhrases() } : { status: "loading" },
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    request<Item[]>(endpoint)
      .then((phrases) => setState({ status: "ready", phrases }))
      .catch((loadError: Error) => setState({ status: "error", message: loadError.message }));
  }, [endpoint]);

  useEffect(load, [load]);

  async function save(fields: TextFields, id?: string) {
    const phrase = await request<Item>(endpoint, {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify({ ...fields, author: reminder ? undefined : fields.author, id }),
    });
    setState((current) => current.status === "ready"
      ? { status: "ready", phrases: id ? current.phrases.map((row) => row.id === id ? phrase : row) : [phrase, ...current.phrases] }
      : current);
    if (id) setEditing((current) => current === id ? null : current);
  }

  async function remove(phrase: Item) {
    if (!window.confirm(`Удалить ${label} «${phrase.text}»?`)) return;
    setError(null);
    try {
      await request(endpoint, { method: "DELETE", body: JSON.stringify({ id: phrase.id }) });
      load();
    } catch (reason) {
      setError((reason as Error).message);
    }
  }

  return (
    <div className="space-y-5">
      {reminder ? (
        <div className="space-y-1">
          <h2 className="font-semibold">{reminder.title}</h2>
          <p className="text-sm text-muted-foreground">
            Для каждого человека текст выбирается случайно. Когда закончатся все варианты, начнётся новый круг.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Раз в день человек получает случайную фразу из общего списка в выбранное время.
          После всех фраз начинается новый круг.
        </p>
      )}
      <TextForm withAuthor={!reminder} save={save} />

      <section className="rounded-2xl border bg-background">
        {error && <p role="alert" className="p-4 text-sm text-destructive">{error}</p>}
        {state.status === "loading" && <p className="p-4 text-sm text-muted-foreground">Загружаем…</p>}
        {state.status === "error" && <p role="alert" className="p-4 text-sm text-destructive">{state.message}</p>}
        {state.status === "ready" && state.phrases.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">
            {reminder ? `Пока список пуст, отправляем «${reminder.fallback}»` : "Фраз пока нет."}
          </p>
        )}
        <ul className="divide-y">
          {state.status === "ready" && state.phrases.map((phrase) => (
            <li key={phrase.id} className="flex items-start gap-3 px-4 py-3">
              {editing === phrase.id ? (
                <TextForm
                  withAuthor={!reminder}
                  initial={reminder ? { text: phrase.text, author: "" } : phraseFields(phrase.text)}
                  save={(fields) => save(fields, phrase.id)}
                  cancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <button type="button" className="flex min-w-0 flex-1 items-start gap-3 py-2 text-left" onClick={() => setEditing(phrase.id)}>
                    <span className="min-w-0 flex-1 whitespace-pre-line wrap-anywhere">{phrase.text}</span>
                    <Pencil aria-hidden className="size-4 shrink-0" />
                    <span className="sr-only">Редактировать {label}</span>
                  </button>
                  <Button variant="ghost" size="icon" aria-label={`Удалить ${label}`} className="size-11 shrink-0" onClick={() => void remove(phrase)}>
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
