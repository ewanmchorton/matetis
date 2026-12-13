export const reminderContent = {
  morning: { title: "Утренние практики", fallback: "Начните день с внутренней настройки." },
  evening: { title: "Вечерние практики", fallback: "Время для размышления." },
} as const;

export type ReminderPart = keyof typeof reminderContent;
export const REMINDER_MAX_LENGTH = 300;
