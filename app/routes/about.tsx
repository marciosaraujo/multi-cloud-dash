import { Link } from "react-router";
import type { Route } from "./+types/about";
import { Shell } from "~/components/Shell";

export function meta(_: Route.MetaArgs) {
	return [
		{ title: "Sobre · Observability Lab" },
		{
			name: "description",
			content: "O que o Observability Lab demonstra e como foi construído.",
		},
	];
}

const CONCEPTS = [
	{
		to: "/",
		page: "Visão geral",
		text: "Os 4 golden signals: latência (p50, p95, p99), tráfego, erros e saturação.",
	},
	{
		to: "/slos",
		page: "SLOs",
		text: "SLI, SLO, error budget e alertas por burn rate com janela longa e curta.",
	},
	{
		to: "/traces",
		page: "Traces",
		text: "Waterfall de spans, tempo próprio, origem do erro e amostragem.",
	},
	{
		to: "/logs",
		page: "Logs",
		text: "Logs estruturados em JSON, correlacionados pelo trace_id.",
	},
	{
		to: "/caos",
		page: "Caos",
		text: "Injeção de falhas para ver o efeito nos outros painéis.",
	},
	{
		to: "/sondas",
		page: "Sondas reais",
		text: "Monitoria sintética e as armadilhas que geram falso positivo.",
	},
];

export default function About() {
	return (
		<Shell>
			<h1 className="text-2xl font-semibold tracking-tight">
				Sobre o laboratório
			</h1>
			<p className="mt-2 max-w-2xl text-sm text-muted">
				Um projeto de demonstração para explicar conceitos de observabilidade
				com exemplos que dá para quebrar sem medo. Não é uma ferramenta de
				monitoração para produção.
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
				<h2 className="font-semibold">O que é simulado e o que é real</h2>
				<p>
					A loja (API Gateway, Checkout, Pagamento e Banco de dados) não existe.
					Métricas, traces e logs são calculados a partir do horário e da falha
					escolhida na URL, sem banco de dados. Os percentis dos serviços são
					somados ao longo da cadeia, uma simplificação didática.
				</p>
				<p>
					Só a página de sondas faz chamadas de verdade. Um cron no Cloudflare
					Workers repete as checagens a cada 5 minutos e guarda o resultado no
					Workers KV.
				</p>
				<h2 className="pt-3 font-semibold">Tecnologia</h2>
				<p>
					React Router 7 com renderização no servidor, TypeScript, Tailwind CSS
					4 e Cloudflare Workers. Os gráficos são SVG, sem biblioteca.
				</p>
			</section>
		</Shell>
	);
}
