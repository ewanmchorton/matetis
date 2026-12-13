"use client";

import { useSearchParams } from "next/navigation";

import { NotificationsEditor } from "@/features/manage-phrases";
import { PracticeSections, PracticesEditor } from "@/features/manage-practices";
import { cn } from "@/shared/lib/utils";

const tabs = [
  { id: "weekly", label: "На стихию" },
  { id: "awareness", label: "Осознания" },
  { id: "notifications", label: "Уведомления" },
  { id: "daily", label: "Ежедневные" },
] as const;

const sections = [
  { id: "morning", label: "Утро" },
  { id: "evening", label: "Вечер" },
  { id: "phrases", label: "Фразы дня" },
] as const;

function selectTab(tab: string, section?: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("tab", tab);
  if (section) url.searchParams.set("section", section);
  else url.searchParams.delete("section");
  window.history.replaceState(null, "", url);
}

export function AdminPracticesPage() {
  const params = useSearchParams();
  const legacy = params.get("tab") === "phrases";
  const tab = legacy ? "notifications" : tabs.find((item) => item.id === params.get("tab"))?.id ?? "weekly";
  const section = legacy ? "phrases" : sections.find((item) => item.id === params.get("section"))?.id ?? "morning";

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">Практики</h1>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Виды практик">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => selectTab(item.id, item.id === "notifications" ? section : undefined)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-sm",
              tab === item.id ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "daily" && <PracticesEditor frequency="daily" />}
      {tab === "weekly" && <PracticeSections frequency="weekly" />}
      {tab === "awareness" && <PracticeSections frequency="awareness" />}
      {tab === "notifications" && (
        <>
          <div className="flex gap-4 border-b" role="tablist" aria-label="Уведомления">
            {sections.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={section === item.id}
                onClick={() => selectTab(tab, item.id)}
                className={cn(
                  "min-h-11 border-b-2 px-2 text-sm",
                  section === item.id ? "border-primary font-medium text-primary" : "border-transparent text-muted-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
          <NotificationsEditor key={section} section={section} />
        </>
      )}
    </div>
  );
}
