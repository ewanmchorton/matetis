// Назначает роль сотрудника существующему человеку.
// Запуск: pnpm admin:promote <email> – администратор,
//         pnpm admin:promote <email> content_manager – контент-менеджер.
// Работает только там, где есть доступ к базе (переменная DATABASE_URL).
import pg from "pg";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Файла нет – на сервере DATABASE_URL задаётся в окружении.
}

const email = process.argv[2]?.trim().toLowerCase();
const role = process.argv[3] ?? "admin";
if (!email || (role !== "admin" && role !== "content_manager")) {
  console.error("Укажите почту и, по желанию, роль: pnpm admin:promote <email> [content_manager]");
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL не задан.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  const found = await client.query<{ role: string }>(
    'select role from "user" where email = $1 and telegram_id is null',
    [email],
  );
  if (found.rowCount === 0) {
    console.error(`Служебный аккаунт с почтой ${email} не найден. Нужна отдельная учётная запись по почте.`);
    process.exitCode = 1;
  } else if (found.rows[0].role === role) {
    console.log(`${email} уже ${role}.`);
  } else {
    await client.query(`update "user" set role = $2, updated_at = now() where email = $1 and telegram_id is null`, [email, role]);
    console.log(`${email} теперь ${role}.`);
  }
} finally {
  await client.end();
}
