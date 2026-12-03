import { hasAccess } from "@/entities/access/server";
import { getMyCompanion, getMyProgram } from "@/entities/program/server";
import { getCurrentUser } from "@/shared/auth/session";
import { isStaticPrototype } from "@/shared/config/env";
import { asJson } from "@/shared/lib/as-json";

import type { InitialProgram } from "./program-api";

/** Программа и экран спутника для страницы. null – экран загрузит их сам (нет входа, нет доступа, Pages). */
export async function initialProgram(): Promise<InitialProgram | null> {
  if (isStaticPrototype) return null;
  const user = await getCurrentUser();
  if (!user || !(await hasAccess(user))) return null;
  const [program, companion] = await Promise.all([getMyProgram(user.id), getMyCompanion(user.id)]);
  return asJson<InitialProgram>({ program, companionScreen: companion.screen });
}
