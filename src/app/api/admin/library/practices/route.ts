// Редкие практики библиотеки. Приветственное видео сохраняется отдельно, слотом welcome.
import { deleteLibraryPractice, reorderLibraryPractices, saveLibraryPractice } from "@/entities/library/server";
import { assertStaff } from "@/shared/auth/assert-admin";
import { readJsonObject, withContentUpdate } from "@/shared/api/route-helpers";

export async function POST(request: Request) {
  return withContentUpdate(async (user) => {
    await assertStaff(user.id);
    const body = request.headers.get("content-type")?.startsWith("multipart/form-data")
      ? Object.fromEntries(await request.formData())
      : await readJsonObject(request);
    return saveLibraryPractice(user.id, body);
  });
}

export async function DELETE(request: Request) {
  const { id } = await readJsonObject(request);
  return withContentUpdate((user) => deleteLibraryPractice(user.id, id));
}


export async function PATCH(request: Request) {
  return withContentUpdate(async (user) => {
    const { ids } = await readJsonObject(request);
    return reorderLibraryPractices(user.id, ids);
  });
}
