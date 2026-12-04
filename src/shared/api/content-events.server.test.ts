import { afterEach, expect, it, vi } from "vitest";

import { GET as subscribe } from "@/app/api/content-events/route";
import { POST as savePractice } from "@/app/api/admin/practices/route";

import { clearDatabase, createPerson } from "../../../tests/people";

const session = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("@/shared/auth/session", () => ({ getCurrentUser: async () => session.user }));

afterEach(async () => {
  session.user = null;
  await clearDatabase();
});

it("отправляет сигнал всем подключённым экранам после успешной записи", async () => {
  session.user = { id: await createPerson("Мария", "content_manager") };
  const controllers = [new AbortController(), new AbortController()];
  const url = "http://localhost/app/api/content-events";
  const responses = await Promise.all(controllers.map(({ signal }) => subscribe(new Request(url, { signal }))));
  const readers = responses.map((response) => response.body!.getReader());
  const decoder = new TextDecoder();
  const next = async (reader: (typeof readers)[number]) => decoder.decode((await reader.read()).value);
  const save = (title: string) => savePractice(new Request("http://localhost/app/api/admin/practices", {
    method: "POST",
    body: JSON.stringify({ title, frequency: "daily", daypart: "evening" }),
  }));

  try {
    expect(responses[0].headers.get("Content-Type")).toContain("text/event-stream");
    expect(await Promise.all(readers.map(next))).toEqual(["event: ready\ndata: 1\n\n", "event: ready\ndata: 1\n\n"]);

    const onChange = vi.fn();
    const updates = readers.map((reader) => next(reader).then((event) => {
      onChange();
      return event;
    }));
    expect((await save("")).status).toBe(400);
    expect(onChange).not.toHaveBeenCalled();
    expect((await save("Целительные звуки")).status).toBe(200);
    expect(await Promise.all(updates)).toEqual(["event: change\ndata: 1\n\n", "event: change\ndata: 1\n\n"]);

    controllers[0].abort();
    expect((await readers[0].read()).done).toBe(true);
    expect((await save("Другая практика")).status).toBe(200);
    expect(await next(readers[1])).toBe("event: change\ndata: 1\n\n");
  } finally {
    controllers.forEach((controller) => controller.abort());
    await Promise.all(readers.map((reader) => reader.cancel()));
  }
});

it("поток доступен только вошедшим", async () => {
  const response = await subscribe(new Request("http://localhost/app/api/content-events"));
  expect(response.status).toBe(401);
});
