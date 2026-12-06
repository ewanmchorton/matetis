import { currentTabBackgrounds } from "@/entities/element/server";
import { withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser(currentTabBackgrounds);
}
