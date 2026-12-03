import { Link } from "react-router";
import type { Route } from "./+types/traces";
import { PageHeader } from "~/components/PageHeader";
import { ScenarioPicker } from "~/components/ScenarioPicker";
import { Shell } from "~/components/Shell";
import { Status } from "~/components/Status";
import { Waterfall } from "~/components/Waterfall";
import { chip } from "~/components/chip";
import { faultSearch, hhmmss, parseSelection } from "~/lib/sim";
import { TRACE_FILTERS, sampleTraces } from "~/lib/traces";

const LIST_SIZE = 25;

export function meta(_: Route.MetaArgs) {
	return [{ title: "Traces · Observability Lab" }];
}

export function loader({ request }: Route.LoaderArgs) {
	const url = new URL(request.url);
	const selection = parseSelection(url.searchParams);
	const show = url.searchParams.get("show") ?? "";
	const filter = Object.hasOwn(TRACE_FILTERS, show)
		? (show as keyof typeof TRACE_FILTERS)
		: "all";
	const { traces } = sampleTraces(selection.fault);
	const matching = traces.filter(TRACE_FILTERS[filter].match);
	const wanted = url.searchParams.get("trace");
	return {
		selection,
		filter,
		base: faultSearch(url.search),
		total: matching.length,
		list: matching.slice(0, LIST_SIZE).map(({ spans: _, ...rest }) => rest),
		selected: wanted
			? (traces.find((t) => t.traceId === wanted) ?? null)
			: (matching[0] ?? null),
		expired: wanted !== null && !traces.some((t) => t.traceId === wanted),
	};
}

function withParams(base: string, extra: Record<string, string>) {
	const params = new URLSearchParams(base);
	for (const [key, value] of Object.entries(extra)) params.set(key, value);
	return `?${params}`;
}

export default function Traces({ loaderData }: Route.ComponentProps) {
	const { selection, filter, base, total, list, selected, expired } =
		loaderData;

	return (
		<Shell>
			<PageHeader title="Traces: the path of a request">
				Metrics tell you something is slow; the trace shows where. Each bar is a
				span, one step of the request, and the indentation shows who called
				whom. The sample holds 4 requests per minute over the last hour.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			<nav aria-label="Filter" className="mt-6 flex flex-wrap gap-2 text-sm">
				{Object.entries(TRACE_FILTERS).map(([key, f]) => (
					<Link
						key={key}
						to={{ search: withParams(base, { show: key }) }}
						preventScrollReset
						aria-current={key === filter ? "true" : undefined}
						className={chip(key === filter)}
					>
						{f.label}
					</Link>
				))}
			</nav>

			<div className="mt-4 grid items-start gap-4 lg:grid-cols-[2fr_3fr]">
				<section
					aria-live="polite"
					className="rounded-xl border border-line bg-surface p-4 lg:order-2"
				>
					{selected ? (
						<>
							<h2 className="text-sm font-semibold">
								Trace at {hhmmss(selected.t)} UTC
							</h2>
							<p className="mt-1 mb-3 font-mono text-xs break-all text-muted">
								{selected.traceId}
							</p>
							<Waterfall trace={selected} />
							<p className="mt-4 text-sm">
								<Link
									to={{
										pathname: "/logs",
										search: withParams(base, { trace: selected.traceId }),
									}}
									className="underline"
								>
									View the logs for this trace
								</Link>
							</p>
						</>
					) : (
						<p className="text-sm text-muted">
							{expired
								? "This trace has left the 60-minute window. Pick another one from the list."
								: "No trace to show with this filter."}
						</p>
					)}
				</section>

				<section className="overflow-hidden rounded-xl border border-line bg-surface">
					<h2 className="px-4 py-3 text-xs text-muted">
						{total
							? `${list.length} most recent of ${total}`
							: "No sampled trace matches this filter"}
					</h2>
					<ul className="max-h-96 overflow-y-auto text-sm tabular-nums">
						{list.map((t) => {
							const active = t.traceId === selected?.traceId;
							return (
								<li key={t.traceId} className="border-t border-line">
									<Link
										to={{
											search: withParams(base, {
												show: filter,
												trace: t.traceId,
											}),
										}}
										preventScrollReset
										aria-current={active ? "true" : undefined}
										className={`flex items-center justify-between gap-3 px-4 py-2 hover:bg-white/5 ${active ? "bg-white/10" : ""}`}
									>
										<span>{hhmmss(t.t)}</span>
										<span className="font-mono text-xs text-muted">
											{t.traceId.slice(0, 8)}
										</span>
										<span className="ml-auto">
											{Math.round(t.durationMs).toLocaleString("en-US")} ms
										</span>
										<span className="w-16">
											{t.error ? (
												<Status tone="critical">error</Status>
											) : (
												<Status tone="good">ok</Status>
											)}
										</span>
									</Link>
								</li>
							);
						})}
					</ul>
				</section>
			</div>

			<p className="mt-6 max-w-3xl text-xs text-muted">
				In production you do not keep everything. Tail sampling decides after
				the request finishes, so that precisely the failed or slow traces are
				preserved.
			</p>
		</Shell>
	);
}
