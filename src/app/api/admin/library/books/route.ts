import { addLibraryBook, deleteLibraryBook } from "@/entities/library/server";
import { readJsonObject, withContentUpdate } from "@/shared/api/route-helpers";
import { assertStaff } from "@/shared/auth/assert-admin";
import { AppError } from "@/shared/lib/app-error";

export async function POST(request: Request) {
  return withContentUpdate(async (user) => {
    await assertStaff(user.id);
    // Оставляем запас для обложки и полей формы.
    if (Number(request.headers.get("content-length")) > 59 * 1024 * 1024) {
      throw new AppError("file_too_big", "Книга больше 50 МБ или обложка больше 8 МБ");
    }
    const form = await request.formData().catch(() => null);
    if (!form) throw new AppError("invalid_file", "Не удалось прочитать файл книги");
    return addLibraryBook(user.id, {
      title: form.get("title"),
      author: form.get("author"),
      file: form.get("file"),
      cover: form.get("cover"),
    });
  });
}

export async function DELETE(request: Request) {
  return withContentUpdate(async (user) => {
    const { id } = await readJsonObject(request);
    return deleteLibraryBook(user.id, id);
  });
}
