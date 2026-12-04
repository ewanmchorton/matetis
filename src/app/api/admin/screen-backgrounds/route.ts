import { withContentUpdate } from "@/shared/api/route-helpers";
import { assertStaff } from "@/shared/auth/assert-admin";
import { AppError } from "@/shared/lib/app-error";
import { saveScreenBackground, screenBackgroundSlot } from "@/shared/lib/screen-backgrounds.server";

export async function POST(request: Request) {
  return withContentUpdate(async (user) => {
    await assertStaff(user.id);
    const form = await request.formData().catch(() => {
      throw new AppError("invalid_upload", "Не удалось прочитать файл. Выберите картинку ещё раз.");
    });
    return saveScreenBackground(screenBackgroundSlot(form.get("slot")), form.get("file"));
  });
}
