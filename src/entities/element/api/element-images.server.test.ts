import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";

import { GET as readImage } from "@/app/api/element-image/[id]/route";
import { GET as listImages, POST as uploadImage } from "@/app/api/admin/elements/route";

import { db, elementImage } from "@/shared/db";

import { clearDatabase, createPerson } from "../../../../tests/people";
import { currentElementPictures, deleteElementImage } from "./element-images.server";

const session = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("@/shared/auth/session", () => ({ getCurrentUser: async () => session.user }));

const makeOriginal = () => sharp({
  create: { width: 1290, height: 2796, channels: 3, background: "#a9b5a2" },
}).png().toBuffer();
const imageIds: string[] = [];

afterEach(async () => {
  if (session.user) {
    await Promise.all(imageIds.splice(0).map((id) => deleteElementImage(session.user!.id, id)));
  }
  session.user = null;
  await clearDatabase();
});

it("загружает отдельные фоны главной, стихии и шесть фонов практик и отдаёт их браузеру", async () => {
  session.user = { id: await createPerson("Мария", "content_manager") };

  const png = await makeOriginal();

  async function upload(kind: "main" | "element" | "practice") {
    const body = new FormData();
    body.set("elementId", "water");
    body.set("kind", kind);
    body.set("file", new File([new Uint8Array(png)], "water.png", { type: "image/png" }));
    const response = await uploadImage(new Request("http://localhost/app/api/admin/elements", { method: "POST", body }));
    expect(response.status).toBe(200);
    const pictures: Awaited<ReturnType<typeof currentElementPictures>> = await response.json();
    const picture = kind === "practice" ? pictures.practice.at(-1) : pictures[kind];
    if (!picture) throw new Error("Сохранённая картинка не вернулась");
    imageIds.push(picture.id);
    expect(picture.url).toBe(`/api/element-image/${picture.id}`);
    const file = await readImage(new Request(`http://localhost/app${picture.url}`), {
      params: Promise.resolve({ id: picture.id }),
    });
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/webp");
    const result = Buffer.from(await file.arrayBuffer());
    expect(result.length).toBeLessThan(png.length);
    expect(await sharp(result).metadata()).toMatchObject({ format: "webp", width: 780, height: 1691 });
    return picture;
  }

  const main = await upload("main");
  const oldElement = await upload("element");
  const element = await upload("element");
  const practice = [];
  for (let index = 0; index < 6; index += 1) practice.push(await upload("practice"));

  const expected = { elementId: "water", main, element, practice };
  expect(await currentElementPictures(new Date("2026-12-04T10:00:00Z"))).toEqual(expected);
  expect(await (await listImages()).json()).toContainEqual(expected);
  const oldFile = await readImage(new Request(`http://localhost/app${oldElement.url}`), {
    params: Promise.resolve({ id: oldElement.id }),
  });
  expect(oldFile.status).toBe(404);

  const body = new FormData();
  body.set("elementId", "water");
  body.set("kind", "element");
  body.set("file", new File(["bad"], "water.heic", { type: "image/heic" }));
  const invalid = await uploadImage(new Request("http://localhost/app/api/admin/elements", { method: "POST", body }));
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ message: "Нужна картинка JPEG, PNG или WebP" });
  expect(await currentElementPictures(new Date("2026-12-04T10:00:00Z"))).toEqual(expected);
});

it("отдаёт облегчённую копию уже загруженного фона и сохраняет оригинал", async () => {
  session.user = { id: await createPerson("Мария", "content_manager") };
  const id = randomUUID();
  const fileName = `${id}.png`;
  const dir = path.resolve("private/element-images");
  const original = await makeOriginal();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), original);
  await db.insert(elementImage).values({ id, elementId: "water", kind: "element", fileName });
  imageIds.push(id);

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await readImage(new Request(`http://localhost/app/api/element-image/${id}`), {
      params: Promise.resolve({ id }),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(await readFile(path.join(dir, fileName + ".screen.webp")));
  }
  expect(await readFile(path.join(dir, fileName))).toEqual(original);
});
