// Как писать человеку: { contact, telegram, phone, preferred: "telegram" | "viber" }.
import { savePersonReach } from "@/entities/access/server";
import { readJsonObject, withUser } from "@/shared/api/route-helpers";

export async function POST(request: Request) {
  const { contact, telegram, phone, preferred } = await readJsonObject(request);
  return withUser((user) => savePersonReach(user.id, contact, { telegram, phone, preferred }));
}
