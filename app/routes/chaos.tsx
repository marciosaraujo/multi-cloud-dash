import { Form, Link, useLocation } from "react-router";
import type { Route } from "./+types/chaos";
import { PageHeader } from "~/components/PageHeader";
import { ScenarioPicker } from "~/components/ScenarioPicker";
import { ServiceTable } from "~/components/ServiceTable";
import { Shell } from "~/components/Shell";
import { Status } from "~/components/Status";
import {
	DURATIONS,
	ENDED_AGO,
	HISTORY_MIN,
	LIMITS,
	TARGETS,
	parseSelection,
	simulate,
} from "~/lib/sim";
import { evaluateAll } from "~/lib/slo";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Chaos · Observability Lab" }];
}

export function loader({ request }: Route.LoaderArgs) {
	const selection = parseSelection(new URL(request.url).searchParams);
	const now = Date.now();
	const services = simulate(selection.fault, now, HISTORY_MIN);
	const normal = simulate(null, now, HISTORY_MIN)[0].points;
	return {
		selection,
		// Only the latest minute is shown here.
		services: services.map((s) => ({ ...s, points: s.points.slice(-1) })),
		slos: evaluateAll(services[0].points, normal).map((r) => ({
			id: r.id,
			name: r.name,
			budgetLeftPct: 100 - r.budgetUsedPct,
			firing: r.alerts.filter((a) => a.firing).length,
		})),
	};
}

const EXPERIMENTS = [
	{
		title: "The alert that silences itself",
		text: "A 20 min outage that ended 30 min ago. The long window is still high, but the short one is already back to zero: nobody gets paged for nothing.",
		search: "?target=database&down=1&dur=20&ended=30",
	},
	{
		title: "Blowing the budget",
		text: "One hour with the database down uses more than the whole 30-day budget.",
		search: "?target=database&down=1&dur=60",
	},
	{
		title: "Slow leak",
		text: "1% errors for 6 h stays under the fast 14.4× threshold, but the 6 h rule catches it.",
		search: "?target=payment&error=1&dur=360",
	},
];

const field =
	"mt-1 w-full rounded-md border border-line bg-page px-3 py-2 text-sm";

function Field({
	label,
	children,
}: {
	label: string;
	children: React.ReactNode;
}) {
	return (
		<label className="block text-xs text-muted">
			{label}
			{children}
		</label>
	);
}

export default function Chaos({ loaderData }: Route.ComponentProps) {
	const { selection, services, slos } = loaderData;
	const { search } = useLocation();
	const fault = selection.fault;

	return (
		<Shell>
			<PageHeader title="Chaos: break the shop">
				Inject a fault and see its effect here, on the overview and on the SLOs.
				The fault lives in the URL: you can share the link, and it does not
				affect other visitors.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{/* key: uncontrolled fields must reset when the URL changes */}
			<Form
				key={search}
				method="get"
				preventScrollReset
				className="mt-6 grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-3"
			>
				<Field label="Service">
					<select
						name="target"
						defaultValue={fault?.target ?? "database"}
						className={field}
					>
						{TARGETS.map((t) => (
							<option key={t.id} value={t.id}>
								{t.name}
							</option>
						))}
					</select>
				</Field>
				<Field label={`Latency multiplied by (1 to ${LIMITS.latencyX})`}>
					<input
						type="number"
						name="lat"
						min={1}
						max={LIMITS.latencyX}
						defaultValue={fault?.latencyX ?? 1}
						className={field}
					/>
				</Field>
				<Field label="Additional errors (%)">
					<input
						type="number"
						name="error"
						min={0}
						max={LIMITS.errorPct}
						defaultValue={fault?.errorPct ?? 0}
						className={field}
					/>
				</Field>
				<Field label="Duration">
					<select
						name="dur"
						defaultValue={fault?.durationMin ?? 20}
						className={field}
					>
						{DURATIONS.map((d) => (
							<option key={d} value={d}>
								{d} min
							</option>
						))}
					</select>
				</Field>
				<Field label="Status">
					<select
						name="ended"
						defaultValue={fault?.endedAgoMin ?? 0}
						className={field}
					>
						{ENDED_AGO.map((m) => (
							<option key={m} value={m}>
								{m ? `Ended ${m} min ago` : "Ongoing"}
							</option>
						))}
					</select>
				</Field>
				<label className="flex items-center gap-2 self-end py-2 text-sm">
					<input
						type="checkbox"
						name="down"
						value="1"
						defaultChecked={fault?.down}
						className="size-4"
					/>
					Take the service down (timeout)
				</label>
				<div className="flex items-center gap-4 text-sm sm:col-span-3">
					<button
						type="submit"
						className="rounded-md bg-ink px-4 py-2 font-medium text-page"
					>
						Inject fault
					</button>
					<Link to="/chaos" preventScrollReset className="text-muted">
						Clear
					</Link>
				</div>
			</Form>

			<section className="mt-8" aria-live="polite">
				<h2 className="text-sm font-semibold">Effect right now</h2>
				<div className="mt-3 grid gap-4 sm:grid-cols-2">
					{slos.map((s) => (
						<Link
							key={s.id}
							to={{ pathname: "/slos", search }}
							className="rounded-xl border border-line bg-surface p-4 text-sm transition hover:border-muted"
						>
							<p className="font-medium">{s.name} SLO</p>
							<p className="mt-1 text-muted">
								Budget remaining:{" "}
								{s.budgetLeftPct.toLocaleString("en-US", {
									maximumFractionDigits: 1,
								})}
								%
							</p>
							<p className="mt-2">
								{s.firing ? (
									<Status tone="critical">Alerts firing: {s.firing}</Status>
								) : (
									<Status tone="good">No alerts</Status>
								)}
							</p>
						</Link>
					))}
				</div>
				<div className="mt-4">
					<ServiceTable services={services} />
				</div>
				<p className="mt-3 text-sm">
					<Link to={{ pathname: "/", search }} className="underline">
						View in golden signals
					</Link>
					{" · "}
					<Link to={{ pathname: "/traces", search }} className="underline">
						in traces
					</Link>
					{" · "}
					<Link to={{ pathname: "/logs", search }} className="underline">
						in logs
					</Link>
				</p>
			</section>

			<section className="mt-8">
				<h2 className="text-sm font-semibold">Suggested experiments</h2>
				<div className="mt-3 grid gap-4 sm:grid-cols-3">
					{EXPERIMENTS.map((e) => (
						<Link
							key={e.search}
							to={{ pathname: "/slos", search: e.search }}
							className="rounded-xl border border-line bg-surface p-4 transition hover:border-muted"
						>
							<p className="text-sm font-medium">{e.title}</p>
							<p className="mt-1 text-xs text-muted">{e.text}</p>
						</Link>
					))}
				</div>
			</section>
		</Shell>
	);
}
