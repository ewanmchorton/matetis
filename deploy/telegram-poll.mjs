// Сервер сам забирает сообщения бота. Telegram часто не может открыть сайт снаружи,
// поэтому доставка на адрес webhook обрывается и бот молчит.
// Сообщение отдаётся в тот же обработчик: /app/api/telegram/webhook.
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = process.env.TELEGRAM_APP_URL ?? "http://app:3000/app";

if (!token || !secret) {
  console.error("Бот: не задан токен или секрет, слушатель не запущен");
  process.exit(0);
}

async function bot(method, body = {}) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(40_000),
  });
  const data = await response.json();
  if (!data.ok) throw new Error(`Telegram ${method}: ${data.description ?? response.status}`);
  return data.result;
}

await bot("deleteWebhook");
console.log("Бот слушает сообщения");

let offset = 0;
for (;;) {
  try {
    const updates = await bot("getUpdates", { offset, timeout: 25, allowed_updates: ["message"] });
    for (const update of updates) {
      const response = await fetch(`${appUrl}/api/telegram/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
        body: JSON.stringify(update),
      });
      if (!response.ok) throw new Error(`Приложение ответило ${response.status} на сообщение ${update.update_id}`);
      offset = update.update_id + 1;
      console.log(`Сообщение ${update.update_id} передано`);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}
