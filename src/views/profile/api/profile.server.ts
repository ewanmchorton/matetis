import { getMyBirthReading } from "@/entities/birth-reading/server";
import { getMySettings } from "@/entities/person-settings/server";
import { getCompanionStage } from "@/entities/program/server";
import { getMyCurrentType } from "@/entities/type-test-attempt/server";
import { getCurrentUser } from "@/shared/auth/session";
import { contactOf } from "@/shared/auth/contact";

import type { ProfileData } from "../model/types";

type SignedInUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Данные экрана «Профиль»: имя, почта или ник в Telegram, тип, дата рождения, спутник, настройки. */
export async function getMyProfile(user: SignedInUser): Promise<ProfileData> {
  const [settings, type, reading, companionStage] = await Promise.all([
    getMySettings(user.id),
    getMyCurrentType(user.id),
    getMyBirthReading(user.id),
    getCompanionStage(user.id),
  ]);
  return {
    me: {
      name: user.name,
      contact: contactOf(user),
      companionStage,
      typeId: type?.id ?? null,
      birthDate: reading?.birthDate ?? null,
    },
    settings,
  };
}
