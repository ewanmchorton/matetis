// Уведомления на телефон (web-push). Раздел «Доступ по подписке» в docs/data-model.md.
import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgTable, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * Устройство, на которое разрешили уведомления. Одно на приложение на телефоне.
 * person – главное приложение (фраза дня и напоминания о практиках).
 * admin – «МАТЭТИС Админ» (заявки и сводка о доступах).
 */
export const pushSubscription = pgTable(
  "push_subscription",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Какое приложение на телефоне примет уведомление. */
    audience: text("audience").notNull().default("person"),
    /** Адрес службы уведомлений браузера (Apple, Google, Mozilla). */
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("push_subscription_user_idx").on(table.userId),
    check("push_subscription_audience", sql`${table.audience} in ('person', 'admin')`),
  ],
);

/** Журнал за семь суток. Одна попытка на адрес, включая уже отозванные подписки. */
export const pushAttempt = pgTable(
  "push_attempt",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    // Снимок номера подписки на момент отправки без её адреса и ключей.
    subscriptionId: uuid("subscription_id").notNull(),
    topic: text("topic").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    providerResult: text("provider_result"),
    providerAt: timestamp("provider_at", { withTimezone: true }),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    displayAt: timestamp("display_at", { withTimezone: true }),
    displayAccepted: boolean("display_accepted"),
    listed: boolean("listed"),
  },
  (table) => [
    index("push_attempt_created_idx").on(table.createdAt),
    check("push_attempt_topic", sql`${table.topic} in ('morning', 'evening', 'phrase')`),
    check("push_attempt_result", sql`${table.providerResult} in ('sent', 'gone', 'skipped', 'failed')`),
  ],
);

/** Тексты для двух независимых списков в «Практики → Уведомления». */
export const practiceReminderText = pgTable(
  "practice_reminder_text",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    part: text("part").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("practice_reminder_text_unique").on(table.part, table.text),
    check("practice_reminder_text_part", sql`${table.part} in ('morning', 'evening')`),
  ],
);

/**
 * Напоминание о практике уже ушло в этот день.
 * Одна строка на человека, день и часть дня – утром и вечером не придёт дважды.
 */
export const practiceReminderDelivery = pgTable(
  "practice_reminder_delivery",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** День по часовому поясу телефона человека. */
    day: date("day").notNull(),
    /** morning – практика дня в час «с», evening – вечернее размышление. */
    part: text("part").notNull(),
    /** У старых, стандартных и удалённых текстов остаётся только отметка отправки. */
    textId: uuid("text_id").references(() => practiceReminderText.id, { onDelete: "set null" }),
    round: integer("round").notNull().default(1),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.day, table.part] }),
    check("practice_reminder_delivery_part", sql`${table.part} in ('morning', 'evening')`),
  ],
);

/**
 * Кто уже был в ежедневной сводке «доступ скоро закончится».
 * Один раз на каждый срок доступа: продлили – дата окончания новая, человек попадёт в сводку снова.
 */
export const accessExpiryReminder = pgTable(
  "access_expiry_reminder",
  {
    /** Почта или ник в Telegram, как в access_period.contact. */
    contact: text("contact").notNull(),
    /** До какого момента был доступ, когда о нём напомнили. */
    accessUntil: timestamp("access_until", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.contact, table.accessUntil] }), index("access_expiry_reminder_sent_idx").on(table.sentAt)],
);
