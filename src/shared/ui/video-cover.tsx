import { useState } from "react";

type VideoCoverProps = { src: string | null; fallback?: string; className: string };

/** При ошибке у сервиса обложек остаётся фон карточки, а видео можно открыть. */
export function VideoCover({ src, fallback, className }: VideoCoverProps) {
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const image = src && unavailable !== src ? src : fallback;
  if (!image) return null;
  // eslint-disable-next-line @next/next/no-img-element -- внешний адрес миниатюры YouTube
  return <img src={image} alt="" className={className} onError={image === src ? () => setUnavailable(image) : undefined} />;
}
