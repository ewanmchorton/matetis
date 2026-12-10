"use client";

import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { formatDay, formatEuro, type AccessCardDto, type PreferredChannel } from "@/entities/access";
import { request } from "@/shared/api/request";
import { isStaff } from "@/shared/auth/roles";
import { APP_NAME } from "@/shared/config/brand";
import { isStaticPrototype } from "@/shared/config/env";
import { previewAccessCard } from "@/shared/demo/admin-preview";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

import { PersonInfo } from "./person-info";
import { statusView } from "./status-badge";
import { TeamBlock } from "./team-block";

type Term = "1" | "3" | "12" | "until";

const otherTerms: { term: Term; label: string }[] = [
  { term: "3", label: "3 мес" },
  { term: "12", label: "12 мес" },
  { term: "until", label: "до даты" },
];

function reachFields(card: AccessCardDto | null) {
  return {
    preferred: card?.reach.preferred ?? "telegram",
    nick: card?.reach.telegram ? `@${card.reach.telegram}` : "",
    phone: card?.reach.phone ?? "",
  };
}

/** Одна строка вместо открытых полей: куда писать и что уже записано. */
function reachSummary(preferred: PreferredChannel, nick: string, phone: string) {
  const channel = preferred === "viber" ? "Viber" : "Telegram";
  const saved = [nick.trim(), phone.trim()].filter(Boolean);
  const username = nick.trim().replace(/^@/, "");
  const number = phone.replace(/[\s()-]/g, "");
  const canWrite =
    preferred === "telegram" ? /^[a-zA-Z0-9_]{5,32}$/.test(username) : /^\+\d{7,15}$/.test(number);
  if (saved.length === 0) return { text: "Контакт не указан", canWrite: false };
  const details = saved.join(" · ");
  return {
    text: canWrite ? `Написать в ${channel} · ${details}` : `${channel} · ${details}`,
    canWrite,
  };
}

/** Текст для чата, когда срок подходит или уже закончился. */
function renewalText(card: AccessCardDto): string | null {
  const { status } = card;
  if (status.kind !== "active" && status.kind !== "expired") return null;
  if (status.kind === "active" && !status.expiring) return null;
  const when =
    status.kind === "expired"
      ? `закончился ${formatDay(status.endedAt)}`
      : `заканчивается ${formatDay(status.until)}`;
  const month = card.suggestedAmounts["1"];
  const three = card.suggestedAmounts["3"];
  const price =
    month != null && three != null
      ? ` Продление: ${formatEuro(month)} в месяц или ${formatEuro(three)} за 3 месяца.`
      : month != null
        ? ` Продление: ${formatEuro(month)} в месяц.`
        : "";
  return `Здравствуйте! Доступ к программе ${APP_NAME} ${when}.${price}`;
}

/** Карточка Матэтиса: доступ и оплаты, тип и стихии, роль в команде. */
/** contact – почта или ник в Telegram, как ввёл администратор или как пришло в списке. */
export function AccessCard({ contact, onBack, onChanged }: { contact: string; onBack: () => void; onChanged: () => void }) {
  const preview = isStaticPrototype ? previewAccessCard(contact) : null;
  const [card, setCard] = useState<AccessCardDto | null>(preview);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const start = reachFields(preview);
  const [term, setTerm] = useState<Term>("1");
  const [startsOn, setStartsOn] = useState("");
  const [until, setUntil] = useState("");
  const [preferred, setPreferred] = useState<PreferredChannel>(start.preferred);
  const [nick, setNick] = useState(start.nick);
  const [phone, setPhone] = useState(start.phone);
  const [editingReach, setEditingReach] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    if (isStaticPrototype) return;
    request<AccessCardDto>("/api/admin/access/person", { method: "POST", body: JSON.stringify({ contact }) })
      .then((loaded) => {
        setCard(loaded);
        const fields = reachFields(loaded);
        setPreferred(fields.preferred);
        setNick(fields.nick);
        setPhone(fields.phone);
      })
      .catch((loadError: Error) => setError(loadError.message));
  }, [contact]);

  useEffect(load, [load]);

  async function act(path: string, body: Record<string, unknown>) {
    setPending(true);
    setError(null);
    try {
      const updated = await request<AccessCardDto>(path, { method: "POST", body: JSON.stringify({ contact, ...body }) });
      setCard(updated);
      setTerm("1");
      setUntil("");
      setStartsOn("");
      onChanged();
    } catch (actError) {
      setError((actError as Error).message);
    } finally {
      setPending(false);
    }
  }

  function openMonths(months: 1 | 3 | 12) {
    void act("/api/admin/access/periods", { months, startsOn: startsOn || undefined });
  }

  function openUntil() {
    if (!until) return setError("Укажите дату окончания");
    void act("/api/admin/access/periods", { until: new Date(`${until}T23:59:59`).toISOString(), startsOn: startsOn || undefined });
  }

  function close() {
    if (!window.confirm(`Закрыть доступ для ${card?.contact ?? contact}? История оплат останется.`)) return;
    void act("/api/admin/access/close", {});
  }

  async function removeContact(deleteProfile: boolean) {
    if (!card) return;
    const label = card.name ? `${card.name} (${card.contact})` : card.contact;
    const confirmation = deleteProfile
      ? `Удалить профиль ${label}? Доступ, история оплат, тест, прогресс и журнал будут удалены безвозвратно.`
      : `Скрыть ${card.contact} из списка «Матэтисы»? Учётная запись сохранится.`;
    if (!window.confirm(confirmation)) return;
    setPending(true);
    setError(null);
    try {
      await request("/api/admin/access/person", {
        method: "DELETE",
        body: JSON.stringify(deleteProfile ? { action: "delete-profile", contact: card.contact, userId: card.userId } : { contact: card.contact }),
      });
      onChanged();
      onBack();
    } catch (removeError) {
      setError((removeError as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function saveReach() {
    setError(null);
    setCopied(false);
    if (isStaticPrototype && card) {
      const telegram = nick.trim().replace(/^@/, "").toLowerCase();
      setCard({ ...card, reach: { telegram: telegram || null, phone: phone.trim() || null, preferred } });
      setEditingReach(false);
      return;
    }
    setPending(true);
    try {
      const updated = await request<AccessCardDto>("/api/admin/access/reach", {
        method: "POST",
        body: JSON.stringify({ contact, telegram: nick, phone, preferred }),
      });
      setCard(updated);
      const fields = reachFields(updated);
      setPreferred(fields.preferred);
      setNick(fields.nick);
      setPhone(fields.phone);
      setEditingReach(false);
    } catch (saveError) {
      setError((saveError as Error).message);
    } finally {
      setPending(false);
    }
  }

  function applyReach(next: AccessCardDto | null) {
    const fields = reachFields(next);
    setPreferred(fields.preferred);
    setNick(fields.nick);
    setPhone(fields.phone);
  }

  function openReach() {
    applyReach(card);
    setError(null);
    setCopied(false);
    setEditingReach(true);
  }

  function closeReach() {
    applyReach(card);
    setError(null);
    setCopied(false);
    setEditingReach(false);
  }

  function writeToPerson() {
    if (!card) return;
    setError(null);
    setCopied(false);
    const text = renewalText(card);
    if (preferred === "telegram") {
      const username = nick.trim().replace(/^@/, "");
      if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) {
        setError(username ? "Ник в Telegram – латинские буквы, цифры и _, от 5 символов" : "Укажите ник в Telegram");
        return;
      }
      const href = `https://t.me/${username}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    const number = phone.replace(/[\s()-]/g, "");
    if (!/^\+\d{7,15}$/.test(number)) {
      setError(number ? "Телефон – в формате +375291234567" : "Укажите телефон");
      return;
    }
    if (text) {
      navigator.clipboard
        ?.writeText(text)
        .then(() => setCopied(true))
        .catch(() => {});
    }
    window.location.href = `viber://chat?number=${encodeURIComponent(number)}`;
  }

  const status = card?.status;
  const tone = status ? statusView(status).className : "";
  const summary = reachSummary(preferred, nick, phone);

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <button type="button" onClick={onBack} className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
        <ArrowLeft className="size-4" />
        Матэтисы
      </button>

      <div>
        <h1 className="text-xl font-semibold">{card?.name || card?.contact || contact}</h1>
        {card?.name && <p className="text-sm text-muted-foreground">{card.contact}</p>}
        {card && !card.userId && <p className="text-sm text-muted-foreground">Ещё не зарегистрировался</p>}
      </div>

      {!card && !error && <p className="text-sm text-muted-foreground">Загружаем…</p>}

      {card && status && (
        <>
          <div className={cn("rounded-xl p-4", tone)}>
            {status.kind === "active" && (
              <>
                <p className="text-xs">Доступ до</p>
                <p className="text-lg font-semibold">
                  {formatDay(status.until)}
                  {status.expiring && ` · ${statusView(status).label}`}
                </p>
              </>
            )}
            {status.kind === "scheduled" && (
              <>
                <p className="text-xs">Доступ откроется</p>
                <p className="text-lg font-semibold">{formatDay(status.startsAt, "Europe/Minsk")}</p>
              </>
            )}
            {status.kind === "expired" && (
              <>
                <p className="text-xs">Доступ закончился</p>
                <p className="text-lg font-semibold">{formatDay(status.endedAt)}</p>
              </>
            )}
            {(status.kind === "request" || status.kind === "none" || status.kind === "staff") && (
              <p className="text-lg font-semibold first-letter:uppercase">{statusView(status).label}</p>
            )}
          </div>

          {!editingReach && (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className={cn(
                  "min-h-11 min-w-0 truncate text-left text-sm",
                  summary.canWrite ? "text-primary" : "text-muted-foreground",
                )}
                onClick={summary.canWrite ? writeToPerson : openReach}
              >
                {summary.text}
              </button>
              <button type="button" className="min-h-11 shrink-0 text-sm text-muted-foreground" onClick={openReach}>
                Редактировать
              </button>
            </div>
          )}
          {copied && !editingReach && (
            <p className="text-sm text-muted-foreground">Текст сообщения скопирован – вставьте его в чат</p>
          )}

          {editingReach && (
            <div className="space-y-3">
              <div className="flex gap-2">
                {(
                  [
                    ["telegram", "Telegram"],
                    ["viber", "Viber"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={preferred === id}
                    onClick={() => setPreferred(id)}
                    className={cn(
                      "min-h-11 flex-1 rounded-full border text-sm",
                      preferred === id ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reach-nick">Ник в Telegram</Label>
                <Input id="reach-nick" value={nick} placeholder="@ник" onChange={(event) => setNick(event.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reach-phone">Телефон</Label>
                <Input
                  id="reach-phone"
                  inputMode="tel"
                  value={phone}
                  placeholder="+375291234567"
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>
              <div className="flex items-center justify-end gap-3">
                <button type="button" className="min-h-11 text-sm text-muted-foreground" onClick={closeReach}>
                  Отмена
                </button>
                <Button variant="secondary" size="sm" disabled={pending} onClick={() => void saveReach()}>
                  Сохранить
                </Button>
              </div>
            </div>
          )}

          {status.kind !== "scheduled" && (
            <div className="space-y-3">
              {!isStaff(card.role) && (
                <div className="space-y-1.5">
                  <Label htmlFor="access-start">Открыть с</Label>
                  <Input id="access-start" type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
                  <p className="text-xs text-muted-foreground">{status.kind === "active" ? "Пустая дата – продлить с конца текущего доступа." : "Пустая дата – открыть сразу."}</p>
                </div>
              )}
              {term === "until" ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="access-until">Доступ до</Label>
                    <Input id="access-until" type="date" value={until} onChange={(event) => setUntil(event.target.value)} />
                  </div>
                  <Button className="h-12 w-full text-base" disabled={pending} onClick={openUntil}>
                    {status.kind === "request" || status.kind === "none" ? "Одобрить до даты" : "Продлить до даты"}
                  </Button>
                </>
              ) : (
                <Button className="h-12 w-full text-base" disabled={pending} onClick={() => openMonths(1)}>
                  {status.kind === "request" || status.kind === "none" ? "Одобрить на 1 месяц" : "+1 месяц"}
                </Button>
              )}
              <p className="text-center text-sm text-muted-foreground">
                Другой срок:{" "}
                {(term === "until"
                  ? [
                      { term: "1" as Term, label: "1 мес" },
                      { term: "3" as Term, label: "3 мес" },
                      { term: "12" as Term, label: "12 мес" },
                    ]
                  : otherTerms
                ).map((item, index) => (
                  <span key={item.term}>
                    {index > 0 && " · "}
                    <button
                      type="button"
                      className="min-h-11 text-primary underline-offset-4 hover:underline"
                      disabled={pending}
                      onClick={() => {
                        setError(null);
                        if (item.term === "until") {
                          setTerm("until");
                          return;
                        }
                        openMonths(item.term === "1" ? 1 : item.term === "3" ? 3 : 12);
                      }}
                    >
                      {item.label}
                    </button>
                  </span>
                ))}
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {card.periods.length > 0 && (
            <div className="space-y-2 border-t pt-4 text-sm">
              <p className="text-muted-foreground">История</p>
              <ul className="space-y-1.5">
                {card.periods.map((period) => (
                  <li key={`${period.startsAt}-${period.createdAt}`} className="flex justify-between gap-3">
                    <span>
                      {formatDay(period.startsAt)} – {formatDay(period.endsAt)}
                    </span>
                    {period.amountCents !== null && (
                      <span className="text-muted-foreground">{formatEuro(period.amountCents)}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(status.kind === "active" || status.kind === "scheduled") && (
            <Button variant="ghost" className="w-full text-destructive" disabled={pending} onClick={close}>
              {status.kind === "scheduled" ? "Отменить запланированный доступ" : "Закрыть доступ"}
            </Button>
          )}

          {card.userId && !isStaticPrototype && (
            <Button variant="ghost" className="w-full text-destructive" disabled={pending} onClick={() => removeContact(true)}>
              Удалить профиль
            </Button>
          )}

          {card.userId && <PersonInfo userId={card.userId} />}
          <TeamBlock
            contact={card.contact}
            userId={card.userId}
            loginEmail={card.loginEmail}
            role={card.role ?? "user"}
            onChanged={() => {
              load();
              onChanged();
            }}
          />
          {!isStaticPrototype && card.periods.length === 0 && (
            <Button variant="ghost" className="w-full text-destructive" disabled={pending} onClick={() => removeContact(false)}>
              Скрыть контакт
            </Button>
          )}
        </>
      )}
      {!card && error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
