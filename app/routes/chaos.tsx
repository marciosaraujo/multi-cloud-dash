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
	return [{ title: "Caos · Observability Lab" }];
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
		title: "O alerta que se cala sozinho",
		text: "Queda de 20 min que terminou há 30. A janela longa ainda está alta, mas a curta já zerou: ninguém é acordado à toa.",
		search: "?alvo=database&fora=1&dur=20&fim=30",
	},
	{
		title: "Estourando o budget",
		text: "Uma hora de banco fora consome mais que o budget de 30 dias.",
		search: "?alvo=database&fora=1&dur=60",
	},
	{
		title: "Vazamento lento",
		text: "1% de erros por 6 h não passa o limite rápido de 14,4×, mas a regra de 6 h pega.",
		search: "?alvo=payment&erro=1&dur=360",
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
			<PageHeader title="Caos: quebre a loja">
				Injete uma falha e veja o efeito aqui, na visão geral e nos SLOs. A
				falha fica na URL: dá para compartilhar o link, e ela não afeta outros
				visitantes.
			</PageHeader>
			<ScenarioPicker selection={selection} />

			{/* key: uncontrolled fields must reset when the URL changes */}
			<Form
				key={search}
				method="get"
				preventScrollReset
				className="mt-6 grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-3"
			>
				<Field label="Serviço">
					<select
						name="alvo"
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
				<Field label={`Latência multiplicada por (1 a ${LIMITS.latencyX})`}>
					<input
						type="number"
						name="lat"
						min={1}
						max={LIMITS.latencyX}
						defaultValue={fault?.latencyX ?? 1}
						className={field}
					/>
				</Field>
				<Field label="Erros adicionais (%)">
					<input
						type="number"
						name="erro"
						min={0}
						max={LIMITS.errorPct}
						defaultValue={fault?.errorPct ?? 0}
						className={field}
					/>
				</Field>
				<Field label="Duração">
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
				<Field label="Situação">
					<select
						name="fim"
						defaultValue={fault?.endedAgoMin ?? 0}
						className={field}
					>
						{ENDED_AGO.map((m) => (
							<option key={m} value={m}>
								{m ? `Terminou há ${m} min` : "Em andamento"}
							</option>
						))}
					</select>
				</Field>
				<label className="flex items-center gap-2 self-end py-2 text-sm">
					<input
						type="checkbox"
						name="fora"
						value="1"
						defaultChecked={fault?.down}
						className="size-4"
					/>
					Derrubar o serviço (timeout)
				</label>
				<div className="flex items-center gap-4 text-sm sm:col-span-3">
					<button
						type="submit"
						className="rounded-md bg-ink px-4 py-2 font-medium text-page"
					>
						Injetar falha
					</button>
					<Link to="/caos" preventScrollReset className="text-muted">
						Limpar
					</Link>
				</div>
			</Form>

			<section className="mt-8" aria-live="polite">
				<h2 className="text-sm font-semibold">Efeito agora</h2>
				<div className="mt-3 grid gap-4 sm:grid-cols-2">
					{slos.map((s) => (
						<Link
							key={s.id}
							to={{ pathname: "/slos", search }}
							className="rounded-xl border border-line bg-surface p-4 text-sm transition hover:border-muted"
						>
							<p className="font-medium">SLO de {s.name.toLowerCase()}</p>
							<p className="mt-1 text-muted">
								Budget restante:{" "}
								{s.budgetLeftPct.toLocaleString("pt-BR", {
									maximumFractionDigits: 1,
								})}
								%
							</p>
							<p className="mt-2">
								{s.firing ? (
									<Status tone="critical">
										Alertas disparando: {s.firing}
									</Status>
								) : (
									<Status tone="good">Nenhum alerta</Status>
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
						Ver nos golden signals
					</Link>
					{" · "}
					<Link to={{ pathname: "/traces", search }} className="underline">
						nos traces
					</Link>
					{" · "}
					<Link to={{ pathname: "/logs", search }} className="underline">
						nos logs
					</Link>
				</p>
			</section>

			<section className="mt-8">
				<h2 className="text-sm font-semibold">Experimentos sugeridos</h2>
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
