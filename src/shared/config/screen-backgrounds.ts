import { appPath } from "./app-path";

const versions: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_BACKGROUND_VERSIONS ?? "{}");

const designVersions: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_DESIGN_VERSIONS ?? "{}");
export function designImageSrc(path: string) {
  const version = designVersions[path];
  return appPath(version ? `${path}?v=${version}` : path);
}

/** Адрес фона меняется при изменении файла, даже если его имя осталось прежним. */
export function bundledBackgroundPath(name: string) {
  const file = `${name}.webp`;
  const version = versions[file];
  return `/backgrounds/${file}${version ? `?v=${version}` : ""}`;
}

export const screenBackgrounds = {
  profile: { label: "Профиль", bundled: bundledBackgroundPath("09_profile") },
  together: { label: "Вместе", bundled: bundledBackgroundPath("08_together") },
} as const;

export type ScreenBackgroundSlot = keyof typeof screenBackgrounds;
export type ScreenBackgroundUrls = Record<ScreenBackgroundSlot, string | null>;
