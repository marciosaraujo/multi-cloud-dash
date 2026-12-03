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
	const ver = url.searchParams.get("ver") ?? "";
	const filter = Object.hasOwn(TRACE_FILTERS, ver)
		? (ver as keyof typeof TRACE_FILTERS)
		: "todos";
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
			<PageHeader title="Traces: o caminho de uma requisição">
				Métricas dizem que algo está lento; o trace mostra onde. Cada barra é um
				span, ou seja, uma etapa da requisição, e o recuo mostra quem chamou
				quem. A amostra tem 4 requisições por minuto na última hora.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			<nav aria-label="Filtro" className="mt-6 flex flex-wrap gap-2 text-sm">
				{Object.entries(TRACE_FILTERS).map(([key, f]) => (
					<Link
						key={key}
						to={{ search: withParams(base, { ver: key }) }}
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
								Trace das {hhmmss(selected.t)} UTC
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
									Ver os logs deste trace
								</Link>
							</p>
						</>
					) : (
						<p className="text-sm text-muted">
							{expired
								? "Esse trace saiu da janela de 60 minutos. Escolha outro na lista."
								: "Nenhum trace para mostrar com este filtro."}
						</p>
					)}
				</section>

				<section className="overflow-hidden rounded-xl border border-line bg-surface">
					<h2 className="px-4 py-3 text-xs text-muted">
						{total
							? `${list.length} mais recentes de ${total}`
							: "Nenhum trace na amostra com este filtro"}
					</h2>
					<ul className="max-h-96 overflow-y-auto text-sm tabular-nums">
						{list.map((t) => {
							const active = t.traceId === selected?.traceId;
							return (
								<li key={t.traceId} className="border-t border-line">
									<Link
										to={{
											search: withParams(base, {
												ver: filter,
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
											{Math.round(t.durationMs).toLocaleString("pt-BR")} ms
										</span>
										<span className="w-16">
											{t.error ? (
												<Status tone="critical">erro</Status>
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
				Em produção não se guarda tudo. A estratégia de amostragem por cauda
				(tail sampling) decide depois que a requisição termina, para preservar
				justamente os traces com erro ou lentos.
			</p>
		</Shell>
	);
}
