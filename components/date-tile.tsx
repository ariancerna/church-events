import { CalendarDays } from "lucide-react";

import { eventDay } from "@/lib/event-date";

/** La ficha de calendario: el día en grande y el mes encima. */
export function DateTile({
  date,
  size = "md",
}: {
  date: string | null;
  size?: "md" | "lg";
}) {
  const box = size === "lg" ? "h-20 w-[4.5rem] rounded-2xl" : "h-14 w-12 rounded-xl";
  if (!date) {
    return (
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center bg-surface-2 text-muted ${box}`}
      >
        <CalendarDays className={size === "lg" ? "h-7 w-7" : "h-5 w-5"} />
      </span>
    );
  }

  const { day, month } = eventDay(date);
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 flex-col overflow-hidden bg-surface-2 text-center ${box}`}
    >
      <span
        className={`bg-primary font-bold text-white ${
          size === "lg" ? "py-1 text-sm" : "py-0.5 text-[11px]"
        }`}
      >
        {month}
      </span>
      <span
        className={`grid flex-1 place-items-center font-display font-extrabold leading-none text-fg ${
          size === "lg" ? "text-3xl" : "text-xl"
        }`}
      >
        {day}
      </span>
    </span>
  );
}
