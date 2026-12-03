import { Form, Link, useLocation } from "react-router";
import type { Route } from "./+types/logs";
import { PageHeader } from "~/components/PageHeader";
import { ScenarioPicker } from "~/components/ScenarioPicker";
import { Shell } from "~/components/Shell";
import { Status } from "~/components/Status";
import { TARGETS, faultSearch, hhmmss, parseSelection } from "~/lib/sim";
import { logsOf, sampleTraces, type LogLine } from "~/lib/traces";

const PAGE_SIZE = 100;

const LEVELS = {
	all: { label: "All", levels: ["info", "warn", "error"] },
	warn: { label: "Warn and error", levels: ["warn", "error"] },
	error: { label: "Errors only", levels: ["error"] },
};

const TONE = { info: "good", warn: "warning", error: "critical" } as const;

export function meta(_: Route.MetaArgs) {
	return [{ title: "Logs · Observability Lab" }];
}

export function loader({ request }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const selection = parseSelection(url.searchParams);
	const requested = url.searchParams.get("level") ?? "";
	const level = Object.hasOwn(LEVELS, requested)
		? (requested as keyof typeof LEVELS)
		: "all";
	const service =
		TARGETS.find((t) => t.id === url.searchParams.get("service"))?.id ?? "";
	const trace = (url.searchParams.get("trace") ?? "").trim().slice(0, 32);

	const { traces, services } = sampleTraces(selection.fault);
	const matching = traces
		.filter((t) => !trace || t.traceId.startsWith(trace))
		.flatMap((t) => logsOf(t, services))
		.filter(
			(l) =>
				LEVELS[level].levels.includes(l.level) &&
				(!service || l.service === service),
		)
		.sort((a, b) => b.time.localeCompare(a.time));
	// A single request reads better as a story, oldest first.
	if (trace) matching.reverse();

	return {
		selection,
		level,
		service,
		trace,
		base: faultSearch(url.search),
		total: matching.length,
		lines: matching.slice(0, PAGE_SIZE),
	};
}

const field =
	"mt-1 w-full rounded-md border border-line bg-page px-3 py-2 text-sm";

function Line({ line, base }: { line: LogLine; base: string }) {
	const params = new URLSearchParams(base);
	params.set("trace", line.trace_id);

	return (
		<li className="border-t border-line first:border-0">
			<details>
				<summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 hover:bg-white/5">
					<span className="tabular-nums">{hhmmss(line.time)}</span>
					<span className="w-16">
						<Status tone={TONE[line.level]}>{line.level}</Status>
					</span>
					<span className="w-20 text-muted">{line.service}</span>
					<span className="min-w-0 flex-1 basis-48">{line.msg}</span>
					<span className="font-mono text-xs text-muted">
						{line.trace_id.slice(0, 8)}
					</span>
				</summary>
				<div className="px-4 pb-3">
					<pre className="overflow-x-auto rounded-md bg-page p-3 font-mono text-xs">
						{JSON.stringify(line, null, 2)}
					</pre>
					<Link
						to={{ pathname: "/traces", search: `?${params}` }}
						className="mt-2 inline-block text-xs underline"
					>
						Open the trace
					</Link>
				</div>
			</details>
		</li>
	);
}

export default function Logs({ loaderData }: Route.ComponentProps) {
	const { selection, level, service, trace, base, total, lines } = loaderData;
	const { search } = useLocation();

	return (
		<Shell>
			<PageHeader title="Structured logs">
				Each line is JSON with fixed fields, so you can filter by level, service
				or request without hunting through text. The trace_id links the line to
				its trace. Click a line to see the JSON.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{/* key: uncontrolled fields must reset when the URL changes */}
			<Form
				key={search}
				method="get"
				preventScrollReset
				className="mt-6 grid items-end gap-3 rounded-xl border border-line bg-surface p-4 text-xs text-muted sm:grid-cols-[1fr_1fr_2fr_auto]"
			>
				{[...new URLSearchParams(base)].map(([name, value]) => (
					<input key={name} type="hidden" name={name} value={value} />
				))}
				<label>
					Level{" "}
					<select name="level" defaultValue={level} className={field}>
						{Object.entries(LEVELS).map(([key, l]) => (
							<option key={key} value={key}>
								{l.label}
							</option>
						))}
					</select>
				</label>
				<label>
					Service{" "}
					<select name="service" defaultValue={service} className={field}>
						<option value="">All</option>
						{TARGETS.map((t) => (
							<option key={t.id} value={t.id}>
								{t.name}
							</option>
						))}
					</select>
				</label>
				<label>
					trace_id (or its beginning)
					<input
						name="trace"
						defaultValue={trace}
						maxLength={32}
						className={`${field} font-mono`}
					/>
				</label>
				<div className="flex items-center gap-3 text-sm">
					<button
						type="submit"
						className="rounded-md bg-ink px-4 py-2 font-medium text-page"
					>
						Filter
					</button>
					<Link to={{ search: base }} preventScrollReset>
						Clear
					</Link>
				</div>
			</Form>

			<p className="mt-4 text-xs text-muted" aria-live="polite">
				{total
					? `Showing ${lines.length} of ${total} lines, ${trace ? "oldest first" : "newest first"} (UTC).`
					: "No sampled line from the last hour matches these filters."}
			</p>
			{lines.length ? (
				<ul className="mt-2 rounded-xl border border-line bg-surface text-sm">
					{lines.map((line) => (
						<Line key={line.span_id} line={line} base={base} />
					))}
				</ul>
			) : null}
		</Shell>
	);
}
