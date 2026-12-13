import { addReminder, deleteReminder, listReminders, updateReminder } from "@/entities/person-settings/server";
import { readJsonObject, withContentUpdate, withUser } from "@/shared/api/route-helpers";

function part(request: Request) {
  return new URL(request.url).searchParams.get("part");
}

export async function GET(request: Request) {
  return withUser((user) => listReminders(user.id, part(request)));
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => addReminder(user.id, part(request), body));
}

export async function PATCH(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => updateReminder(user.id, part(request), body));
}

export async function DELETE(request: Request) {
  const { id } = await readJsonObject(request);
  return withContentUpdate((user) => deleteReminder(user.id, part(request), id));
}
