"use client";

import { useState } from "react";

import { getPersonTypes } from "@/entities/person-type";
import { emptyStrengthWeek, type StrengthPlan } from "@/entities/program";
import { request } from "@/shared/api/request";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";

const types = getPersonTypes();

export function StrengthEditor({ initial, onSave }: {
  initial?: StrengthPlan;
  onSave: (plan: StrengthPlan) => void;
}) {
  const [plan, setPlan] = useState<StrengthPlan>(() => initial ?? {
    instructions: "", revision: null, weeks: [emptyStrengthWeek(), emptyStrengthWeek()],
  });
  const [open, setOpen] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function change(next: StrengthPlan) {
    setPlan(next);
    setSaved(false);
    setError("");
  }

  async function save() {
    if (pending) return;
    if (!plan.instructions.trim()) {
      setError("Заполните общее задание для всех недель.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const { revision } = await request<{ revision: string }>("/api/admin/practices", {
        method: "PUT", body: JSON.stringify(plan),
      });
      const next = { ...plan, revision };
      setPlan(next);
      onSave(next);
      setSaved(true);
      setOpen(null);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setPending(false);
    }
  }

  const saveButton = (
    <div className="space-y-2">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <Button type="button" className="w-full" disabled={pending} onClick={save}>
        {pending ? "Сохраняем…" : "Сохранить недели"}
      </Button>
    </div>
  );

  return (
    <fieldset disabled={pending} className="min-w-0 space-y-4 border-t p-4 text-sm">
      <details className="rounded-xl border p-3" open={!initial}>
        <summary className="cursor-pointer font-medium">Общее задание для всех недель</summary>
        <Textarea className="mt-3" rows={5} aria-label="Общее задание" value={plan.instructions}
          onChange={(event) => change({ ...plan, instructions: event.target.value })} />
      </details>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Недели</h3>
        <Button type="button" onClick={() => {
          setOpen(plan.weeks.length);
          change({ ...plan, weeks: [...plan.weeks, emptyStrengthWeek()] });
        }}>Добавить неделю</Button>
      </div>
      {plan.weeks.map((item, index) => {
        const expanded = open === index;
        const filled = item.excerpt.title.trim() && item.excerpt.body.trim();
        const count = types.filter((type) => item.qualities[type.id]?.trim()).length;
        function update(values: Partial<typeof item>) {
          const weeks = [...plan.weeks];
          weeks[index] = { ...item, ...values };
          change({ ...plan, weeks });
        }
        return (
          <section key={index} className="rounded-xl border">
            <button type="button" aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 p-3 text-left"
              onClick={() => setOpen(expanded ? null : index)}>
              <span>
                <strong className="block text-base">Неделя {index + 1}</strong>
                <span className="text-xs text-muted-foreground">
                  {filled ? "Отрывок заполнен" : "Нет отрывка"} · Качества {count}/{types.length}
                </span>
              </span>
              <span className="font-medium text-primary">{expanded ? "Свернуть" : "Открыть"}</span>
            </button>
            {expanded && (
              <div className="space-y-5 border-t p-3">
                <fieldset className="grid min-w-0 gap-3">
                  <legend className="mb-3 font-semibold">Отрывок из «Двух жизней»</legend>
                  <label className="block min-w-0">Заголовок
                    <Input className="mt-1" value={item.excerpt.title}
                      onChange={(event) => update({ excerpt: { ...item.excerpt, title: event.target.value } })} />
                  </label>
                  <label className="block min-w-0">Текст
                    <Textarea className="mt-1 max-h-80" rows={5} value={item.excerpt.body}
                      onChange={(event) => update({ excerpt: { ...item.excerpt, body: event.target.value } })} />
                  </label>
                </fieldset>
                <fieldset className="grid min-w-0 gap-3 md:grid-cols-2">
                  <legend className="mb-3 font-semibold">Качества по типам</legend>
                  {types.map(({ id, name }) => (
                    <label key={id} className="min-w-0">{name}
                      <Input className="mt-1" value={item.qualities[id] ?? ""}
                        onChange={(event) => update({ qualities: { ...item.qualities, [id]: event.target.value } })} />
                    </label>
                  ))}
                </fieldset>
                {saveButton}
              </div>
            )}
          </section>
        );
      })}
      {saved && <p role="status">Недели сохранены</p>}
      {open === null && saveButton}
    </fieldset>
  );
}
