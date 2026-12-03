import { Link } from "react-router";
import type { Route } from "./+types/about";
import { Shell } from "~/components/Shell";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "About · Observability Lab" },
		{
			name: "description",
			content: "What the Observability Lab demonstrates and how it was built.",
		},
	];
}

const CONCEPTS = [
	{
		to: "/",
		page: "Overview",
		text: "The 4 golden signals: latency (p50, p95, p99), traffic, errors and saturation.",
	},
	{
		to: "/slos",
		page: "SLOs",
		text: "SLI, SLO, error budget and burn-rate alerts with a long and a short window.",
	},
	{
		to: "/traces",
		page: "Traces",
		text: "Span waterfall, self time, where the error starts, and sampling.",
	},
	{
		to: "/logs",
		page: "Logs",
		text: "Structured JSON logs, correlated by trace_id.",
	},
	{
		to: "/chaos",
		page: "Chaos",
		text: "Fault injection, to watch the effect on the other dashboards.",
	},
	{
		to: "/probes",
		page: "Real probes",
		text: "Synthetic monitoring and the traps that cause false positives.",
	},
];

export default function About() {
	return (
		<Shell>
			<h1 className="text-2xl font-semibold tracking-tight">About the lab</h1>
			<p className="mt-2 max-w-2xl text-sm text-muted">
				A demo project that explains observability concepts with examples you
				can safely break. It is not a production monitoring tool.
			</p>

			<ul className="mt-6 grid gap-3 sm:grid-cols-2">
				{CONCEPTS.map((c) => (
					<li key={c.to}>
						<Link
							to={c.to}
							className="block h-full rounded-xl border border-line bg-surface p-4 transition hover:border-muted"
						>
							<p className="font-medium">{c.page}</p>
							<p className="mt-1 text-sm text-muted">{c.text}</p>
						</Link>
					</li>
				))}
			</ul>

			<section className="mt-8 max-w-3xl space-y-3 text-sm">
				<h2 className="font-semibold">What is simulated and what is real</h2>
				<p>
					The shop (API Gateway, Checkout, Payment and Database) does not exist.
					Metrics, traces and logs are computed from the current time and the
					fault chosen in the URL, with no database. Percentiles are summed
					along the service chain, a teaching simplification.
				</p>
				<p>
					Only the probes page makes real calls. A Cloudflare Workers cron
					repeats the checks every 5 minutes and stores the results in Workers
					KV.
				</p>
				<h2 className="pt-3 font-semibold">Technology</h2>
				<p>
					React Router 7 with server-side rendering, TypeScript, Tailwind CSS 4
					and Cloudflare Workers. The charts are plain SVG, with no library.
				</p>
			</section>
		</Shell>
	);
}
