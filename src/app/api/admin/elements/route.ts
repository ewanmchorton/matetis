// Картинки стихий для админки.
// GET – все стихии. POST formData { elementId, kind: main | element | practice, file } – загрузить.
// DELETE { id }. PUT { elementId, ids } – порядок экранов практик.
import { AppError } from "@/shared/lib/app-error";
import { readJsonObject, withContentUpdate, withUser } from "@/shared/api/route-helpers";
import {
  deleteElementImage,
  listElementPicturesForStaff,
  reorderPracticeImages,
  saveElementImage,
} from "@/entities/element/server";

export async function GET() {
  return withUser((user) => listElementPicturesForStaff(user.id));
}

export async function POST(request: Request) {
  return withContentUpdate(async (user) => {
    const form = await request.formData().catch(() => {
      throw new AppError("invalid_upload", "Не удалось прочитать файл. Выберите картинку ещё раз.");
    });
    return saveElementImage(user.id, {
      elementId: form.get("elementId"),
      kind: form.get("kind"),
      file: form.get("file"),
    });
  });
}

export async function DELETE(request: Request) {
  const { id } = await readJsonObject(request);
  return withContentUpdate((user) => deleteElementImage(user.id, id));
}

export async function PUT(request: Request) {
  const { elementId, ids } = await readJsonObject(request);
  return withContentUpdate((user) => reorderPracticeImages(user.id, elementId, ids));
}
