// Фразы дня в админке: список, добавить, удалить. Для админа и контент-менеджера.
import { addPhrase, deletePhrase, listPhrasesForStaff, updatePhrase } from "@/entities/daily-phrase/server";
import { readJsonObject, withContentUpdate, withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser((user) => listPhrasesForStaff(user.id));
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => addPhrase(user.id, body));
}

export async function PATCH(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => updatePhrase(user.id, body));
}

export async function DELETE(request: Request) {
  const { id } = await readJsonObject(request);
  return withContentUpdate((user) => deletePhrase(user.id, id));
}
