import type { AccessMonthStatDto } from "@/entities/access";
import { monthLabel } from "@/entities/access";

/** Две полоски на месяц: новые и те, кто продлил. Цифра под полоской читается и без графика. */
export function AccessStats({ months }: { months: AccessMonthStatDto[] }) {
  const max = Math.max(1, ...months.flatMap((item) => [item.newcomers, item.renewals]));

  return (
    <section aria-label="Статистика" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Статистика</h2>
        <p className="flex gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-primary" /> Новые
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-sm bg-primary/35" /> Продлили
          </span>
        </p>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {months.map((item, index) => (
          <div key={item.month} className="flex w-11 shrink-0 flex-col items-center gap-1">
            <div className="flex h-14 items-end gap-1" aria-hidden="true">
              <span className="w-2 rounded-sm bg-primary" style={{ height: barHeight(item.newcomers, max) }} />
              <span className="w-2 rounded-sm bg-primary/35" style={{ height: barHeight(item.renewals, max) }} />
            </div>
            <p className="text-center text-[10px] leading-tight text-muted-foreground">{monthLabel(item.month, index === 0)}</p>
            <p className="text-center text-[10px] leading-tight tabular-nums" title={`Новых ${item.newcomers}, продлили ${item.renewals}`}>
              {item.newcomers}/{item.renewals}
            </p>
            <p className="sr-only">
              {monthLabel(item.month, index === 0)}: новых {item.newcomers}, продлили {item.renewals}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function barHeight(value: number, max: number) {
  if (value === 0) return "2px";
  return `${Math.max(4, Math.round((value / max) * 56))}px`;
}
