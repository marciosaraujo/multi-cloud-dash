// SLI, error budget and multi-window burn-rate alerts (Google SRE Workbook,
// "Alerting on SLOs"). Pure functions over simulated points.
import type { Point } from "./sim";

const BUDGET_DAYS = 30;
const BUDGET_MIN = BUDGET_DAYS * 24 * 60;
const CHART_MIN = 360;

export const SLOS = [
	{
		id: "disponibilidade",
		name: "Disponibilidade",
		sli: "Requisições respondidas sem erro",
		target: 0.999,
		bad: (p: Point) => p.errorPct / 100,
	},
	{
		id: "latencia",
		name: "Latência",
		sli: "Requisições respondidas em até 400 ms",
		target: 0.99,
		bad: (p: Point) => p.slowPct / 100,
	},
];

export type Slo = (typeof SLOS)[number];

export const POLICIES = [
	{ action: "Acordar alguém", longMin: 60, shortMin: 5, burn: 14.4 },
	{ action: "Acordar alguém", longMin: 360, shortMin: 30, burn: 6 },
	{ action: "Abrir ticket", longMin: 4320, shortMin: 360, burn: 1 },
];

function weighted(points: Point[], slo: Slo) {
	let bad = 0;
	let requests = 0;
	for (const p of points) {
		bad += slo.bad(p) * p.rps;
		requests += p.rps;
	}
	return { bad, requests };
}

// Bad-request ratio over the `minutes` that ended `endAgo` minutes ago.
// ponytail: anything older than the simulated points is assumed to be at the
// baseline ratio; simulate further back if old incidents need to count.
function badRatio(
	points: Point[],
	baseline: number,
	slo: Slo,
	minutes: number,
	endAgo = 0,
): number {
	const end = points.length - endAgo;
	const inside = points.slice(Math.max(0, end - minutes), end);
	const { bad, requests } = weighted(inside, slo);
	const missing = (minutes - inside.length) * (requests / inside.length || 0);
	return (bad + baseline * missing) / (requests + missing);
}

export function evaluate(points: Point[], normal: Point[], slo: Slo) {
	const budget = 1 - slo.target;
	const base = weighted(normal, slo);
	const baseline = base.bad / base.requests;
	const burn = (minutes: number, endAgo = 0) =>
		badRatio(points, baseline, slo, minutes, endAgo) / budget;

	const month = badRatio(points, baseline, slo, BUDGET_MIN);
	const chart = points.slice(-CHART_MIN);
	const slide = (minutes: number) =>
		chart.map((_, i) => +burn(minutes, chart.length - 1 - i).toFixed(1));

	return {
		sliPct: (1 - month) * 100,
		budgetUsedPct: (month / budget) * 100,
		budgetMinutes: BUDGET_MIN * budget, // as minutes of total outage
		alerts: POLICIES.map((p) => {
			const longBurn = burn(p.longMin);
			const shortBurn = burn(p.shortMin);
			// Both windows must agree: the long one proves it matters, the short
			// one proves it is still happening.
			return {
				...p,
				longBurn,
				shortBurn,
				firing: longBurn >= p.burn && shortBurn >= p.burn,
			};
		}),
		times: chart.map((p) => p.t),
		burn5m: slide(5),
		burn1h: slide(60),
	};
}

export type SloReport = ReturnType<typeof evaluate>;

// Plain data (no functions), ready to be returned from a route loader.
export function evaluateAll(points: Point[], normal: Point[]) {
	return SLOS.map((slo) => ({
		id: slo.id,
		name: slo.name,
		sli: slo.sli,
		target: slo.target,
		...evaluate(points, normal, slo),
	}));
}
