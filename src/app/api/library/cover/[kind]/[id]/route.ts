// Файл обложки. Видят вошедшие: это картинка в библиотеке, не секрет.
import { privateImageResponse } from "@/shared/api/private-image-response";
import { readLibraryCover } from "@/entities/library/server";
import { getCurrentUser } from "@/shared/auth/session";

export async function GET(request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Нужно войти", { status: 401 });
  const { kind, id } = await params;
  const file = await readLibraryCover(kind, id);
  if (!file) return new Response("Нет такой картинки", { status: 404 });
  return privateImageResponse(request, file);
}
