import type { DailyAgg } from "~/lib/history";

const BAR_COLOR: Record<string, string> = {
	up: "bg-good",
	degraded: "bg-warning",
	down: "bg-critical",
	unknown: "bg-muted",
};

// 30-day uptime bar. Days without data render grey (no-data is more honest than
// all-green — real systems have blind spots, spec §9.1). Range is parametric.
export function UptimeBar({
	days,
	range = 30,
}: {
	days: DailyAgg[];
	range?: number;
}) {
	const recent = days.slice(-range);
	// Pad the front so the bar is always `range` wide, oldest slots blank.
	const pad = Math.max(0, range - recent.length);
	const slots: (DailyAgg | null)[] = [
		...Array.from({ length: pad }, () => null),
		...recent,
	];

	return (
		<div
			className="flex items-end gap-[2px]"
			role="img"
			aria-label={`Disponibilidade dos últimos ${range} dias`}
		>
			{slots.map((d, i) => (
				<span
					key={d ? d.date : `pad-${i}`}
					title={
						d
							? `${d.date} · ${d.uptimePct}% disponível · p95 ${d.p95LatencyMs ?? "—"} ms · ${d.checks} checagens`
							: "sem dados"
					}
					className={`h-7 w-[6px] rounded-[2px] ${d ? BAR_COLOR[d.worst] : "bg-line"}`}
				/>
			))}
		</div>
	);
}
