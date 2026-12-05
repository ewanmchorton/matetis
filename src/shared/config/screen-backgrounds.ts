export const screenBackgrounds = {
  profile: { label: "Профиль", bundled: "/backgrounds/09_profile.webp?v=9271" },
  together: { label: "Вместе", bundled: "/backgrounds/08_together.webp?v=9269" },
} as const;

export type ScreenBackgroundSlot = keyof typeof screenBackgrounds;
export type ScreenBackgroundUrls = Record<ScreenBackgroundSlot, string | null>;
