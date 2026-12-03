import type { Route } from "./+types/slos";
import { PageHeader } from "~/components/PageHeader";
import { ScenarioPicker } from "~/components/ScenarioPicker";
import { Shell } from "~/components/Shell";
import { Status } from "~/components/Status";
import { TimeChart } from "~/components/TimeChart";
import { useAutoRefresh } from "~/components/useAutoRefresh";
import { HISTORY_MIN, faultRange, parseSelection, simulate } from "~/lib/sim";
import { evaluateAll, type SloReport } from "~/lib/slo";

export function meta(_: Route.MetaArgs) {
	return [{ title: "SLOs · Observability Lab" }];
}

export function loader({ request }: Route.LoaderArgs) {
	const selection = parseSelection(new URL(request.url).searchParams);
	const now = Date.now();
	const gateway = simulate(selection.fault, now, HISTORY_MIN)[0].points;
	const normal = simulate(null, now, HISTORY_MIN)[0].points;
	return { selection, reports: evaluateAll(gateway, normal) };
}

const fmt = (v: number, digits = 1) =>
	v.toLocaleString("en-US", { maximumFractionDigits: digits });

function span(minutes: number) {
	if (minutes >= 1440) return `${minutes / 1440} days`;
	return minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`;
}

function BudgetMeter({ usedPct }: { usedPct: number }) {
	const left = 100 - usedPct;
	const fill =
		left < 20 ? "bg-critical" : left < 50 ? "bg-warning" : "bg-series-1";
	return (
		<div>
			<p className="text-xs text-muted">Error budget remaining</p>
			<p className="mt-1 text-3xl font-semibold">{fmt(left)}%</p>
			<div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
				<div
					className={`h-full rounded-full ${fill}`}
					style={{ width: `${Math.max(0, left)}%` }}
				/>
			</div>
			{left < 0 ? (
				<p className="mt-2 text-xs">
					<Status tone="critical">
						Budget exhausted: the SLO was violated
					</Status>
				</p>
			) : null}
		</div>
	);
}

function Alerts({ alerts }: { alerts: SloReport["alerts"] }) {
	return (
		<div className="overflow-x-auto rounded-xl border border-line bg-surface">
			<table className="w-full text-left text-sm tabular-nums">
				<thead className="text-xs text-muted">
					<tr>
						{[
							"If it fires",
							"Long window",
							"Short window",
							"Threshold",
							"State",
						].map((h) => (
							<th key={h} className="px-4 py-2.5 font-medium">
								{h}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{alerts.map((a) => (
						<tr
							key={a.longMin}
							className="border-t border-line whitespace-nowrap"
						>
							<th className="px-4 py-2.5 font-medium">{a.action}</th>
							<td className="px-4 py-2.5">
								{fmt(a.longBurn)}×{" "}
								<span className="text-muted">over {span(a.longMin)}</span>
							</td>
							<td className="px-4 py-2.5">
								{fmt(a.shortBurn)}×{" "}
								<span className="text-muted">over {span(a.shortMin)}</span>
							</td>
							<td className="px-4 py-2.5">≥ {fmt(a.burn)}×</td>
							<td className="px-4 py-2.5">
								{a.firing ? (
									<Status tone="critical">Firing</Status>
								) : (
									<Status tone="good">Quiet</Status>
								)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export default function Slos({ loaderData }: Route.ComponentProps) {
	const { selection, reports } = loaderData;
	useAutoRefresh();

	return (
		<Shell>
			<PageHeader title="SLOs, error budget and alerts">
				The SLI is what you measure; the SLO is the 30-day target; the error
				budget is how much you may fail without missing that target. Burn rate
				is how fast you spend it: 1× uses up the budget in exactly 30 days.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{reports.map((r) => (
				<section key={r.id} className="mt-8">
					<h2 className="text-lg font-semibold">{r.name}</h2>
					<p className="mt-1 text-sm text-muted">
						SLI: {r.sli.toLowerCase()}, measured at the gateway. SLO:{" "}
						{fmt(r.target * 100)}% over 30 days.
					</p>

					<div className="mt-3 grid gap-4 sm:grid-cols-2">
						<div className="rounded-xl border border-line bg-surface p-4">
							<p className="text-xs text-muted">SLI over the last 30 days</p>
							<p className="mt-1 text-3xl font-semibold">{fmt(r.sliPct, 3)}%</p>
							<p className="mt-2 text-xs">
								{r.sliPct >= r.target * 100 ? (
									<Status tone="good">Within target</Status>
								) : (
									<Status tone="critical">Below target</Status>
								)}
							</p>
						</div>
						<div className="rounded-xl border border-line bg-surface p-4">
							<BudgetMeter usedPct={r.budgetUsedPct} />
							<p className="mt-2 text-xs text-muted">
								The whole budget equals {fmt(r.budgetMinutes)} min of total
								outage in 30 days.
							</p>
						</div>
					</div>

					<div className="mt-4">
						<Alerts alerts={r.alerts} />
					</div>

					<div key={selection.scenario} className="mt-4">
						<TimeChart
							title={`${r.name} burn rate, last 6 h`}
							hint="The short window reacts and recovers quickly; the long one ignores passing spikes."
							unit="×"
							times={r.times}
							fault={faultRange(selection.fault, r.times.length)}
							series={[
								{ label: "5 min", color: "series-1", values: r.burn5m },
								{ label: "1 h", color: "series-2", values: r.burn1h },
							]}
						/>
					</div>
				</section>
			))}

			<p className="mt-8 max-w-3xl text-xs text-muted">
				An alert fires only when both windows cross the threshold: the long one
				shows the spend matters, the short one that it is still happening. The
				lab simulates the last {HISTORY_MIN / 60} hours and treats the rest of
				the 30 days as normal.
			</p>
		</Shell>
	);
}
