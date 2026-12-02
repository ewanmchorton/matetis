// Поиск людей по имени (GET ?q=). В ответе только id, имя и тип для меркабы.
import { searchPeople } from "@/entities/friendship/server";
import { getCurrentTypeIds } from "@/entities/type-test-attempt/server";
import { withPaidUser } from "@/shared/api/route-helpers";

export function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return withPaidUser(async (user) => {
    const found = await searchPeople(user.id, query);
    const typeIds = await getCurrentTypeIds(found.map((person) => person.id));
    return { people: found.map(({ id, name }) => ({ id, name, typeId: typeIds.get(id) ?? null })) };
  });
}
