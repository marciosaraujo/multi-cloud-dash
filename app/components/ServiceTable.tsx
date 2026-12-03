import { Status } from "~/components/Status";
import { healthOf, type ServiceSeries } from "~/lib/sim";

const HEALTH = {
	ok: { tone: "good", label: "Healthy" },
	warning: { tone: "warning", label: "Warning" },
	critical: { tone: "critical", label: "Critical" },
} as const;

const fmt = (v: number) => v.toLocaleString("en-US");

// Last simulated minute of each service, from the user-facing one down.
export function ServiceTable({ services }: { services: ServiceSeries[] }) {
	return (
		<div className="overflow-x-auto rounded-xl border border-line bg-surface">
			<table className="w-full text-left text-sm tabular-nums">
				<thead className="text-xs text-muted">
					<tr>
						{["Service", "State", "p95 (target)", "Errors", "Saturation"].map(
							(h) => (
								<th key={h} className="px-4 py-2.5 font-medium">
									{h}
								</th>
							),
						)}
					</tr>
				</thead>
				<tbody>
					{services.map((s) => {
						const p = s.points[s.points.length - 1];
						const health = HEALTH[healthOf(p, s.p95TargetMs)];
						return (
							<tr key={s.id} className="border-t border-line">
								<th className="px-4 py-2.5 font-medium">{s.name}</th>
								<td className="px-4 py-2.5">
									<Status tone={health.tone}>{health.label}</Status>
								</td>
								<td className="px-4 py-2.5 whitespace-nowrap">
									{fmt(p.p95)} ms{" "}
									<span className="text-muted">({fmt(s.p95TargetMs)})</span>
								</td>
								<td className="px-4 py-2.5">{fmt(p.errorPct)}%</td>
								<td className="px-4 py-2.5">{fmt(p.saturationPct)}%</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}
