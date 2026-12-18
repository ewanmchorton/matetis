import { listCompanionTexts, saveCompanionText } from "@/entities/program/server";
import { readJsonObject, withContentUpdate, withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser((user) => listCompanionTexts(user.id));
}

export async function PUT(request: Request) {
  const body = await readJsonObject(request);
  return withContentUpdate((user) => saveCompanionText(user.id, body));
}
