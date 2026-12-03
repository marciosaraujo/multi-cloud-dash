// Simulated telemetry for a small shop. Every value is a pure function of
// (service, minute, fault): no storage, and one visitor never affects another.

export const WINDOW_MIN = 60; // what the overview shows
// Longest fault (360) + oldest "ended N minutes ago" (120).
export const HISTORY_MIN = 480;
export const SLOW_MS = 400; // a request slower than this counts against the latency SLO

const BASE_RPS = 120;
const TIMEOUT_MS = 2000;
export const SIGMA = 0.45; // log-normal spread: p95 ≈ 2.1× and p99 ≈ 2.85× the median

// Ordered from the deepest dependency up: each service calls the one before it.
const CHAIN = [
	{
		id: "database",
		name: "Database",
		ownMs: 12,
		fanout: 3,
		capacityRps: 900,
		p95TargetMs: 50,
	},
	{
		id: "payment",
		name: "Payment",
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
] as const;

export type ServiceId = (typeof CHAIN)[number]["id"];

export const TARGETS = [...CHAIN].reverse().map(({ id, name }) => ({
	id,
	name,
}));

export interface Fault {
	target: ServiceId;
	latencyX: number; // multiplies the target's own latency
	errorPct: number; // errors added at the target
	down: boolean; // every call times out
	durationMin: number;
	endedAgoMin: number; // 0 = still going
}

export const LIMITS = { latencyX: 30, errorPct: 100 };
export const DURATIONS = [5, 20, 60, 180, 360];
export const ENDED_AGO = [0, 10, 30, 120];

const preset = (fault: Partial<Fault> & { target: ServiceId }): Fault => ({
	latencyX: 1,
	errorPct: 0,
	down: false,
	durationMin: 20,
	endedAgoMin: 0,
	...fault,
});

export const SCENARIOS = {
	normal: {
		label: "Normal",
		lesson:
			"Baseline. Traffic rises and falls during the day, but latency, errors and saturation stay stable. Without knowing what normal looks like, you cannot recognize abnormal.",
		fault: null,
	},
	latency: {
		label: "Slow database",
		lesson:
			"Latency rises in every service, but only the database is saturated. The symptom shows up at the gateway; the cause is at the end of the chain. Notice that errors barely change.",
		fault: preset({ target: "database", latencyX: 30 }),
	},
	errors: {
		label: "Payment errors",
		lesson:
			"Errors rise in payment and in everything that depends on it. The database stays clean. Latency does not change: a latency-only dashboard would miss this incident.",
		fault: preset({ target: "payment", errorPct: 12 }),
	},
	database: {
		label: "Database down",
		lesson:
			"Cascading failure. Every request waits for the 2 s database timeout and then fails, so latency and errors rise together across the whole chain.",
		fault: preset({ target: "database", down: true }),
	},
};

export type Scenario = keyof typeof SCENARIOS;

export interface Selection {
	scenario: Scenario | "custom";
	fault: Fault | null;
}

function intParam(
	value: string | null,
	min: number,
	max: number,
	fallback: number,
): number {
	const n = value ? Number(value) : NaN;
	return Number.isFinite(n)
		? Math.min(max, Math.max(min, Math.round(n)))
		: fallback;
}

function oneOf(value: string | null, allowed: number[], fallback: number) {
	const n = value ? Number(value) : NaN;
	return allowed.includes(n) ? n : fallback;
}

// The URL is the only input from outside: everything is clamped or whitelisted.
// `?target=` selects a custom fault; otherwise `?scenario=` picks a preset.
export function parseSelection(params: URLSearchParams): Selection {
	const target = params.get("target");
	if (target === null) {
		const key = params.get("scenario") ?? "";
		const scenario = Object.hasOwn(SCENARIOS, key)
			? (key as Scenario)
			: "normal";
		return { scenario, fault: SCENARIOS[scenario].fault };
	}

	const fault: Fault = {
		target: TARGETS.find((t) => t.id === target)?.id ?? "database",
		latencyX: intParam(params.get("lat"), 1, LIMITS.latencyX, 1),
		errorPct: intParam(params.get("error"), 0, LIMITS.errorPct, 0),
		down: params.get("down") === "1",
		durationMin: oneOf(params.get("dur"), DURATIONS, 20),
		endedAgoMin: oneOf(params.get("ended"), ENDED_AGO, 0),
	};
	const injectsNothing =
		!fault.down && fault.latencyX === 1 && fault.errorPct === 0;
	return { scenario: "custom", fault: injectsNothing ? null : fault };
}

const FAULT_PARAMS = [
	"scenario",
	"target",
	"lat",
	"error",
	"down",
	"dur",
	"ended",
];

// The part of a query string that selects the fault, without page filters.
export function faultSearch(search: string): string {
	const from = new URLSearchParams(search);
	const kept = new URLSearchParams(
		[...from].filter(([key]) => FAULT_PARAMS.includes(key)),
	).toString();
	return kept ? `?${kept}` : "";
}

export function describeFault(fault: Fault | null): string {
	if (!fault) return "No fault injected.";
	const name = TARGETS.find((t) => t.id === fault.target)?.name;
	const what = fault.down
		? "down"
		: [
				fault.latencyX > 1 ? `latency ${fault.latencyX}×` : null,
				fault.errorPct > 0 ? `${fault.errorPct}% errors` : null,
			]
				.filter(Boolean)
				.join(" and ");
	const when = fault.endedAgoMin
		? `ended ${fault.endedAgoMin} min ago`
		: "still ongoing";
	return `${name}: ${what}, for ${fault.durationMin} min, ${when}.`;
}

// First and last index of the fault inside a window of `length` minutes.
export function faultRange(
	fault: Fault | null,
	length: number,
): [number, number] | undefined {
	if (!fault) return undefined;
	const to = length - 1 - fault.endedAgoMin;
	if (to < 0) return undefined;
	return [Math.max(0, to - fault.durationMin + 1), to];
}

export interface Point {
	t: number; // epoch ms, start of the minute
	rps: number;
	errorPct: number;
	slowPct: number; // requests slower than SLOW_MS
	p50: number;
	p95: number;
	p99: number;
	saturationPct: number;
	// This service alone, without its dependencies.
	ownMs: number; // median
	ownError: number; // probability, 0–1
	timedOut: boolean;
}

export type Health = "ok" | "warning" | "critical";

export interface ServiceSeries {
	id: ServiceId;
	name: string;
	p95TargetMs: number;
	baseOwnMs: number;
	points: Point[];
}

// Deterministic "random" number in [0, 1] for a seed.
export function noise(seed: number): number {
	let x = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
	x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
	return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff;
}

// Deterministic noise in [1 - spread, 1 + spread].
const jitter = (seed: number, spread: number) =>
	1 + (noise(seed) - 0.5) * 2 * spread;

// P(X > limit) for a log-normal with the given median. JS has no erf; this is
// the Abramowitz–Stegun 7.1.26 approximation (error < 2e-7).
function fractionAbove(limit: number, median: number): number {
	const x = Math.log(limit / median) / SIGMA / Math.SQRT2;
	const t = 1 / (1 + 0.3275911 * Math.abs(x));
	const poly =
		t *
		(0.254829592 +
			t *
				(-0.284496736 +
					t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
	const erfc = poly * Math.exp(-x * x);
	return (x >= 0 ? erfc : 2 - erfc) / 2;
}

const round = (n: number, digits = 0) => Number(n.toFixed(digits));

export function simulate(
	fault: Fault | null,
	now: number = Date.now(),
	minutes: number = WINDOW_MIN,
): ServiceSeries[] {
	const lastMinute = Math.floor(now / 60_000) - 1; // last complete minute
	const range = faultRange(fault, minutes);
	const series: ServiceSeries[] = CHAIN.map((s) => ({
		id: s.id,
		name: s.name,
		p95TargetMs: s.p95TargetMs,
		baseOwnMs: s.ownMs,
		points: [],
	}));

	for (let i = 0; i < minutes; i++) {
		const minute = lastMinute - (minutes - 1) + i;
		const active = range !== undefined && i >= range[0] && i <= range[1];
		const hour = (minute / 60) % 24;
		const wave = 1 + 0.25 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
		const rps = BASE_RPS * wave * jitter(minute, 0.1);

		// What the dependency below costs the current service.
		let dep = { p50: 0, p95: 0, p99: 0, error: 0 };

		CHAIN.forEach((s, k) => {
			const seed = minute * 31 + k;
			let ownMs = s.ownMs * jitter(seed + 1, 0.08);
			let error = 0.0001 * jitter(seed + 2, 0.5);
			let saturation = ((rps * s.fanout) / s.capacityRps) * 100;
			let timedOut = false;

			if (active && fault?.target === s.id) {
				if (fault.down) {
					timedOut = true;
					error = 0.92 * jitter(seed + 5, 0.05);
					saturation = 100;
				} else {
					ownMs *= fault.latencyX;
					error += (fault.errorPct / 100) * jitter(seed + 4, 0.25);
					// Slow calls pile up: 20× or worse pins the resource at ~95%.
					const pressure = Math.min(1, (fault.latencyX - 1) / 19);
					saturation += (95 * jitter(seed + 3, 0.04) - saturation) * pressure;
				}
			}

			// A timeout is a wall: every percentile lands on it.
			const own = timedOut
				? { p50: TIMEOUT_MS, p95: TIMEOUT_MS * 1.01, p99: TIMEOUT_MS * 1.03 }
				: { p50: ownMs, p95: ownMs * 2.1, p99: ownMs * 2.85 };

			// ponytail: percentiles don't really add; summing them is a teaching
			// approximation, so sampled traces only roughly match these numbers.
			dep = {
				p50: own.p50 + dep.p50,
				p95: own.p95 + dep.p95,
				p99: own.p99 + dep.p99,
				error: 1 - (1 - Math.min(1, error)) * (1 - dep.error),
			};
			const alone = {
				ownMs: own.p50,
				ownError: Math.min(1, error),
				timedOut,
			};

			series[k].points.push({
				t: minute * 60_000,
				rps: round(rps * s.fanout),
				errorPct: round(dep.error * 100, 2),
				slowPct: round(fractionAbove(SLOW_MS, dep.p50) * 100, 3),
				p50: round(dep.p50),
				p95: round(dep.p95),
				p99: round(dep.p99),
				saturationPct: round(Math.min(100, saturation)),
				...alone,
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
		return "critical";
	if (
		point.errorPct >= 1 ||
		point.saturationPct >= 75 ||
		point.p95 > p95TargetMs
	)
		return "warning";
	return "ok";
}

export const hhmm = (t: number) => new Date(t).toISOString().slice(11, 16);
export const hhmmss = (t: number | string) =>
	new Date(t).toISOString().slice(11, 19);
