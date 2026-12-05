import { saveScreenBackground, screenBackgroundElement, screenBackgroundSlot, screenBackgroundUrls } from "@/entities/element/server";
import { withContentUpdate, withUser } from "@/shared/api/route-helpers";
import { assertStaff } from "@/shared/auth/assert-admin";
import { AppError } from "@/shared/lib/app-error";

export async function GET(request: Request) {
  return withUser(async (user) => {
    await assertStaff(user.id);
    return screenBackgroundUrls(screenBackgroundElement(new URL(request.url).searchParams.get("elementId")));
  });
}

export async function POST(request: Request) {
  return withContentUpdate(async (user) => {
    await assertStaff(user.id);
    const form = await request.formData().catch(() => {
      throw new AppError("invalid_upload", "Не удалось прочитать файл. Выберите картинку ещё раз.");
    });
    return saveScreenBackground(
      screenBackgroundElement(form.get("elementId")),
      screenBackgroundSlot(form.get("slot")),
      form.get("file"),
    );
  });
}
