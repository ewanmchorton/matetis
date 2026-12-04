import { Play } from "lucide-react";

export function VideoPlayMark() {
  return (
    <span aria-hidden className="relative grid size-16 place-items-center rounded-full bg-background/90 text-primary">
      <Play className="size-8 translate-x-0.5 fill-current" />
    </span>
  );
}
