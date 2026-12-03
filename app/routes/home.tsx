import { useEffect } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/home";
import { Shell } from "~/components/Shell";
import { TimeChart } from "~/components/TimeChart";
import {
	FAULT_MIN,
	SCENARIOS,
	WINDOW_MIN,
	healthOf,
	hhmm,
	parseScenario,
	simulate,
	type Health,
	type Scenario,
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
	const scenario = parseScenario(
		new URL(request.url).searchParams.get("cenario"),
	);
	return { scenario, services: simulate(scenario) };
}

const HEALTH: Record<Health, { icon: string; label: string; color: string }> = {
	ok: { icon: "●", label: "Saudável", color: "text-good" },
	alerta: { icon: "▲", label: "Alerta", color: "text-warning" },
	critico: { icon: "■", label: "Crítico", color: "text-critical" },
};

function HealthTag({ health }: { health: Health }) {
	const h = HEALTH[health];
	return (
		<span className="inline-flex items-center gap-1.5 whitespace-nowrap">
			<span aria-hidden="true" className={h.color}>
				{h.icon}
			</span>
			{h.label}
		</span>
	);
}

const fmt = (v: number) => v.toLocaleString("pt-BR");

export default function Home({ loaderData }: Route.ComponentProps) {
	const { scenario, services } = loaderData;
	const [gateway] = services;
	const points = gateway.points;
	const times = points.map((p) => p.t);
	const faultFrom = scenario === "normal" ? undefined : WINDOW_MIN - FAULT_MIN;
	const chart = { times, faultFrom };

	// New simulated minute every 60s; poll a bit faster than that.
	const { revalidate } = useRevalidator();
	useEffect(() => {
		const id = setInterval(revalidate, 20_000);
		return () => clearInterval(id);
	}, [revalidate]);

	return (
		<Shell lastUpdatedAt={new Date(times[times.length - 1]).toISOString()}>
			<p className="inline-block rounded-md border border-line px-2 py-0.5 text-xs text-muted">
				Dados simulados, para demonstração
			</p>
			<h1 className="mt-3 text-2xl font-semibold tracking-tight">
				Os 4 golden signals de uma loja
			</h1>
			<p className="mt-2 max-w-2xl text-sm text-muted">
				Uma requisição passa por API Gateway → Checkout → Pagamento → Banco de
				dados. Os gráficos mostram o que o usuário sente no gateway nos últimos{" "}
				{WINDOW_MIN} minutos. Escolha um cenário e compare.
			</p>

			<nav aria-label="Cenário" className="mt-6 flex flex-wrap gap-2 text-sm">
				{(Object.keys(SCENARIOS) as Scenario[]).map((key) => (
					<Link
						key={key}
						to={key === "normal" ? "/" : `/?cenario=${key}`}
						preventScrollReset
						aria-current={key === scenario ? "true" : undefined}
						className={`rounded-md border px-3 py-1.5 transition ${key === scenario ? "border-ink bg-ink text-page" : "border-line text-muted hover:text-ink"}`}
					>
						{SCENARIOS[key].label}
					</Link>
				))}
			</nav>
			<p className="mt-3 max-w-3xl border-l-2 border-line pl-3 text-sm">
				{SCENARIOS[scenario].lesson}
			</p>

			{/* key: a new scenario resets any open tooltip */}
			<div key={scenario} className="mt-6 grid gap-4 lg:grid-cols-2">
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
				<div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
					<table className="w-full text-left text-sm tabular-nums">
						<thead className="text-xs text-muted">
							<tr>
								{["Serviço", "Estado", "p95 (meta)", "Erros", "Saturação"].map(
									(h) => (
										<th key={h} className="px-4 py-2.5 font-medium">
											{h}
										</th>
									),
								)}
							</tr>
						</thead>
						<tbody>
							{services.map((s) => {
								const p = s.points[s.points.length - 1];
								return (
									<tr key={s.id} className="border-t border-line">
										<th className="px-4 py-2.5 font-medium">{s.name}</th>
										<td className="px-4 py-2.5">
											<HealthTag health={healthOf(p, s.p95TargetMs)} />
										</td>
										<td className="px-4 py-2.5 whitespace-nowrap">
											{fmt(p.p95)} ms{" "}
											<span className="text-muted">({fmt(s.p95TargetMs)})</span>
										</td>
										<td className="px-4 py-2.5">{fmt(p.errorPct)}%</td>
										<td className="px-4 py-2.5">{fmt(p.saturationPct)}%</td>
									</tr>
								);
							})}
						</tbody>
					</table>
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
