import { appPath } from "@/shared/config/app-path";
import { isStaticPrototype } from "@/shared/config/env";

// Запрос к серверу приложения из браузера. Ошибка содержит понятный текст и код ответа.
export type RequestError = Error & { status?: number };

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (isStaticPrototype && path.startsWith("/api/admin")) {
    throw Object.assign(new Error("На опубликованном сайте правки не сохраняются."), { status: 0 }) as RequestError;
  }
  const payload = init?.body;
  const response = await fetch(appPath(path), {
    cache: "no-store",
    ...init,
    headers: payload instanceof FormData ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "message" in body && typeof body.message === "string"
        ? body.message
        : "Не получилось. Проверьте интернет и попробуйте ещё раз";
    throw Object.assign(new Error(message), { status: response.status }) as RequestError;
  }
  return body as T;
}
