import { getCurrentUser } from "@/shared/auth/session";
import { isStaticPrototype } from "@/shared/config/env";
import type { ScreenBackgroundSlot } from "@/shared/config/screen-backgrounds";

export async function initialBackground(slot: ScreenBackgroundSlot) {
  if (isStaticPrototype || !(await getCurrentUser())) return null;
  const { currentTabBackgrounds } = await import("@/entities/element/server");
  return (await currentTabBackgrounds())[slot];
}
