"use client";

import { appPath } from "@/shared/config/app-path";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ElementBadge, getElement, type ElementId } from "@/entities/element";
import { request } from "@/shared/api/request";
import { screenBackgrounds, type ScreenBackgroundSlot, type ScreenBackgroundUrls } from "@/shared/config/screen-backgrounds";
import { isStaticPrototype } from "@/shared/config/env";
import { previewCalendar, previewElementPictures } from "@/shared/demo/admin-preview";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

type Picture = { id: string; url: string; position: number };
type Pictures = { elementId: ElementId; main: Picture | null; element: Picture | null; practice: Picture[] };
type PictureKind = "main" | "element" | "practice";
type Calendar = {
  elementId: ElementId;
  metalYear: number;
  metalStartsOn: string | null;
};

const order: ElementId[] = ["wood", "fire", "earth", "metal", "water"];

/** Раздел «Стихии»: текущая стихия, картинки и день начала Металла. */
export function AdminElementsPage() {
  const [calendar, setCalendar] = useState<Calendar | null>(isStaticPrototype ? previewCalendar : null);
  const [pictures, setPictures] = useState<Pictures[] | null>(isStaticPrototype ? previewElementPictures() : null);
  const [open, setOpen] = useState<ElementId | null>(isStaticPrototype ? "metal" : null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<PictureKind | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    Promise.all([request<Calendar>("/api/admin/element"), request<Pictures[]>("/api/admin/elements")])
      .then(([nextCalendar, nextPictures]) => {
        setCalendar(nextCalendar);
        setPictures(nextPictures);
        setOpen((current) => current ?? nextCalendar.elementId);
      })
      .catch((loadError: Error) => setError(loadError.message));
  }, []);

  useEffect(load, [load]);

  async function upload(elementId: ElementId, kind: PictureKind, files: File[]) {
    setError(null);
    setUploading(kind);
    try {
      for (const file of files) {
        const body = new FormData();
        body.set("elementId", elementId);
        body.set("kind", kind);
        body.set("file", file);
        try {
          const next = await request<Pictures>("/api/admin/elements", { method: "POST", body });
          setPictures((current) => current?.map((item) => (item.elementId === next.elementId ? next : item)) ?? [next]);
        } catch (uploadError) {
          throw new Error(`${file.name} – ${(uploadError as Error).message}`);
        }
      }
    } catch (uploadError) {
      setError((uploadError as Error).message);
    } finally {
      setUploading(null);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Удалить картинку?")) return;
    try {
      await request("/api/admin/elements", { method: "DELETE", body: JSON.stringify({ id }) });
      load();
    } catch (removeError) {
      setError((removeError as Error).message);
    }
  }

  async function dropPractice(elementId: ElementId, targetId: string) {
    const group = pictures?.find((item) => item.elementId === elementId);
    if (!group || !dragId || dragId === targetId) return;
    const items = [...group.practice];
    const from = items.findIndex((item) => item.id === dragId);
    const to = items.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    setDragId(null);
    try {
      const next = await request<Pictures>("/api/admin/elements", {
        method: "PUT",
        body: JSON.stringify({ elementId, ids: items.map((item) => item.id) }),
      });
      setPictures((current) => current?.map((item) => (item.elementId === next.elementId ? next : item)) ?? [next]);
    } catch (dropError) {
      setError((dropError as Error).message);
    }
  }

  async function saveMetal(startsOn: string) {
    setError(null);
    try {
      setCalendar(await request<Calendar>("/api/admin/element", { method: "POST", body: JSON.stringify({ startsOn: startsOn || null }) }));
    } catch (saveError) {
      setError((saveError as Error).message);
    }
  }

  if (!calendar || !pictures) {
    return error ? (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    ) : (
      <p className="text-sm text-muted-foreground">Загружаем…</p>
    );
  }

  function elementSlot(group: Pictures, kind: "main" | "element") {
    const picture = group[kind];
    const label = kind === "main" ? "Главная" : "Библиотека";
    return (
      <div className="flex flex-wrap items-end gap-3">
        {picture && <Thumb key={picture.id} picture={picture} onRemove={() => void remove(picture.id)} />}
        <FileButton
          label={uploading === kind ? "Загружаем…" : label}
          disabled={uploading !== null}
          onFiles={(files) => void upload(group.elementId, kind, files)}
        />
      </div>
    );
  }

  const current = getElement(calendar.elementId);
  const sorted = [calendar.elementId, ...order.filter((id) => id !== calendar.elementId)];

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Стихии</h1>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border bg-background p-5">
        <span className="text-sm text-muted-foreground">Сейчас</span>
        <ElementBadge element={current} className="text-sm" />
        <span className="text-sm text-muted-foreground">{current.season} · {current.period}</span>
      </section>

      {sorted.map((elementId) => {
        const element = getElement(elementId);
        const group = pictures.find((item) => item.elementId === elementId);
        const shown = open === elementId;
        return (
          <section key={elementId} className="overflow-hidden rounded-2xl border bg-background">
            <button type="button" className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(shown ? null : elementId)}>
              <span className="flex-1 font-semibold">
                {element.name}
                {elementId === calendar.elementId ? " · сейчас" : ""}
              </span>
              <span className="text-xs text-muted-foreground">
                {group?.main ? "главная есть" : "главной нет"}
                {group?.element ? " · фон библиотеки есть" : " · фона библиотеки нет"}
                {group?.practice.length ? ` · экранов практик ${group.practice.length}` : ""}
              </span>
            </button>
            {shown && group && (
              <div className="space-y-5 border-t p-4">
                {elementId === "metal" && (
                  <MetalDate year={calendar.metalYear} value={calendar.metalStartsOn} onSave={(day) => void saveMetal(day)} />
                )}
                {elementSlot(group, "main")}
                <TabBackgrounds
                  key={elementId}
                  elementId={elementId}
                  disabled={uploading !== null}
                  library={elementSlot(group, "element")}
                />
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-3">
                    {group.practice.map((picture) => (
                      <div
                        key={picture.id}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={() => void dropPractice(elementId, picture.id)}
                      >
                        <span
                          draggable
                          className="mb-1 block cursor-grab text-center text-muted-foreground"
                          onDragStart={() => setDragId(picture.id)}
                        >
                          ⋮⋮
                        </span>
                        <Thumb picture={picture} onRemove={() => void remove(picture.id)} />
                      </div>
                    ))}
                  </div>
                  <FileButton
                    label={uploading === "practice" ? "Загружаем…" : "Экраны для практик"}
                    disabled={uploading !== null}
                    multiple
                    onFiles={(files) => void upload(elementId, "practice", files)}
                  />
                  <p className="text-sm text-muted-foreground">JPEG, PNG или WebP, до 8 МБ на файл. Сервер сам уменьшит фон для телефона.</p>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function MetalDate({ year, value, onSave }: { year: number; value: string | null; onSave: (day: string) => void }) {
  const [day, setDay] = useState(value ?? `${year}-11-01`);
  return (
    <div className="space-y-2">
      <label htmlFor="metal-day" className="block text-sm font-medium">
        Металл осенью {year} года начинается с
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Input id="metal-day" type="date" className="h-11 w-auto" min={`${year}-09-02`} max={`${year}-11-30`} value={day} onChange={(event) => setDay(event.target.value)} />
        <Button className="h-11" disabled={!day || day === (value ?? `${year}-11-01`)} onClick={() => onSave(day)}>
          Сохранить
        </Button>
        {value && (
          <Button variant="ghost" className="h-11" onClick={() => onSave("")}>
            Вернуть 1 ноября
          </Button>
        )}
      </div>
    </div>
  );
}

function Thumb({ picture, onRemove }: { picture: Picture; onRemove: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative">
      {failed ? (
        <p className="flex h-28 w-20 items-end rounded-xl bg-muted p-2 text-xs">Фон не открылся</p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- файл доступен с cookie сотрудника
        <img src={appPath(picture.url)} alt="" className="h-28 w-20 rounded-xl object-cover" onError={() => setFailed(true)} />
      )}
      <Button variant="ghost" size="icon" className="absolute top-1 right-1 size-8 bg-background/80" aria-label="Удалить картинку" onClick={onRemove}>
        <Trash2 />
      </Button>
    </div>
  );
}

function FileButton({ label, disabled, multiple, onFiles }: {
  label: string;
  disabled: boolean;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <label className="inline-flex h-11 cursor-pointer items-center rounded-full border px-4 text-sm focus-within:ring-2 has-disabled:opacity-50">
      {label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        multiple={multiple}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </label>
  );
}

function TabBackgrounds({ elementId, disabled, library }: { elementId: ElementId; disabled: boolean; library: ReactNode }) {
  const [images, setImages] = useState<ScreenBackgroundUrls>({
    profile: elementId === "water" ? screenBackgrounds.profile.bundled : null,
    together: elementId === "water" ? screenBackgrounds.together.bundled : null,
  });
  const [saving, setSaving] = useState<ScreenBackgroundSlot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isStaticPrototype) return;
    const controller = new AbortController();
    request<ScreenBackgroundUrls>(`/api/admin/screen-backgrounds?elementId=${elementId}`, { signal: controller.signal })
      .then(setImages)
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, [elementId]);

  async function save(slot: ScreenBackgroundSlot, file: File) {
    setError(null);
    setSaving(slot);
    const body = new FormData();
    body.set("elementId", elementId);
    body.set("slot", slot);
    body.set("file", file);
    try {
      setImages(await request<ScreenBackgroundUrls>("/api/admin/screen-backgrounds", { method: "POST", body }));
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setSaving(null);
    }
  }

  function tabSlot(slot: ScreenBackgroundSlot) {
    const image = images[slot];
    return (
      <div className="flex flex-wrap items-end gap-3">
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- предпросмотр загруженного фона
          <img src={appPath(image)} alt="" className="h-28 w-20 rounded-xl object-cover" />
        )}
        <FileButton
          label={saving === slot ? "Загружаем…" : screenBackgrounds[slot].label}
          disabled={isStaticPrototype || disabled || saving !== null}
          onFiles={([file]) => void save(slot, file)}
        />
      </div>
    );
  }

  return (
    <>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {tabSlot("together")}
      {library}
      {tabSlot("profile")}
    </>
  );
}
