// Порядок посланий внутри одного типа: { typeId, ids } – ids сверху вниз.
import { reorderNavigatorMessages } from "@/entities/program/server";
import { readJsonObject, withContentUpdate } from "@/shared/api/route-helpers";

export async function PUT(request: Request) {
  const { typeId, ids } = await readJsonObject(request);
  return withContentUpdate((user) => reorderNavigatorMessages(user.id, typeId, ids));
}
