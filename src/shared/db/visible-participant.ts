import { and, eq, ne } from "drizzle-orm";

import { user } from "./schema/auth";

// Аккаунт для проверки выпусков остаётся обычным участником только для собственной программы.
// Имя можно менять, поэтому скрываем по постоянному ID.
export const visibleParticipant = and(eq(user.role, "user"), ne(user.id, "matetis-release-qa-01"));
