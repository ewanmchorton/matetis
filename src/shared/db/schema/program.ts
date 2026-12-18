// Программа: практики, послания навигатора и прогресс человека. Разделы 3а и 4 в docs/data-model.md.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { user } from "./auth";

/**
 * Ежедневная практика – каждый день.
 * Еженедельная и осознание – на стихию: по умолчанию один вариант на всю стихию.
 * Сколько недель его показывать задаётся в админке (пусто – на всю стихию).
 * Отметка еженедельной по-прежнему одна в неделю.
 */
export const practiceFrequency = pgEnum("practice_frequency", ["daily", "weekly", "awareness"]);
/** Пара медитаций: «first» потом сменяет «second». Вместе их нет. */
export const practiceAlternation = pgEnum("practice_alternation", ["first", "second"]);
/** Где стоит ежедневная практика на экране программы. */
export const practiceDaypart = pgEnum("practice_daypart", ["morning", "evening"]);

/** Практика программы. Заполняет контент-менеджер или админ. */
export const practice = pgTable(
  "practice",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    frequency: practiceFrequency("frequency").notNull(),
    /** Утро или вечер – только у ежедневной. */
    daypart: practiceDaypart("daypart"),
    /** Место в своём списке, по возрастанию. */
    position: smallint("position").notNull(),
    body: text("body").notNull().default(""),
    /** Аудио на диске сервера: путь к файлу. */
    audioPath: text("audio_path"),
    /** Видео – ссылка на YouTube. */
    videoUrl: text("video_url"),
    /** С какого дня программы появляется у нового человека. */
    opensOnDay: smallint("opens_on_day").notNull().default(1),
    /**
     * Сколько недель показывать один вариант, потом следующий, по кругу.
     * Пусто – один вариант на всю стихию. У варианта может быть своё число.
     */
    spanWeeks: smallint("span_weeks"),
    /** Раньше: новый вариант каждую неделю. Не используется, длительность – spanWeeks. */
    newEachWeek: boolean("new_each_week").notNull().default(false),
    /** «first» / «second» – одна пара: вторая сменяет первую. Пусто – практика сама по себе. */
    alternation: practiceAlternation("alternation"),
    /** Можно проходить вместе с другом. Админ снимает для отдельных практик. */
    allowTogether: boolean("allow_together").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "practice_daypart_only_daily",
      sql`(${table.frequency} = 'daily') = (${table.daypart} is not null)`,
    ),
    check("practice_opens_on_day", sql`${table.opensOnDay} >= 1`),
    check("practice_span_weeks", sql`${table.spanWeeks} is null or ${table.spanWeeks} >= 1`),
  ],
);

/**
 * Вариант практики: свой текст, аудио или видео для типа, слабой стихии или стихии года.
 * Если у практики есть варианты, человек видит подходящий ему; не подошёл ни один – практики у него нет.
 * Без вариантов – текст самой практики, для всех.
 */
export const practiceVariant = pgTable(
  "practice_variant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    practiceId: uuid("practice_id")
      .notNull()
      .references(() => practice.id, { onDelete: "cascade" }),
    /** Порядок вариантов: по нему они идут неделя за неделей. */
    position: smallint("position").notNull(),
    /** Как практика называется у человека. Пусто – остаётся название раздела. */
    title: text("title"),
    body: text("body").notNull().default(""),
    audioPath: text("audio_path"),
    videoUrl: text("video_url"),
    /** Для какой слабой стихии человека. Пусто – для любой. */
    weakElement: text("weak_element"),
    /** На какую стихию года. Пусто – на любую. */
    seasonElement: text("season_element"),
    /** Свои недели этого варианта. Пусто – как у практики. */
    spanWeeks: smallint("span_weeks"),
  },
  (table) => [
    index("practice_variant_practice_idx").on(table.practiceId),
    check("practice_variant_span_weeks", sql`${table.spanWeeks} is null or ${table.spanWeeks} >= 1`),
    check("practice_variant_weak_element", sql`${table.weakElement} in ('wood', 'fire', 'earth', 'metal', 'water')`),
    check(
      "practice_variant_season_element",
      sql`${table.seasonElement} in ('wood', 'fire', 'earth', 'metal', 'water')`,
    ),
  ],
);

/** Каким типам подходит вариант (t1–t12). Ни одного – всем. */
export const practiceVariantType = pgTable(
  "practice_variant_type",
  {
    variantId: uuid("variant_id")
      .notNull()
      .references(() => practiceVariant.id, { onDelete: "cascade" }),
    typeId: text("type_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.variantId, table.typeId] })],
);

/**
 * Послание Мастера для навигатора дня на неделю: три части по два дня, на 7-й день – полностью,
 * с заголовком, автором, датой, вступлением и завершением.
 */
export const navigatorMessage = pgTable("navigator_message", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  masterName: text("master_name").notNull(),
  /** Дата послания, например 4 июля 2006 года. */
  givenOn: date("given_on").notNull(),
  intro: text("intro").notNull(),
  closing: text("closing").notNull(),
  /** Порядок, в котором послания приходят. */
  position: smallint("position").notNull(),
  /** Задание 7-го дня, когда читают послание полностью. Пусто – без задания. */
  day7Task: text("day7_task"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Часть послания (1–3) и её два задания: на первый и второй день части.
 * Пока задания второго дня нет, во второй день повторяется задание первого.
 */
export const navigatorPart = pgTable(
  "navigator_part",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => navigatorMessage.id, { onDelete: "cascade" }),
    part: smallint("part").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    firstDayTask: text("first_day_task"),
    secondDayTask: text("second_day_task"),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.part] }),
    check("navigator_part_number", sql`${table.part} between 1 and 3`),
  ],
);

/** Каким типам подходит послание (t1–t12, src/entities/person-type). */
export const navigatorMessageType = pgTable(
  "navigator_message_type",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => navigatorMessage.id, { onDelete: "cascade" }),
    typeId: text("type_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.typeId] })],
);

/** Старт программы и дата перехода со старого календарного расписания. */
export const programStart = pgTable("program_start", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  startedOn: date("started_on").notNull(),
  trackingFrom: date("tracking_from"),
});

export const programVisit = pgTable("program_visit", {
  userId: text("user_id").notNull().references(() => programStart.userId, { onDelete: "cascade" }),
  day: date("day").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.day] })]);

/** Отметка выполнения практики. Одна в день; у еженедельной – одна в неделю, это проверяет сервер. */
export const practiceMark = pgTable(
  "practice_mark",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    practiceId: uuid("practice_id")
      .notNull()
      .references(() => practice.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.practiceId, table.day] }),
    index("practice_mark_user_day_idx").on(table.userId, table.day),
  ],
);

/** «Прочитано» на экране навигатора: какое послание и в какой день. */
export const navigatorRead = pgTable("navigator_read", {
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  day: date("day").notNull(),
  messageId: uuid("message_id").references(() => navigatorMessage.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.day] })]);

/** Заметка для себя к практике в этот день («Мышление по навигатору»). Видит только сам человек. */
export const practiceNote = pgTable(
  "practice_note",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    practiceId: uuid("practice_id")
      .notNull()
      .references(() => practice.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    text: text("text").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.practiceId, table.day] })],
);

/** Показ приветствия. После первого закрытия до запуска разрешён один повтор. */
export const welcomeVideoSeen = pgTable("welcome_video_seen", {
  replayPending: boolean("replay_pending").notNull().default(false),
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Человек посмотрел видео по стихии в этот её период: стихия и год, в котором период начался. */
export const elementVideoSeen = pgTable(
  "element_video_seen",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    element: text("element").notNull(),
    seasonYear: smallint("season_year").notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.element, table.seasonYear] })],
);

/**
 * Какое состояние спутника человек уже видел в этот период стихии: экран превращения или новой стихии
 * больше не повторяется. Само состояние не хранится – оно считается из отметок.
 */
export const companionSeen = pgTable(
  "companion_seen",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    element: text("element").notNull(),
    /** Год, в котором начался период стихии. */
    seasonYear: smallint("season_year").notNull(),
    stage: smallint("stage").notNull(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.element, table.seasonYear] }),
    check("companion_seen_stage", sql`${table.stage} between 1 and 6`),
  ],
);

/** Тексты экранов спутника, изменённые в админке. Первый экран – «Новая стихия». */
export const companionText = pgTable(
  "companion_text",
  {
    element: text("element").notNull(),
    stage: smallint("stage").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.element, table.stage] }),
    check("companion_text_element", sql`${table.element} in ('wood', 'fire', 'earth', 'metal', 'water')`),
    check("companion_text_stage", sql`${table.stage} between 1 and 6`),
  ],
);

/**
 * Видео раздела «Библиотека»: приветственное (welcome) и по каждой стихии (wood, fire, earth, metal, water).
 * Ссылка на YouTube и текст под видео.
 */
export const programVideo = pgTable(
  "program_video",
  {
    slot: text("slot").primaryKey(),
    libraryPosition: smallint("library_position"),
    videoUrl: text("video_url"),
    body: text("body").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("program_video_slot", sql`${table.slot} in ('welcome', 'wood', 'fire', 'earth', 'metal', 'water')`)],
);

/** Общее задание и версия для защиты от одновременного редактирования. */
export const strengthPlan = pgTable("strength_plan", {
  practiceId: uuid("practice_id").primaryKey().references(() => practice.id, { onDelete: "cascade" }),
  instructions: text("instructions").notNull(),
  revision: uuid("revision").notNull().defaultRandom(),
});

export const strengthMeditation = pgTable("strength_meditation", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull().references(() => strengthPlan.practiceId, { onDelete: "cascade" }),
  position: smallint("position").notNull(),
  weeks: smallint("weeks").notNull(),
}, (table) => [
  unique("strength_meditation_position").on(table.practiceId, table.position),
  check("strength_meditation_weeks", sql`${table.weeks} between 1 and 4`),
]);

export const strengthQuality = pgTable("strength_quality", {
  meditationId: uuid("meditation_id").notNull().references(() => strengthMeditation.id, { onDelete: "cascade" }),
  typeId: text("type_id").notNull(),
  quality: text("quality").notNull(),
}, (table) => [primaryKey({ columns: [table.meditationId, table.typeId] })]);

export const strengthExcerpt = pgTable("strength_excerpt", {
  meditationId: uuid("meditation_id").notNull().references(() => strengthMeditation.id, { onDelete: "cascade" }),
  week: smallint("week").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
}, (table) => [
  primaryKey({ columns: [table.meditationId, table.week] }),
  check("strength_excerpt_week", sql`${table.week} between 1 and 4`),
]);
