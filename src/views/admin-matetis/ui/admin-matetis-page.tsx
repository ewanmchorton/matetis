"use client";

import { ArrowLeft, ChartColumn, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { type AccessListItemDto, type AccessMonthStatDto } from "@/entities/access";
import { getPersonType, numberedTypeName } from "@/entities/person-type";
import { PushToggle } from "@/features/admin-notifications";
import { request } from "@/shared/api/request";
import { isStaticPrototype } from "@/shared/config/env";
import { previewAccessStats, previewMatetis } from "@/shared/demo/admin-preview";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";

import { AccessCard } from "./access-card";
import { AccessStats } from "./access-stats";
import { AccessSettingsForm } from "./access-settings-form";
import { StatusBadge } from "./status-badge";

type Filter = "all" | "request" | "expiring" | "expired";

const filters: { id: Filter; label: string; match: (item: AccessListItemDto) => boolean }[] = [
  { id: "all", label: "Все", match: () => true },
  { id: "request", label: "Заявки", match: (item) => item.status.kind === "request" },
  { id: "expiring", label: "Скоро", match: (item) => item.status.kind === "active" && item.status.expiring },
  { id: "expired", label: "Закончился", match: (item) => item.status.kind === "expired" },
];

type TeamMember = { email: string; name: string };

type ListState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; items: AccessListItemDto[] };

/**
 * Раздел «Матэтисы»: все люди – ученики с доступами и команда. Удобен с телефона.
 * Добавить почту, найти человека, открыть его карточку.
 */
export function AdminMatetisPage() {
  const [state, setState] = useState<ListState>(
    isStaticPrototype ? { status: "ready", items: previewMatetis() } : { status: "loading" },
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [newContact, setNewContact] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [openContact, setOpenContact] = useState<string | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<AccessMonthStatDto[]>(isStaticPrototype ? previewAccessStats() : []);
  const [statsError, setStatsError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    Promise.all([request<AccessListItemDto[]>("/api/admin/access"), request<TeamMember[]>("/api/admin/staff")])
      .then(([items, team]) => {
        const teamItems: AccessListItemDto[] = team.map((member) => ({
          contact: member.email,
          name: member.name || null,
          status: { kind: "staff" },
        }));
        // У члена команды могут остаться записи о доступе с тех пор, как он был учеником: показываем его один раз.
        const teamContacts = new Set(teamItems.map((item) => item.contact));
        setState({ status: "ready", items: [...teamItems, ...items.filter((item) => !teamContacts.has(item.contact))] });
      })
      .catch((error: Error) => setState({ status: "error", message: error.message }));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    if (isStaticPrototype) return;
    request<AccessMonthStatDto[]>("/api/admin/access/stats")
      .then((months) => {
        setStats(months);
        setStatsError(null);
      })
      .catch((error: Error) => setStatsError(error.message));
  }, []);

  // Из уведомления: ?filter=request – заявки, ?filter=expiring – скоро закончится.
  useEffect(() => {
    const fromLink = new URLSearchParams(window.location.search).get("filter");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (filters.some((item) => item.id === fromLink)) setFilter(fromLink as Filter);
  }, []);

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const contact = newContact.trim().toLowerCase();
    // Окончательно почту и ник проверяет сервер, когда открывает карточку.
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
    const isTelegram = /^@?[a-z0-9_]{5,32}$/.test(contact);
    if (!isEmail && !isTelegram) return setAddError("Введите почту или ник в Telegram");
    setAddError(null);
    setNewContact("");
    setOpenContact(contact);
  }

  if (openContact) {
    return <AccessCard contact={openContact} onBack={() => setOpenContact(null)} onChanged={load} />;
  }

  if (showStats) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <button
          type="button"
          onClick={() => setShowStats(false)}
          className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground"
        >
          <ArrowLeft className="size-4" />
          Матэтисы
        </button>
        <h1 className="text-2xl font-semibold">Статистика</h1>
        {statsError && (
          <p role="alert" className="text-sm text-destructive">
            {statsError}
          </p>
        )}
        {!statsError && stats.length === 0 && <p className="text-sm text-muted-foreground">Загружаем…</p>}
        {stats.length > 0 && <AccessStats months={stats} />}
      </div>
    );
  }

  const items = state.status === "ready" ? state.items : [];
  const query = search.trim().toLowerCase();
  const visible = items
    .filter(filters.find((item) => item.id === filter)!.match)
    .filter((item) => !query || item.contact.includes(query) || item.name?.toLowerCase().includes(query));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Матэтисы</h1>
        <button
          type="button"
          aria-label="Статистика"
          onClick={() => setShowStats(true)}
          className="grid size-11 place-items-center rounded-lg text-primary"
        >
          <ChartColumn className="size-5" />
        </button>
      </div>

      <form className="flex gap-2" onSubmit={add} noValidate>
        <Input
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          aria-label="Почта или ник в Telegram нового участника"
          placeholder="почта или @ник в Telegram"
          className="h-11 flex-1"
          value={newContact}
          onChange={(event) => setNewContact(event.target.value)}
        />
        <Button type="submit" className="h-11 px-4">
          Добавить
        </Button>
      </form>
      {addError && (
        <p role="alert" className="-mt-3 text-sm text-destructive">
          {addError}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {filters.map((item) => {
          const count = items.filter(item.match).length;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                "min-h-9 rounded-full border px-3 text-sm",
                filter === item.id ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground",
              )}
            >
              {item.label}
              {item.id !== "all" && count > 0 && ` ${count}`}
            </button>
          );
        })}
      </div>

      <Input
        type="search"
        aria-label="Поиск по почте или имени"
        placeholder="Поиск по почте или имени"
        className="h-11"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <section className="rounded-2xl border bg-background">
        {state.status === "loading" && <p className="p-4 text-sm text-muted-foreground">Загружаем…</p>}
        {state.status === "error" && (
          <p role="alert" className="p-4 text-sm text-destructive">
            {state.message}
          </p>
        )}
        {state.status === "ready" && visible.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">Никого нет.</p>
        )}
        <ul className="divide-y">
          {visible.map((item) => (
            <li key={item.contact}>
              <button
                type="button"
                onClick={() => setOpenContact(item.contact)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/50"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.name || item.contact}</span>
                  <PersonListSubtitle item={item} />
                </span>
                <StatusBadge status={item.status} />
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <details className="rounded-2xl border bg-background p-4">
        <summary className="cursor-pointer font-medium">Контакт и цены</summary>
        <div className="pt-4">
          <AccessSettingsForm />
        </div>
      </details>
      <PushToggle />
    </div>
  );
}

function PersonListSubtitle({ item }: { item: AccessListItemDto }) {
  const type = item.typeId ? getPersonType(item.typeId) : undefined;
  if (!type && !item.name) return null;
  return (
    <span className="block truncate text-xs text-muted-foreground">
      {type ? numberedTypeName(type) : item.contact}
    </span>
  );
}
