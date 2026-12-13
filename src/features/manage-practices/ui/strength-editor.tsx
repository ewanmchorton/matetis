"use client";

import { useState } from "react";

import { getPersonTypes } from "@/entities/person-type";
import { emptyMeditation, type StrengthPlan } from "@/entities/program";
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
    instructions: "", revision: null, meditations: [emptyMeditation(), emptyMeditation()],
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
      setError("Заполните общее задание для всех медитаций.");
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
        {pending ? "Сохраняем…" : "Сохранить медитации"}
      </Button>
    </div>
  );

  return (
    <fieldset disabled={pending} className="min-w-0 space-y-4 border-t p-4 text-sm">
      <details className="rounded-xl border p-3" open={!initial}>
        <summary className="cursor-pointer font-medium">Общее задание для всех медитаций</summary>
        <Textarea className="mt-3" rows={5} aria-label="Общее задание" value={plan.instructions}
          onChange={(event) => change({ ...plan, instructions: event.target.value })} />
      </details>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">Медитации</h3>
        <Button type="button" onClick={() => {
          setOpen(plan.meditations.length);
          change({ ...plan, meditations: [...plan.meditations, emptyMeditation()] });
        }}>Добавить медитацию</Button>
      </div>
      {plan.meditations.map((item, index) => {
        const expanded = open === index;
        const excerpts = item.excerpts.slice(0, item.weeks);
        const filled = excerpts.filter((entry) => entry.title.trim() && entry.body.trim()).length;
        const count = types.filter((type) => item.qualities[type.id]?.trim()).length;
        function update(values: Partial<typeof item>) {
          const meditations = [...plan.meditations];
          meditations[index] = { ...item, ...values };
          change({ ...plan, meditations });
        }
        function editExcerpt(week: number, field: "title" | "body", value: string) {
          const next = [...item.excerpts];
          next[week] = { ...next[week], [field]: value };
          update({ excerpts: next });
        }
        return (
          <section key={index} className="rounded-xl border">
            <button type="button" aria-expanded={expanded} className="flex w-full items-center justify-between gap-3 p-3 text-left"
              onClick={() => setOpen(expanded ? null : index)}>
              <span>
                <strong className="block text-base">Медитация {index + 1}</strong>
                <span className="text-xs text-muted-foreground">
                  {item.weeks} недели · Отрывки {filled}/{item.weeks} · Качества {count}/{types.length}
                </span>
              </span>
              <span className="font-medium text-primary">{expanded ? "Свернуть" : "Заполнить"}</span>
            </button>
            {expanded && (
              <div className="space-y-5 border-t p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">Срок работы с качеством</span>
                  <div className="flex flex-wrap gap-1">
                    {[2, 3, 4].map((weeks) => (
                      <Button type="button" key={weeks} aria-pressed={item.weeks === weeks}
                        variant={item.weeks === weeks ? "default" : "outline"}
                        onClick={() => update({ weeks })}>{weeks} недели</Button>
                    ))}
                  </div>
                </div>
                <fieldset className="min-w-0">
                  <legend className="font-semibold">Отрывки из «Двух жизней»</legend>
                  <p className="my-2 text-muted-foreground">Один отрывок на неделю для всех типов</p>
                  <div className="grid gap-3 md:grid-cols-2">
                    {excerpts.map((entry, week) => (
                      <fieldset key={week} className="min-w-0 space-y-2 rounded-xl bg-muted/50 p-3">
                        <legend className="float-left w-full font-medium">Неделя {week + 1}</legend>
                        <label className="block">Заголовок
                          <Input className="mt-1" value={entry.title}
                            onChange={(event) => editExcerpt(week, "title", event.target.value)} />
                        </label>
                        <label className="block">Текст
                          <Textarea className="mt-1 max-h-80" rows={5} value={entry.body}
                            onChange={(event) => editExcerpt(week, "body", event.target.value)} />
                        </label>
                      </fieldset>
                    ))}
                  </div>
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
      {saved && <p role="status">Медитации сохранены</p>}
      {open === null && saveButton}
    </fieldset>
  );
}
