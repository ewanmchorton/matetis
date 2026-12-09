// Вход и регистрация (Better Auth). Используется только в серверном коде.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm";

import { contactOf } from "@/shared/auth/contact";
import { isStaff, personRoles } from "@/shared/auth/roles";
import { db } from "@/shared/db";
import * as schema from "@/shared/db/schema";
import { removedMatetisContact, user, verification } from "@/shared/db/schema";
import { APP_NAME } from "@/shared/config/brand";
import { sendEmail } from "@/shared/email/send-email";
import { signInCodeHtml, signInCodeText } from "@/shared/email/sign-in-code-email";

import { isOwner } from "./owners";
import { staffRole } from "./staff-roles";
import { telegramLogin } from "./telegram-plugin";

const DAY_SECONDS = 24 * 60 * 60;
/** Сколько дней без открытия приложения человек остаётся вошедшим. */
export const SESSION_DAYS = 30;
/** Команда (админ и контент-менеджер) заходит реже, например раз в стихию: вход держится дольше. */
export const TEAM_SESSION_DAYS = 100;

/** Сколько минут действует код из письма. */
export const SIGN_IN_CODE_MINUTES = 15;
/** Новый код на ту же почту – не раньше, чем через столько секунд после прошлого. */
export const SIGN_IN_CODE_RESEND_SECONDS = 60;

/** Сколько секунд ещё ждать до нового кода на эту почту. 0 – можно отправлять. */
async function secondsUntilNextCode(email: string): Promise<number> {
  const since = new Date(Date.now() - SIGN_IN_CODE_RESEND_SECONDS * 1000);
  const [last] = await db
    .select({ createdAt: verification.createdAt })
    .from(verification)
    .where(and(eq(verification.identifier, `sign-in-otp-${email}`), gt(verification.createdAt, since)))
    .orderBy(desc(verification.createdAt))
    .limit(1);
  if (!last) return 0;
  return Math.max(1, Math.ceil((last.createdAt.getTime() - since.getTime()) / 1000));
}

function isBlank(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

// При локальном запуске приложение открывают и с телефона в той же Wi-Fi-сети: по имени Mac
// (http://MacBook-Air-Ivan-2.local:4317 – не меняется) или по адресу вида http://192.168.1.6:4317,
// и по 127.0.0.1. Без этого вход оттуда отклоняется.
const localNetworkOrigins =
  process.env.NODE_ENV === "development"
    ? ["http://127.0.0.1:4317", "http://*.local:4317", "http://192.168.*.*:4317", "http://10.*.*.*:4317", "http://172.*.*.*:4317"]
    : [];

/** Админка открывается с admin.<домен>, иначе Android считает её тем же приложением. */
function adminOrigin(): string | null {
  const raw = process.env.BETTER_AUTH_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.hostname === "localhost" || url.hostname.endsWith(".local")) return null;
    const port = url.port ? `:${url.port}` : "";
    return `${url.protocol}//admin.${url.hostname}${port}`;
  } catch {
    return null;
  }
}

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  trustedOrigins: [...localNetworkOrigins, adminOrigin()].filter((origin): origin is string => Boolean(origin)),
  // Люди входят без пароля: код из письма или бот в Telegram. Первый вход создаёт учётную запись.
  // По почте и паролю входят только сотрудники в админку; пароль задаёт администратор
  // (src/entities/staff), самому зарегистрироваться с паролем нельзя.
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8 },
  // Вход сохраняется 30 дней с последнего открытия приложения: кто заходит хотя бы раз в месяц,
  // больше не вводит код. Срок продлевается не чаще раза в сутки.
  session: { expiresIn: SESSION_DAYS * DAY_SECONDS, updateAge: DAY_SECONDS },
  user: {
    additionalFields: {
      // input: false – поле нельзя передать ни при регистрации, ни при изменении профиля.
      // Админа назначают только командой на сервере или запросом в базу.
      role: { type: [...personRoles], required: true, defaultValue: "user", input: false },
      // Ставится сервером при создании учётной записи, см. databaseHooks ниже.
      // required: false – иначе Better Auth требует его ещё до хука. В базе поле обязательное.
      consentedAt: { type: "date", required: false, input: false },
      // Заполняются только при входе через Telegram, см. telegram-plugin.ts.
      telegramId: { type: "string", required: false, input: false },
      telegramUsername: { type: "string", required: false, input: false },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email") {
        const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
        const [person] = await db.select({ role: user.role }).from(user).where(and(eq(user.email, email), isNull(user.telegramId)));
        // Не сотруднику – тот же ответ, что при неверном пароле: не выдаём, есть ли такая почта.
        if (!isStaff(person?.role)) throw new APIError("UNAUTHORIZED", { message: "Неверная почта или пароль" });
      }
      // Better Auth ограничивает запросы с одного устройства. Здесь – ещё и на одну почту:
      // иначе с разных устройств можно засыпать человека письмами и потратить суточный лимит писем.
      if (ctx.path === "/email-otp/send-verification-otp" && ctx.body?.type === "sign-in") {
        const email = typeof ctx.body.email === "string" ? ctx.body.email.toLowerCase() : "";
        const wait = email ? await secondsUntilNextCode(email) : 0;
        if (wait > 0) {
          throw new APIError("TOO_MANY_REQUESTS", { message: `Новый код можно отправить через ${wait} с` });
        }
      }
      if (ctx.path === "/update-user" && ctx.body && "name" in ctx.body && isBlank(ctx.body.name)) {
        throw new APIError("BAD_REQUEST", { message: "Имя не может быть пустым" });
      }
    }),
    // Команда остаётся вошедшей 100 дней с последнего открытия админки (люди – 30 дней).
    // При входе и при каждой проверке входа продлеваем срок, но не чаще раза в сутки.
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email" && ctx.path !== "/get-session") return;
      const current = (ctx.context.newSession ?? ctx.context.returned) as
        | { session?: { token: string; expiresAt: Date | string }; user?: { role?: string } }
        | null
        | undefined;
      if (!current?.session || !current.user || !isStaff(current.user.role)) return;
      const until = Date.now() + TEAM_SESSION_DAYS * DAY_SECONDS * 1000;
      if (new Date(current.session.expiresAt).getTime() > until - DAY_SECONDS * 1000) return;
      const session = await ctx.context.internalAdapter.updateSession(current.session.token, {
        expiresAt: new Date(until),
      });
      if (!session) return;
      await setSessionCookie(ctx, { session, user: current.user as never }, false, {
        maxAge: TEAM_SESSION_DAYS * DAY_SECONDS,
      });
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // Назначенная команда (STAFF_ROLES) получает свою роль при каждом входе.
        // Владелец (OWNER_ADMINS, см. owners.ts) при каждом входе становится администратором.
        before: async (session) => {
          const [person] = await db
            .select({
              email: user.email,
              telegramId: user.telegramId,
              telegramUsername: user.telegramUsername,
              role: user.role,
            })
            .from(user)
            .where(eq(user.id, session.userId));
          if (!person) return;
          // Права команды назначаются только отдельной учётной записи по почте.
          const assigned = isOwner(person) ? "admin" : staffRole(person);
          if (person.telegramId && isStaff(person.role)) {
            await db.update(user).set({ role: "user" }).where(eq(user.id, session.userId));
          }
          if (assigned) {
            await db.update(user).set({ role: assigned }).where(and(eq(user.id, session.userId), ne(user.role, assigned)));
            return;
          }
          // Вход участника возвращает карточку, которую администратор скрыл из списка.
          const contact = person.role === "user" ? contactOf(person) : null;
          if (contact) await db.delete(removedMatetisContact).where(eq(removedMatetisContact.contact, contact));
        },
      },
    },
    user: {
      create: {
        // Роль и время согласия задаёт только сервер, что бы ни пришло в запросе.
        // Согласие человек даёт кнопкой «Получить код»: под ней написано, с чем он соглашается.
        // Имя при первом входе пустое – его спрашивает тест (шаг «Как вас зовут?»).
        before: async (user) => ({
          data: { ...user, name: user.name.trim(), role: "user", consentedAt: new Date() },
        }),
      },
    },
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: SIGN_IN_CODE_MINUTES * 60,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        if (type !== "sign-in") return;
        await sendEmail({
          to: email,
          subject: `Код для входа в ${APP_NAME}: ${otp}`,
          text: signInCodeText(otp, SIGN_IN_CODE_MINUTES),
          html: signInCodeHtml(otp, SIGN_IN_CODE_MINUTES),
        });
      },
    }),
    telegramLogin(),
    // nextCookies – последним: сохраняет вход в cookie для серверных действий Next.js.
    nextCookies(),
  ],
});
