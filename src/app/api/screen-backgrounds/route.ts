import { withUser } from "@/shared/api/route-helpers";
import { screenBackgroundUrls } from "@/shared/lib/screen-backgrounds.server";

export async function GET() {
  return withUser(screenBackgroundUrls);
}
