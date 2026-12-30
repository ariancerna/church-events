import { initials } from "@/lib/people";

const TONE = {
  neutral: "bg-surface-2 text-muted",
  brand: "bg-accent/15 text-brand",
  ok: "bg-emerald-500/15 text-ok",
  warn: "bg-amber-500/15 text-warn",
  bad: "bg-red-500/12 text-bad",
  frame: "bg-white/15 text-white",
} as const;

/** El círculo con las iniciales. Es adorno: el nombre va siempre al lado. */
export function Avatar({
  name,
  tone = "neutral",
  className = "h-10 w-10 text-sm",
}: {
  name: string;
  tone?: keyof typeof TONE;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full font-bold ${TONE[tone]} ${className}`}
    >
      {initials(name)}
    </span>
  );
}
