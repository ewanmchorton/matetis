import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

/** Кнопка «Назад» слева от основной кнопки в пошаговых экранах. С первого шага её нет. */
export function BackButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <Button variant="outline" size="cta" className={cn("w-auto border-white/60 bg-background/80", className)} onClick={onClick}>
      Назад
    </Button>
  );
}
