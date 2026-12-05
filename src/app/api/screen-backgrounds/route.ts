import { currentElementPictures, screenBackgroundUrls } from "@/entities/element/server";
import { withUser } from "@/shared/api/route-helpers";

export async function GET() {
  return withUser(async () => {
    const pictures = await currentElementPictures();
    const images = await screenBackgroundUrls(pictures.elementId);
    const fallback = pictures.element?.url ?? pictures.main?.url ?? null;
    return { profile: images.profile ?? fallback, together: images.together ?? fallback };
  });
}
