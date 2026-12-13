// Практики программы в админке: список, добавить или изменить ({ id? , ... }), удалить ({ id }).
import { deletePractice, listPracticesForStaff, savePractice, savePracticeStart, saveStrengthPlan } from "@/entities/program/server";
import { readJsonObject, withContentUpdate, withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser((user) => listPracticesForStaff(user.id));
}

export async function PATCH(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => savePracticeStart(user.id, body));
}

export async function PUT(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => saveStrengthPlan(user.id, body));
}

export async function POST(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => savePractice(user.id, body));
}

export async function DELETE(request: Request) {
  const { id } = await readJsonObject(request);
  return withContentUpdate((user) => deletePractice(user.id, id));
}
