"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

import { PhrasesEditor } from "@/features/manage-phrases";
import { PracticeSections, PracticesEditor } from "@/features/manage-practices";
import { cn } from "@/shared/lib/utils";

const tabs = [
  { id: "weekly", label: "На стихию" },
  { id: "awareness", label: "Осознания" },
  { id: "phrases", label: "Фразы дня" },
  { id: "daily", label: "Ежедневные" },
] as const;

type Tab = (typeof tabs)[number]["id"];

/** Раздел «Практики»: ежедневные, на стихию, осознания и фразы дня. Вкладка запоминается в адресе. */
export function AdminPracticesPage() {
  const fromUrl = useSearchParams().get("tab");
  const [tab, setTab] = useState<Tab>(tabs.some((item) => item.id === fromUrl) ? (fromUrl as Tab) : "weekly");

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
            onClick={() => {
              setTab(item.id);
              const params = new URLSearchParams(window.location.search);
              params.set("tab", item.id);
              window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
            }}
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
      {tab === "phrases" && <PhrasesEditor />}
    </div>
  );
}
