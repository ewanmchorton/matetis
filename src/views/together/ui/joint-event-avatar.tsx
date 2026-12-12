import { useId } from "react";

import { avatarLetter, merkabaLook } from "@/entities/companion";
import { designImageSrc } from "@/shared/config/screen-backgrounds";

type Person = { name: string; typeId: string | null };

function layers(person: Person) {
  const look = merkabaLook(person.typeId);
  const base = `/merkaba/${look.file}`;
  return { back: designImageSrc(`${base}-back.webp`), front: designImageSrc(`${base}-front.webp`), ink: look.ink, initial: avatarLetter(person.name) };
}

/** Координаты в системе увеличенного фрагмента макета. Буквы лежат поверх общего стыка. */
export function JointEventAvatar({ author, partner }: { author: Person; partner: Person }) {
  const id = useId();
  const first = layers(author);
  const second = layers(partner);
  return (
    <svg aria-hidden="true" viewBox="60 50 690 660" className="block size-11">
      <defs>
        <g id={`${id}-second`}>
          <image href={second.back} x="241" y="188" width="563" height="563" />
          <image href={second.front} x="241" y="188" width="563" height="563" />
        </g>
        <filter id={`${id}-silhouette`}>
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 32 0" />
        </filter>
        <mask id={`${id}-seam`} maskUnits="userSpaceOnUse" x="0" y="0" width="808" height="782">
          <rect width="808" height="782" fill="white" />
          <use href={`#${id}-second`} filter={`url(#${id}-silhouette)`} />
        </mask>
      </defs>
      <g mask={`url(#${id}-seam)`}>
        <image href={first.back} x="0" y="10" width="606" height="606" />
        <image href={first.front} x="0" y="10" width="606" height="606" />
      </g>
      <use href={`#${id}-second`} />
      <g textAnchor="middle" className="font-[family-name:var(--font-display)] font-bold">
        <text x="291" y="359" fontSize={first.initial?.wide ? 130 : 156} fill={first.ink}>{first.initial?.letter}</text>
        <text x="515" y="509" fontSize={second.initial?.wide ? 122 : 148} fill={second.ink}>{second.initial?.letter}</text>
      </g>
    </svg>
  );
}
