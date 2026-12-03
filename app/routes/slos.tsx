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
	v.toLocaleString("pt-BR", { maximumFractionDigits: digits });

function span(minutes: number) {
	if (minutes >= 1440) return `${minutes / 1440} dias`;
	return minutes >= 60 ? `${minutes / 60} h` : `${minutes} min`;
}

function BudgetMeter({ usedPct }: { usedPct: number }) {
	const left = 100 - usedPct;
	const fill =
		left < 20 ? "bg-critical" : left < 50 ? "bg-warning" : "bg-series-1";
	return (
		<div>
			<p className="text-xs text-muted">Error budget restante</p>
			<p className="mt-1 text-3xl font-semibold">{fmt(left)}%</p>
			<div className="mt-2 h-2 overflow-hidden rounded-full bg-line">
				<div
					className={`h-full rounded-full ${fill}`}
					style={{ width: `${Math.max(0, left)}%` }}
				/>
			</div>
			{left < 0 ? (
				<p className="mt-2 text-xs">
					<Status tone="critical">Budget estourado: o SLO foi violado</Status>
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
							"Se disparar",
							"Janela longa",
							"Janela curta",
							"Limite",
							"Estado",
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
								<span className="text-muted">em {span(a.longMin)}</span>
							</td>
							<td className="px-4 py-2.5">
								{fmt(a.shortBurn)}×{" "}
								<span className="text-muted">em {span(a.shortMin)}</span>
							</td>
							<td className="px-4 py-2.5">≥ {fmt(a.burn)}×</td>
							<td className="px-4 py-2.5">
								{a.firing ? (
									<Status tone="critical">Disparando</Status>
								) : (
									<Status tone="good">Quieto</Status>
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
			<PageHeader title="SLOs, error budget e alertas">
				O SLI é o que se mede; o SLO é a meta para 30 dias; o error budget é o
				quanto se pode falhar sem descumprir a meta. Burn rate é a velocidade
				desse gasto: 1× consome o budget exatamente em 30 dias.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{reports.map((r) => (
				<section key={r.id} className="mt-8">
					<h2 className="text-lg font-semibold">{r.name}</h2>
					<p className="mt-1 text-sm text-muted">
						SLI: {r.sli.toLowerCase()}, medidas no gateway. SLO:{" "}
						{fmt(r.target * 100)}% em 30 dias.
					</p>

					<div className="mt-3 grid gap-4 sm:grid-cols-2">
						<div className="rounded-xl border border-line bg-surface p-4">
							<p className="text-xs text-muted">SLI nos últimos 30 dias</p>
							<p className="mt-1 text-3xl font-semibold">{fmt(r.sliPct, 3)}%</p>
							<p className="mt-2 text-xs">
								{r.sliPct >= r.target * 100 ? (
									<Status tone="good">Dentro da meta</Status>
								) : (
									<Status tone="critical">Abaixo da meta</Status>
								)}
							</p>
						</div>
						<div className="rounded-xl border border-line bg-surface p-4">
							<BudgetMeter usedPct={r.budgetUsedPct} />
							<p className="mt-2 text-xs text-muted">
								O budget inteiro equivale a {fmt(r.budgetMinutes)} min de falha
								total em 30 dias.
							</p>
						</div>
					</div>

					<div className="mt-4">
						<Alerts alerts={r.alerts} />
					</div>

					<div key={selection.scenario} className="mt-4">
						<TimeChart
							title={`Burn rate de ${r.name.toLowerCase()}, últimas 6 h`}
							hint="A janela curta reage rápido e se recupera rápido; a longa ignora picos passageiros."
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
				Um alerta só dispara quando as duas janelas passam do limite: a longa
				mostra que o gasto é relevante, a curta que ele ainda está acontecendo.
				O laboratório simula as últimas {HISTORY_MIN / 60} horas e considera
				normal o restante dos 30 dias.
			</p>
		</Shell>
	);
}
