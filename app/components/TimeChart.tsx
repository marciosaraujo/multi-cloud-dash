import { useState } from "react";
import { hhmm } from "~/lib/sim";

export interface Series {
	label: string;
	color: "series-1" | "series-2" | "series-3";
	values: number[];
}

const STROKE = {
	"series-1": "stroke-series-1",
	"series-2": "stroke-series-2",
	"series-3": "stroke-series-3",
};
const FILL = {
	"series-1": "bg-series-1",
	"series-2": "bg-series-2",
	"series-3": "bg-series-3",
};

// Round the axis top to 1, 2, 2.5 or 5 × 10ⁿ.
function niceMax(v: number): number {
	const step = 10 ** Math.floor(Math.log10(v || 1));
	return (
		[1, 2, 2.5, 5, 10].map((m) => m * step).find((n) => n >= v) ?? 10 * step
	);
}

const fmt = (v: number) => v.toLocaleString("en-US");

// Line chart over a shared time axis: SVG for the lines, HTML for the text (so
// the SVG can stretch without distorting labels).
export function TimeChart({
	title,
	hint,
	unit,
	times,
	series,
	fault,
}: {
	title: string;
	hint: string;
	unit: string;
	times: number[];
	series: Series[];
	fault?: [number, number]; // first and last index of the injected fault
}) {
	const [active, setActive] = useState<number | null>(null);
	const lastIndex = times.length - 1;
	const max = niceMax(Math.max(...series.flatMap((s) => s.values)));
	const pct = (i: number) => (i / lastIndex) * 100;
	const clamp = (i: number) => Math.min(lastIndex, Math.max(0, i));

	return (
		<figure className="rounded-xl border border-line bg-surface p-4">
			<figcaption className="flex flex-wrap items-start justify-between gap-3">
				<div className="max-w-xs">
					<h2 className="text-sm font-semibold">{title}</h2>
					<p className="mt-1 text-xs text-muted">{hint}</p>
				</div>
				<div className="flex gap-4">
					{series.map((s) => (
						<div key={s.label} className="text-right">
							<p className="flex items-center justify-end gap-1.5 text-xs text-muted">
								{series.length > 1 ? (
									<span className={`h-0.5 w-3 ${FILL[s.color]}`} />
								) : null}
								{s.label}
							</p>
							<p className="text-xl font-semibold">
								{fmt(s.values[lastIndex])}
								<span className="ml-1 text-xs font-normal text-muted">
									{unit}
								</span>
							</p>
						</div>
					))}
				</div>
			</figcaption>

			<div className="mt-4 flex gap-2 text-[11px] tabular-nums text-muted">
				<div className="flex h-36 w-10 flex-col justify-between text-right leading-none">
					<span>{fmt(max)}</span>
					<span>{fmt(max / 2)}</span>
					<span>0</span>
				</div>
				<div className="min-w-0 flex-1">
					<div
						className="relative h-36 touch-pan-y outline-offset-4"
						tabIndex={0}
						role="group"
						aria-label={`${title}: use the arrow keys to step through the values`}
						onPointerMove={(e) => {
							const box = e.currentTarget.getBoundingClientRect();
							setActive(
								clamp(
									Math.round(((e.clientX - box.left) / box.width) * lastIndex),
								),
							);
						}}
						onPointerLeave={() => setActive(null)}
						onFocus={() => setActive(lastIndex)}
						onBlur={() => setActive(null)}
						onKeyDown={(e) => {
							const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
							if (!move) return;
							e.preventDefault();
							setActive((i) => clamp((i ?? lastIndex) + move));
						}}
					>
						{fault ? (
							<div
								className="absolute inset-y-0 border-x border-muted/50 bg-white/10"
								style={{
									left: `${pct(fault[0])}%`,
									right: `${100 - pct(fault[1])}%`,
								}}
							/>
						) : null}
						<svg
							viewBox="0 0 100 100"
							preserveAspectRatio="none"
							className="absolute inset-0 size-full overflow-visible"
							aria-hidden="true"
						>
							{[0, 50, 100].map((y) => (
								<line
									key={y}
									x1="0"
									x2="100"
									y1={y}
									y2={y}
									className="stroke-line"
									vectorEffect="non-scaling-stroke"
								/>
							))}
							{series.map((s) => (
								<polyline
									key={s.label}
									points={s.values
										.map((v, i) => `${pct(i)},${100 - (v / max) * 100}`)
										.join(" ")}
									fill="none"
									strokeWidth="2"
									strokeLinejoin="round"
									className={STROKE[s.color]}
									vectorEffect="non-scaling-stroke"
								/>
							))}
						</svg>
						{active !== null ? (
							<>
								<div
									className="pointer-events-none absolute inset-y-0 w-px bg-muted"
									style={{ left: `${pct(active)}%` }}
								/>
								<div
									aria-live="polite"
									className="pointer-events-none absolute top-1 z-10 rounded-md border border-line bg-page px-2.5 py-1.5 whitespace-nowrap"
									style={
										active > lastIndex / 2
											? { right: `calc(${100 - pct(active)}% + 8px)` }
											: { left: `calc(${pct(active)}% + 8px)` }
									}
								>
									<p>{hhmm(times[active])} UTC</p>
									{series.map((s) => (
										<p key={s.label} className="flex items-center gap-1.5">
											<span className={`h-0.5 w-3 ${FILL[s.color]}`} />
											<strong className="text-ink">
												{fmt(s.values[active])} {unit}
											</strong>
											{s.label}
										</p>
									))}
								</div>
							</>
						) : null}
					</div>
					<div className="mt-1.5 flex justify-between">
						<span>{hhmm(times[0])}</span>
						<span>{hhmm(times[Math.floor(lastIndex / 2)])}</span>
						<span>{hhmm(times[lastIndex])} UTC</span>
					</div>
				</div>
			</div>
			{fault ? (
				<p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
					<span className="size-3 border-x border-muted/50 bg-white/10" />
					Shaded area: injected fault
				</p>
			) : null}
		</figure>
	);
}
