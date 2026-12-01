import type { AccessMonthStatDto } from "@/entities/access";
import { monthLabel } from "@/entities/access";
import { cn } from "@/shared/lib/utils";

/** Две полоски на месяц. Число людей стоит над полоской: на телефоне наведения нет. */
export function AccessStats({ months }: { months: AccessMonthStatDto[] }) {
  const max = Math.max(1, ...months.flatMap((item) => [item.newcomers, item.renewals]));

  return (
    <section aria-label="Статистика" className="space-y-4">
      <p className="flex gap-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-primary" /> Новые
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-primary/35" /> Продлили
        </span>
      </p>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {months.map((item, index) => {
          const label = monthLabel(item.month, index === 0);
          return (
            <div key={item.month} className="flex w-12 shrink-0 flex-col items-center gap-2">
              <div className="flex h-36 items-end gap-2">
                <Bar value={item.newcomers} max={max} className="bg-primary" caption="новых" />
                <Bar value={item.renewals} max={max} className="bg-primary/35" caption="продлили" />
              </div>
              <p className="text-center text-xs text-muted-foreground">{label}</p>
              <p className="sr-only">
                {label}: новых {item.newcomers}, продлили {item.renewals}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Bar({ value, max, className, caption }: { value: number; max: number; className: string; caption: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-end gap-1">
      <span className="text-xs font-medium tabular-nums">{value}</span>
      <span className={cn("w-2 rounded-sm", className)} style={{ height: barHeight(value, max) }} />
      <span className="sr-only">
        {caption} {value}
      </span>
    </div>
  );
}

function barHeight(value: number, max: number) {
  if (value === 0) return "2px";
  return `${Math.max(8, Math.round((value / max) * 112))}px`;
}
