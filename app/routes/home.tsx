import type { Route } from "./+types/home";
import { PageHeader } from "~/components/PageHeader";
import { ScenarioPicker } from "~/components/ScenarioPicker";
import { ServiceTable } from "~/components/ServiceTable";
import { Shell } from "~/components/Shell";
import { TimeChart } from "~/components/TimeChart";
import { useAutoRefresh } from "~/components/useAutoRefresh";
import {
	WINDOW_MIN,
	faultRange,
	hhmm,
	parseSelection,
	simulate,
} from "~/lib/sim";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Overview · Observability Lab" },
		{
			name: "description",
			content:
				"Observability lab with simulated telemetry: golden signals and injected faults.",
		},
	];
}

export function loader({ request }: Route.LoaderArgs) {
	const selection = parseSelection(new URL(request.url).searchParams);
	return { selection, services: simulate(selection.fault) };
}

const fmt = (v: number) => v.toLocaleString("en-US");

export default function Home({ loaderData }: Route.ComponentProps) {
	const { selection, services } = loaderData;
	const [gateway] = services;
	const points = gateway.points;
	const times = points.map((p) => p.t);
	const chart = { times, fault: faultRange(selection.fault, WINDOW_MIN) };
	useAutoRefresh();

	return (
		<Shell lastUpdatedAt={new Date(times[times.length - 1]).toISOString()}>
			<PageHeader title="The 4 golden signals of an online shop">
				A request goes through API Gateway → Checkout → Payment → Database. The
				charts show what the user feels at the gateway over the last{" "}
				{WINDOW_MIN} minutes. Pick a scenario or build your own on the Chaos
				page.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{/* key: a new scenario resets any open tooltip */}
			<div key={selection.scenario} className="mt-6 grid gap-4 lg:grid-cols-2">
				<TimeChart
					{...chart}
					title="Latency"
					hint="How long it takes. p95 = 95% of requests are faster than this."
					unit="ms"
					series={[
						{
							label: "p50",
							color: "series-1",
							values: points.map((p) => p.p50),
						},
						{
							label: "p95",
							color: "series-2",
							values: points.map((p) => p.p95),
						},
						{
							label: "p99",
							color: "series-3",
							values: points.map((p) => p.p99),
						},
					]}
				/>
				<TimeChart
					{...chart}
					title="Traffic"
					hint="How much demand reaches the system."
					unit="req/s"
					series={[
						{
							label: "Requests",
							color: "series-1",
							values: points.map((p) => p.rps),
						},
					]}
				/>
				<TimeChart
					{...chart}
					title="Errors"
					hint="Fraction of requests that fail."
					unit="%"
					series={[
						{
							label: "Error rate",
							color: "series-1",
							values: points.map((p) => p.errorPct),
						},
					]}
				/>
				<TimeChart
					{...chart}
					title="Saturation"
					hint="How close to its limit the fullest resource in the chain is."
					unit="%"
					series={[
						{
							label: "Worst service",
							color: "series-1",
							values: times.map((_, i) =>
								Math.max(...services.map((s) => s.points[i].saturationPct)),
							),
						},
					]}
				/>
			</div>

			<section className="mt-8">
				<h2 className="text-sm font-semibold">Where is the problem?</h2>
				<p className="mt-1 text-xs text-muted">
					Last minute, from the user down to the deepest dependency. Latency and
					errors include what comes from dependencies.
				</p>
				<div className="mt-3">
					<ServiceTable services={services} />
				</div>
			</section>

			<details className="mt-6 text-sm">
				<summary className="cursor-pointer text-muted">
					View the gateway data as a table
				</summary>
				<div className="mt-3 max-h-80 overflow-auto rounded-xl border border-line bg-surface">
					<table className="w-full text-right tabular-nums">
						<thead className="text-xs text-muted">
							<tr>
								{["UTC", "p50 ms", "p95 ms", "p99 ms", "req/s", "errors %"].map(
									(h) => (
										<th key={h} className="px-3 py-2 font-medium">
											{h}
										</th>
									),
								)}
							</tr>
						</thead>
						<tbody>
							{[...points].reverse().map((p) => (
								<tr key={p.t} className="border-t border-line">
									<td className="px-3 py-1">{hhmm(p.t)}</td>
									<td className="px-3 py-1">{fmt(p.p50)}</td>
									<td className="px-3 py-1">{fmt(p.p95)}</td>
									<td className="px-3 py-1">{fmt(p.p99)}</td>
									<td className="px-3 py-1">{fmt(p.rps)}</td>
									<td className="px-3 py-1">{fmt(p.errorPct)}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</details>
		</Shell>
	);
}
