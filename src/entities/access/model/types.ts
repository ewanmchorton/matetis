// Доступ так, как он приходит с сервера в браузер: даты – строками.
// Серверные типы – в ../api/access.server.ts.

export type AccessStatusDto =
  | { kind: "staff" }
  | { kind: "active"; until: string; daysLeft: number; expiring: boolean }
  | { kind: "scheduled"; startsAt: string }
  | { kind: "expired"; endedAt: string }
  | { kind: "request" }
  | { kind: "none" };

/** Ответ GET /api/access. */
export type MyAccess = {
  owner?: string;
  status: AccessStatusDto;
  /** Почта, @ник или tg:номер в Telegram – для готового сообщения администратору. */
  contact: string | null;
  adminPhone: string;
  adminTelegram: string;
};

export type AccessPeriodDto = {
  startsAt: string;
  endsAt: string;
  /** null – для срока не было цены. */
  amountCents: number | null;
  currency: string;
  method: "manual";
  createdAt: string;
};

/** contact – почта, @ник или tg:номер в Telegram. */
export type AccessListItemDto = { contact: string; name: string | null; status: AccessStatusDto; typeId?: string };

export type PreferredChannel = "telegram" | "viber";

export type PersonReachDto = {
  /** Ник без @. */
  telegram: string | null;
  phone: string | null;
  preferred: PreferredChannel;
};

export type AccessMonthStatDto = {
  /** Год и месяц по Минску, например 2026-11. */
  month: string;
  newcomers: number;
  renewals: number;
};

export type AccessCardDto = AccessListItemDto & {
  userId: string | null;
  role: "user" | "content_manager" | "admin" | null;
  /** Почта для входа в админку. null – учётки нет или человек входил только через Telegram. */
  loginEmail: string | null;
  periods: AccessPeriodDto[];
  suggestedAmounts: Record<"1" | "3" | "12", number | null>;
  reach: PersonReachDto;
};

export function hasAccessNow(status: AccessStatusDto): boolean {
  return status.kind === "staff" || status.kind === "active";
}
