// Друзья и настройки человека. Раздел 5 в docs/data-model.md.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

export const friendRequestStatus = pgEnum("friend_request_status", [
  "pending",
  "accepted",
  "declined",
]);

// Запрос в друзья. Дружба – это принятый запрос, отдельной таблицы друзей нет.
// На одну пару людей – одна запись, в каком бы направлении ни шёл запрос.
export const friendRequest = pgTable(
  "friend_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: friendRequestStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (table) => [
    check("friend_request_not_self", sql`${table.fromUserId} <> ${table.toUserId}`),
    uniqueIndex("friend_request_pair_unique").on(
      sql`least(${table.fromUserId}, ${table.toUserId})`,
      sql`greatest(${table.fromUserId}, ${table.toUserId})`,
    ),
    index("friend_request_to_user_idx").on(table.toUserId),
    index("friend_request_from_user_idx").on(table.fromUserId),
  ],
);

// Личная ссылка-приглашение: одна на человека, постоянная. Кто вошёл по ней – сразу друг пригласившего.
// Строка создаётся, когда человек первый раз открывает «Пригласить друга».
export const friendInvite = pgTable("friend_invite", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  code: text("code").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Личные настройки. Видит и меняет только сам человек.
// Строка создаётся при первом изменении, до этого действуют значения по умолчанию.
export const personSettings = pgTable(
  "person_settings",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Больше не используется: события ленты видны друзьям всегда. Колонка осталась от прежней галочки. */
    publishEvents: boolean("publish_events").notNull().default(true),
    autoMatchConsent: boolean("auto_match_consent").notNull().default(true),
    /** Согласие получать фразу дня уведомлением. */
    phraseNotifications: boolean("phrase_notifications").notNull().default(true),
    /** Промежуток, когда может прийти фраза: с какого часа (включительно) и до какого (не включительно). */
    phraseFromHour: smallint("phrase_from_hour").notNull().default(9),
    phraseToHour: smallint("phrase_to_hour").notNull().default(21),
    /** Утром – напоминание о практике дня. В 8:00, либо в час «с», если 8:00 вне промежутка уведомлений. */
    morningReminder: boolean("morning_reminder").notNull().default(true),
    /** Вечером – размышление или медитация. В 20:00, либо в час «до», если 20:00 вне промежутка. По умолчанию выключено. */
    eveningReminder: boolean("evening_reminder").notNull().default(false),
    /** Часовой пояс телефона, например «Europe/Minsk». Пусто – считаем по Минску. */
    timeZone: text("time_zone"),
    /** Когда человек последний раз открыл приложение. Пусто – с этой отметки ещё не заходил. */
    appOpenedAt: timestamp("app_opened_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      "person_settings_phrase_hours",
      sql`${table.phraseFromHour} >= 0 and ${table.phraseToHour} <= 24 and ${table.phraseFromHour} < ${table.phraseToHour}`,
    ),
  ],
);
