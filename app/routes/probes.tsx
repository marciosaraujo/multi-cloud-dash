import type { Route } from "./+types/probes";
import { PageHeader } from "~/components/PageHeader";
import { Shell } from "~/components/Shell";
import { Sparkline } from "~/components/Sparkline";
import { Status } from "~/components/Status";
import { UptimeBar } from "~/components/UptimeBar";
import { checkAll } from "~/lib/health-check";
import {
	readHistory,
	readState,
	windowUptimePct,
	type DailyAgg,
	type ServiceState,
} from "~/lib/history";
import {
	SERVICES,
	type ServiceDefinition,
	type ServiceHealth,
} from "~/lib/services";

export function meta(_: Route.MetaArgs) {
	return [{ title: "Real probes · Observability Lab" }];
}

export async function loader({ context }: Route.LoaderArgs) {
	const env = context.cloudflare.env;
	const [health, state, history] = await Promise.all([
		checkAll(SERVICES),
		readState(env),
		readHistory(env),
	]);
	return {
		checkedAt: new Date().toISOString(),
		probes: SERVICES.map((def, i) => ({
			def,
			health: health[i],
			state: state?.services[def.id] ?? null,
			days: history[def.id] ?? [],
		})),
	};
}

const STATUS = {
	up: { tone: "good", label: "Operational" },
	degraded: { tone: "warning", label: "Degraded" },
	down: { tone: "critical", label: "Down" },
	unknown: { tone: "unknown", label: "No visibility" },
} as const;

const fmt = (v: number) => v.toLocaleString("en-US");
// Always UTC, so server and browser render the same text.
const utc = (iso: string) => `${iso.slice(0, 16).replace("T", " ")} UTC`;

function Stat({ label, value }: { label: string; value: string }) {
	return (
		<div>
			<dt className="text-xs text-muted">{label}</dt>
			<dd className="mt-0.5 text-lg font-semibold tabular-nums">{value}</dd>
		</div>
	);
}

function Probe({
	def,
	health,
	state,
	days,
}: {
	def: ServiceDefinition;
	health: ServiceHealth;
	state: ServiceState | null;
	days: DailyAgg[];
}) {
	const status = STATUS[health.status];
	const uptime = windowUptimePct(days.slice(-30));
	const ring = state?.latencyRing ?? [];

	return (
		<article className="rounded-xl border border-line bg-surface p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="font-semibold">{def.name}</h2>
					<p className="mt-0.5 text-xs text-muted">{def.technique}</p>
				</div>
				<p className="text-sm">
					<Status tone={status.tone}>{status.label}</Status>
				</p>
			</div>

			<dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
				<Stat
					label="Latency now"
					value={health.latencyMs != null ? `${fmt(health.latencyMs)} ms` : "—"}
				/>
				<Stat label="HTTP" value={String(health.statusCode ?? "—")} />
				<Stat
					label="Successful checks today"
					value={state ? `${state.today.up} of ${state.today.checks}` : "—"}
				/>
				<Stat
					label="30-day availability"
					value={uptime != null ? `${fmt(uptime)}%` : "—"}
				/>
			</dl>

			{health.message ? (
				<p className="mt-3 text-sm break-words">{health.message}</p>
			) : null}
			{state?.degradedSince && health.status !== "up" ? (
				<p className="mt-1 text-xs text-muted">
					Degraded since {utc(state.degradedSince)}
				</p>
			) : null}

			<div className="mt-4 flex flex-wrap items-end justify-between gap-3">
				{days.length ? (
					<UptimeBar days={days} />
				) : (
					<p className="text-xs text-muted">
						No completed days yet: the cron checks every 5 minutes and
						consolidates when the day rolls over (UTC).
					</p>
				)}
				{ring.length > 1 ? (
					<div className="flex items-center gap-2 text-xs text-muted">
						Recent latency <Sparkline values={ring} width={96} />
					</div>
				) : null}
			</div>

			<p className="mt-4 border-l-2 border-line pl-3 text-sm text-muted">
				{def.lesson}
			</p>
			<a
				href={def.url}
				className="mt-3 block font-mono text-xs break-all text-muted underline"
			>
				{def.url}
			</a>
		</article>
	);
}

export default function Probes({ loaderData }: Route.ComponentProps) {
	const { probes, checkedAt } = loaderData;

	return (
		<Shell lastUpdatedAt={checkedAt}>
			<PageHeader
				title="Real probes: synthetic monitoring"
				badge="Real data, from public endpoints"
			>
				A few checks against real services, each using a different technique.
				When a probe cannot see, the result is “no visibility”, never “down”.
			</PageHeader>

			<div className="mt-6 grid gap-4 lg:grid-cols-2">
				{probes.map((p) => (
					<Probe key={p.def.id} {...p} />
				))}
			</div>

			<p className="mt-6 max-w-3xl text-xs text-muted">
				In the bars, each column is a day and the color shows its worst state
				(green operational, yellow degraded, red down, gray no visibility).
				Availability is strict: it only counts what the probe saw working. Raw
				data at{" "}
				<a href="/api/state" className="underline">
					/api/state
				</a>{" "}
				and{" "}
				<a href="/api/history" className="underline">
					/api/history
				</a>
				.
			</p>
		</Shell>
	);
}
