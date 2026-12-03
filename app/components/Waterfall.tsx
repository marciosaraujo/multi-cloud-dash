import { Status } from "~/components/Status";
import type { Trace } from "~/lib/traces";

const ms = (v: number) =>
	`${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ms`;

// One row per span on a shared time axis; indentation shows who called whom.
export function Waterfall({ trace }: { trace: Trace }) {
	const total = trace.durationMs;
	const slowest = trace.spans.reduce((a, b) => (b.selfMs > a.selfMs ? b : a));
	const origin = trace.spans.find((s) => s.origin);

	return (
		<>
			<p className="text-sm">
				Maior tempo próprio: <strong>{slowest.name}</strong> (
				{ms(slowest.selfMs)} de {ms(total)}).
				{origin ? (
					<>
						{" "}
						O erro começa em <strong>{origin.name}</strong> e sobe até o
						gateway.
					</>
				) : null}
			</p>
			<ol className="mt-4 space-y-2 text-xs">
				{trace.spans.map((s) => (
					<li key={s.spanId}>
						<div
							className="flex justify-between gap-3"
							style={{ paddingLeft: s.depth * 12 }}
						>
							<span className="truncate">{s.name}</span>
							<span className="flex shrink-0 gap-3 tabular-nums">
								{s.error ? (
									<Status tone="critical">
										{s.origin ? "erro (origem)" : "erro"}
									</Status>
								) : null}
								<span>{ms(s.durationMs)}</span>
							</span>
						</div>
						<div className="relative mt-1 h-2.5 rounded-sm bg-page">
							<div
								className={`absolute inset-y-0 min-w-0.5 rounded-sm ${s.error ? "bg-critical" : "bg-series-1"}`}
								style={{
									left: `${(s.startMs / total) * 100}%`,
									width: `${(s.durationMs / total) * 100}%`,
								}}
							/>
						</div>
					</li>
				))}
			</ol>
			<div className="mt-1 flex justify-between text-[11px] text-muted tabular-nums">
				<span>0</span>
				<span>{ms(total)}</span>
			</div>
		</>
	);
}
