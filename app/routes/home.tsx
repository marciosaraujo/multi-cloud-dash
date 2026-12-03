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
		{ title: "Visão geral · Observability Lab" },
		{
			name: "description",
			content:
				"Laboratório de observabilidade com telemetria simulada: golden signals e falhas injetadas.",
		},
	];
}

export function loader({ request }: Route.LoaderArgs) {
	const selection = parseSelection(new URL(request.url).searchParams);
	return { selection, services: simulate(selection.fault) };
}

const fmt = (v: number) => v.toLocaleString("pt-BR");

export default function Home({ loaderData }: Route.ComponentProps) {
	const { selection, services } = loaderData;
	const [gateway] = services;
	const points = gateway.points;
	const times = points.map((p) => p.t);
	const chart = { times, fault: faultRange(selection.fault, WINDOW_MIN) };
	useAutoRefresh();

	return (
		<Shell lastUpdatedAt={new Date(times[times.length - 1]).toISOString()}>
			<PageHeader title="Os 4 golden signals de uma loja">
				Uma requisição passa por API Gateway → Checkout → Pagamento → Banco de
				dados. Os gráficos mostram o que o usuário sente no gateway nos últimos{" "}
				{WINDOW_MIN} minutos. Escolha um cenário ou monte o seu na página Caos.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{/* key: a new scenario resets any open tooltip */}
			<div key={selection.scenario} className="mt-6 grid gap-4 lg:grid-cols-2">
				<TimeChart
					{...chart}
					title="Latência"
					hint="Quanto demora. p95 = 95% das requisições são mais rápidas que isso."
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
					title="Tráfego"
					hint="Quanta demanda chega ao sistema."
					unit="req/s"
					series={[
						{
							label: "Requisições",
							color: "series-1",
							values: points.map((p) => p.rps),
						},
					]}
				/>
				<TimeChart
					{...chart}
					title="Erros"
					hint="Fração das requisições que falham."
					unit="%"
					series={[
						{
							label: "Taxa de erro",
							color: "series-1",
							values: points.map((p) => p.errorPct),
						},
					]}
				/>
				<TimeChart
					{...chart}
					title="Saturação"
					hint="Quão perto do limite está o recurso mais cheio da cadeia."
					unit="%"
					series={[
						{
							label: "Pior serviço",
							color: "series-1",
							values: times.map((_, i) =>
								Math.max(...services.map((s) => s.points[i].saturationPct)),
							),
						},
					]}
				/>
			</div>

			<section className="mt-8">
				<h2 className="text-sm font-semibold">Onde está o problema?</h2>
				<p className="mt-1 text-xs text-muted">
					Último minuto, do usuário até a dependência mais profunda. Latência e
					erros incluem o que vem das dependências.
				</p>
				<div className="mt-3">
					<ServiceTable services={services} />
				</div>
			</section>

			<details className="mt-6 text-sm">
				<summary className="cursor-pointer text-muted">
					Ver os dados do gateway em tabela
				</summary>
				<div className="mt-3 max-h-80 overflow-auto rounded-xl border border-line bg-surface">
					<table className="w-full text-right tabular-nums">
						<thead className="text-xs text-muted">
							<tr>
								{["UTC", "p50 ms", "p95 ms", "p99 ms", "req/s", "erros %"].map(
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
