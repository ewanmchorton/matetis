// Проверяем готовый серверный образ: dev-сервер и рендер компонента пропускали ошибку 1.2.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout } from "node:timers/promises";

const origin = "http://127.0.0.1:4398";
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env: {
    ...process.env,
    HOSTNAME: "127.0.0.1",
    PORT: "4398",
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: randomUUID(),
    DATABASE_URL: "postgres://build:build@127.0.0.1/build",
  },
  stdio: "inherit",
});
const stopped = once(server, "exit");
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    assert.equal(server.exitCode, null, "Проверочный сервер завершился");
    if (await fetch(origin + "/app/server-error").then((r) => r.ok).catch(() => false)) break;
    await setTimeout(100);
  }
  const screen = await fetch(origin + "/app/server-error");
  assert.equal(screen.status, 200);
  assert.match(await screen.text(), /Не получилось открыть экран/);

  const card = await fetch(origin + "/app/practice/" + randomUUID(), { redirect: "manual" });
  assert.equal(card.status, 307, "Прямая ссылка на практику без входа должна открыть авторизацию");
  assert.equal(new URL(card.headers.get("location"), origin).pathname, "/app/auth");
} finally {
  server.kill();
  await stopped;
}
