// Simulated telemetry for a small shop. Every value is a pure function of
// (service, minute, scenario): no storage, and one visitor never affects another.

export const SCENARIOS = {
	normal: {
		label: "Normal",
		lesson:
			"Linha de base. O tráfego oscila ao longo do dia, mas latência, erros e saturação ficam estáveis. Sem conhecer o normal, não dá para reconhecer o anormal.",
	},
	latencia: {
		label: "Banco lento",
		lesson:
			"A latência sobe em todos os serviços, mas só o banco está saturado. O sintoma aparece no gateway; a causa está no fim da cadeia. Repare que os erros quase não mudam.",
	},
	erros: {
		label: "Pagamento com erros",
		lesson:
			"Os erros sobem no pagamento e em quem depende dele. O banco continua limpo. A latência não muda: um painel só de latência não veria este incidente.",
	},
	banco: {
		label: "Banco fora do ar",
		lesson:
			"Falha em cascata. Cada requisição espera o timeout de 2 s do banco e depois falha, então latência e erros sobem juntos em toda a cadeia.",
	},
} as const;

export type Scenario = keyof typeof SCENARIOS;

export function parseScenario(value: string | null): Scenario {
	return value && Object.hasOwn(SCENARIOS, value)
		? (value as Scenario)
		: "normal";
}

export const WINDOW_MIN = 60;
export const FAULT_MIN = 20; // the injected fault covers the last N minutes

const BASE_RPS = 120;
const TIMEOUT_MS = 2000;

// Ordered from the deepest dependency up: each service calls the one before it.
const CHAIN = [
	{
		id: "database",
		name: "Banco de dados",
		ownMs: 12,
		fanout: 3,
		capacityRps: 900,
		p95TargetMs: 50,
	},
	{
		id: "payment",
		name: "Pagamento",
		ownMs: 60,
		fanout: 1,
		capacityRps: 240,
		p95TargetMs: 250,
	},
	{
		id: "checkout",
		name: "Checkout",
		ownMs: 25,
		fanout: 1,
		capacityRps: 250,
		p95TargetMs: 320,
	},
	{
		id: "gateway",
		name: "API Gateway",
		ownMs: 8,
		fanout: 1,
		capacityRps: 260,
		p95TargetMs: 350,
	},
];

export interface Point {
	t: number; // epoch ms, start of the minute
	rps: number;
	errorPct: number;
	p50: number;
	p95: number;
	p99: number;
	saturationPct: number;
}

export type Health = "ok" | "alerta" | "critico";

export interface ServiceSeries {
	id: string;
	name: string;
	p95TargetMs: number;
	points: Point[];
}

// Deterministic noise in [1 - spread, 1 + spread].
function jitter(seed: number, spread: number): number {
	let x = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
	x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
	x = (x ^ (x >>> 16)) >>> 0;
	return 1 + (x / 0xffffffff - 0.5) * 2 * spread;
}

const round = (n: number, digits = 0) => Number(n.toFixed(digits));

export function simulate(
	scenario: Scenario,
	now: number = Date.now(),
): ServiceSeries[] {
	const lastMinute = Math.floor(now / 60_000) - 1; // last complete minute
	const series: ServiceSeries[] = CHAIN.map((s) => ({
		id: s.id,
		name: s.name,
		p95TargetMs: s.p95TargetMs,
		points: [],
	}));

	for (let i = 0; i < WINDOW_MIN; i++) {
		const minute = lastMinute - (WINDOW_MIN - 1) + i;
		const faulty = i >= WINDOW_MIN - FAULT_MIN;
		const hour = (minute / 60) % 24;
		const wave = 1 + 0.25 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
		const rps = BASE_RPS * wave * jitter(minute, 0.1);

		// What the dependency below costs the current service.
		let dep = { p50: 0, p95: 0, p99: 0, error: 0 };

		CHAIN.forEach((s, k) => {
			const seed = minute * 31 + k;
			let ownMs = s.ownMs * jitter(seed + 1, 0.08);
			let error = 0.001 * jitter(seed + 2, 0.5);
			let saturation = ((rps * s.fanout) / s.capacityRps) * 100;
			let timedOut = false;

			if (faulty && s.id === "database" && scenario === "latencia") {
				ownMs *= 20;
				saturation = 95 * jitter(seed + 3, 0.04);
			}
			if (faulty && s.id === "payment" && scenario === "erros") {
				error = 0.12 * jitter(seed + 4, 0.25);
			}
			if (faulty && s.id === "database" && scenario === "banco") {
				timedOut = true;
				error = 0.92 * jitter(seed + 5, 0.05);
				saturation = 100;
			}

			// Log-normal latency (sigma 0.45): p95 ≈ 2.1× and p99 ≈ 2.85× the median.
			// A timeout is a wall: every percentile lands on it.
			const own = timedOut
				? { p50: TIMEOUT_MS, p95: TIMEOUT_MS * 1.01, p99: TIMEOUT_MS * 1.03 }
				: { p50: ownMs, p95: ownMs * 2.1, p99: ownMs * 2.85 };

			// ponytail: percentiles don't really add; summing them is a teaching
			// approximation. Sample whole requests if traces ever need to match.
			dep = {
				p50: own.p50 + dep.p50,
				p95: own.p95 + dep.p95,
				p99: own.p99 + dep.p99,
				error: 1 - (1 - error) * (1 - dep.error),
			};

			series[k].points.push({
				t: minute * 60_000,
				rps: round(rps * s.fanout),
				errorPct: round(dep.error * 100, 2),
				p50: round(dep.p50),
				p95: round(dep.p95),
				p99: round(dep.p99),
				saturationPct: round(Math.min(100, saturation)),
			});
		});
	}

	return series.reverse(); // user-facing service first
}

export function healthOf(point: Point, p95TargetMs: number): Health {
	if (
		point.errorPct >= 5 ||
		point.saturationPct >= 90 ||
		point.p95 > p95TargetMs * 2
	)
		return "critico";
	if (
		point.errorPct >= 1 ||
		point.saturationPct >= 75 ||
		point.p95 > p95TargetMs
	)
		return "alerta";
	return "ok";
}

export const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);
