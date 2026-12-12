import { designImageSrc } from "@/shared/config/screen-backgrounds";
import { cn } from "@/shared/lib/utils";

import { avatarLetter, merkabaLook } from "../model/merkaba";
import type { CompanionStage } from "../model/stage";

/** Картинки из design/character, собранные scripts/build-character.sh. */
export const companionImageSrc = (stage: CompanionStage) => designImageSrc(`/character/stage-${stage}.webp`);

/** Спутник в полный рост, квадратная картинка с прозрачным фоном. */
export function CompanionImage({ stage, className }: { stage: CompanionStage; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- картинка из public, размер задаёт место на экране
    <img
      src={companionImageSrc(stage)}
      alt="Спутник «Гармония»"
      width={800}
      height={800}
      className={cn("aspect-square object-contain", className)}
    />
  );
}

/**
 * Кружок: меркаба типа и первая буква имени. Правила сборки – docs/avatar.md.
 * bare – без кружка, только кристалл: на карточке типа в своём профиле.
 */
export function CompanionAvatar({
  name,
  typeId,
  bare = false,
  className,
}: {
  name: string;
  typeId?: string | null;
  bare?: boolean;
  className?: string;
}) {
  const look = merkabaLook(typeId);
  const letter = avatarLetter(name);
  const layer = (part: "back" | "front") => designImageSrc(`/merkaba/${look.file}-${part}.webp`);
  return (
    <span
      className={cn(
        "relative grid size-14 shrink-0 place-items-center [container-type:size]",
        !bare && "overflow-hidden rounded-full bg-background",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- картинка из public, размер задаёт кружок */}
      <img src={layer("back")} alt="" width={512} height={512} className="absolute inset-0 size-full object-contain" />
      {letter && (
        <span
          aria-hidden
          className="relative font-[family-name:var(--font-display)] leading-none font-bold"
          style={{
            color: look.ink,
            opacity: 0.9,
            fontSize: letter.wide ? "26cqw" : "33cqw",
            textShadow: `0 0 8px ${look.glow}, 0 0 16px ${look.glow}`,
          }}
        >
          {letter.letter}
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- передние рёбра поверх буквы */}
      <img src={layer("front")} alt="" width={512} height={512} className="pointer-events-none absolute inset-0 size-full object-contain" />
    </span>
  );
}
