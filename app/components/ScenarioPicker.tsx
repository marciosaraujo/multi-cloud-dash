import { Link } from "react-router";
import {
	SCENARIOS,
	describeFault,
	type Scenario,
	type Selection,
} from "~/lib/sim";

const chip = (active: boolean) =>
	`rounded-md border px-3 py-1.5 transition ${active ? "border-ink bg-ink text-page" : "border-line text-muted hover:text-ink"}`;

// Preset links for the current page; the choice lives in the URL.
export function ScenarioPicker({ selection }: { selection: Selection }) {
	const { scenario, fault } = selection;
	return (
		<>
			<nav aria-label="Cenário" className="mt-6 flex flex-wrap gap-2 text-sm">
				{(Object.keys(SCENARIOS) as Scenario[]).map((key) => (
					<Link
						key={key}
						to={{ search: key === "normal" ? "" : `?cenario=${key}` }}
						preventScrollReset
						aria-current={key === scenario ? "true" : undefined}
						className={chip(key === scenario)}
					>
						{SCENARIOS[key].label}
					</Link>
				))}
				{scenario === "custom" ? (
					<span aria-current="true" className={chip(true)}>
						Personalizado
					</span>
				) : null}
			</nav>
			<p className="mt-3 max-w-3xl border-l-2 border-line pl-3 text-sm">
				{scenario === "custom"
					? describeFault(fault)
					: SCENARIOS[scenario].lesson}
			</p>
		</>
	);
}
