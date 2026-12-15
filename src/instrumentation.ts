// Запускается один раз при старте сервера Next.js.
// Таймеры: ежедневная сводка администратору «доступ скоро закончится» (10:00 по Минску)
// фразы дня и напоминания о практиках – в главное приложение.

/** Как часто проверять, не пора ли отправить сводку. Сама сводка уходит не чаще раза в сутки. */
const DIGEST_CHECK_MS = 10 * 60 * 1000;

/** Как часто проверять, не пора ли кому-то отправить фразу дня. Фраза придёт с опозданием не больше этого. */
const PHRASE_CHECK_MS = 5 * 60 * 1000;

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Во время сборки и в прототипе для GitHub Pages сервера с базой нет.
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.NEXT_PUBLIC_STATIC_PROTOTYPE === "true") return;

  // На сервере база обновляется сама при запуске новой версии. Не получилось – приложение не стартует.
  if (process.env.MIGRATE_ON_START === "true") {
    const { applyMigrationsOrExit } = await import("@/shared/db/migrate.server");
    await applyMigrationsOrExit();
  }

  const { sendScheduledOpenings } = await import("@/entities/access/api/access-opened.server");
  const checkOpenings = () =>
    sendScheduledOpenings().catch(() => console.error("Ошибка проверки запланированных открытий доступа"));
  // 03:00 в Минске – полночь UTC. При перезапуске также догоняем пропущенную отправку.
  function scheduleAccessMessages() {
    const now = new Date();
    const next = new Date(now);
    next.setUTCHours(0, 0, 0, 0);
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
    setTimeout(() => {
      scheduleAccessMessages();
      void checkOpenings();
    }, next.getTime() - now.getTime()).unref();
  }
  scheduleAccessMessages();
  void checkOpenings();

  const { sendExpiringDigest } = await import("@/entities/access/server");
  const check = () =>
    sendExpiringDigest().catch((error: unknown) => console.error("Сводка о доступах не отправлена", error));
  setInterval(check, DIGEST_CHECK_MS).unref();
  void check();

  const { sendDailyPhrases } = await import("@/entities/daily-phrase/server");
  const { sendPracticeReminders } = await import("@/entities/person-settings/server");
  const { nextReminderDelay } = await import("@/entities/person-settings/model/reminder-time");
  const { prunePushAttempts } = await import("@/shared/push/attempts.server");
  const cleanHistory = () =>
    prunePushAttempts().catch(() => console.error("Не удалось очистить журнал уведомлений"));
  setInterval(cleanHistory, PHRASE_CHECK_MS).unref();
  void cleanHistory();
  const sendPhrases = () =>
    sendDailyPhrases().catch((error: unknown) => console.error("Фразы дня не отправлены", error));
  // Первая проверка сразу, следующие в :00, :05 и далее независимо от минуты запуска.
  async function sendReminders() {
    try {
      await sendPracticeReminders();
    } catch (error) {
      console.error("Напоминания о практиках не отправлены", error);
    } finally {
      setTimeout(sendReminders, nextReminderDelay(Date.now())).unref();
    }
  }
  setInterval(sendPhrases, PHRASE_CHECK_MS).unref();
  void sendPhrases();
  void sendReminders();
}
