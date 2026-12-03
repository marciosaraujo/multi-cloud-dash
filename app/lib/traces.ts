// Sampled requests through the shop: each trace is a tree of spans, and each
// span writes one structured log line carrying the same trace_id.
import {
	SIGMA,
	SLOW_MS,
	noise,
	simulate,
	type Fault,
	type ServiceId,
	type ServiceSeries,
} from "./sim.ts";

const PER_MINUTE = 4;
const DB_QUERIES = 3; // the database receives 3× the traffic of the others

export interface Span {
	spanId: string;
	service: ServiceId;
	name: string;
	depth: number;
	startMs: number; // from the start of the trace
	durationMs: number;
	selfMs: number; // duration minus the time spent in child spans
	error: boolean;
	origin: boolean; // failed on its own, not because a child failed
}

export interface Trace {
	traceId: string;
	t: number; // epoch ms
	durationMs: number;
	error: boolean;
	spans: Span[]; // root first, in call order
}

export interface LogLine {
	time: string;
	level: "info" | "warn" | "error";
	service: ServiceId;
	msg: string;
	trace_id: string;
	span_id: string;
	duration_ms: number;
}

const hex = (seed: number, words: number) =>
	Array.from({ length: words }, (_, i) =>
		Math.floor(noise(seed + i * 7919) * 0xffffffff)
			.toString(16)
			.padStart(8, "0"),
	).join("");

// Log-normal sample around a median (Box–Muller).
function sample(median: number, seed: number): number {
	const u = Math.max(noise(seed), 1e-9);
	const z =
		Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * noise(seed + 1));
	return median * Math.exp(SIGMA * z);
}

// `chain` is ordered from the user-facing service down to the database.
function buildTrace(chain: ServiceSeries[], i: number, k: number): Trace {
	const minuteStart = chain[0].points[i].t;
	const seed = Math.imul(minuteStart / 60_000, 1009) + k * 101;
	const spans: Span[] = [];

	function call(level: number, startMs: number): Span[] {
		const service = chain[level];
		const point = service.points[i];
		const isDatabase = level === chain.length - 1;
		const calls = isDatabase && !point.timedOut ? DB_QUERIES : 1;
		const made: Span[] = [];
		let cursor = startMs;

		for (let q = 0; q < calls; q++) {
			const s = seed + level * 17 + q * 5;
			const own = point.timedOut
				? point.ownMs * (1 + noise(s) * 0.02)
				: sample(point.ownMs / calls, s);
			const span: Span = {
				spanId: hex(s + 3, 2),
				service: service.id,
				name: isDatabase
					? point.timedOut
						? "SELECT orders"
						: `SELECT orders (${q + 1}/${DB_QUERIES})`
					: service.name,
				depth: level,
				startMs: cursor,
				durationMs: own,
				selfMs: own,
				error: false,
				origin: false,
			};
			spans.push(span);
			made.push(span);

			// ownError is per request; spread it over the queries that make it up.
			span.origin = noise(s + 2) < 1 - (1 - point.ownError) ** (1 / calls);
			if (!isDatabase) {
				// Half of the own work happens before calling the dependency.
				const children = call(level + 1, cursor + own / 2);
				const inside = children.reduce((a, c) => a + c.durationMs, 0);
				span.durationMs += inside;
				// A failed dependency aborts the caller before its own step can fail.
				if (children.some((c) => c.error)) {
					span.origin = false;
					span.error = true;
				}
			}
			span.error ||= span.origin;
			cursor += span.durationMs;
			if (span.error) break; // the remaining queries are never made
		}
		return made;
	}

	const [root] = call(0, 0);
	return {
		traceId: hex(seed, 4),
		t:
			minuteStart +
			k * (60_000 / PER_MINUTE) +
			Math.floor(noise(seed + 9) * 9000),
		durationMs: root.durationMs,
		error: root.error,
		spans,
	};
}

// Newest first.
export function sampleTraces(
	fault: Fault | null,
	now: number = Date.now(),
): { traces: Trace[]; services: ServiceSeries[] } {
	const services = simulate(fault, now);
	const traces: Trace[] = [];
	for (let i = services[0].points.length - 1; i >= 0; i--) {
		for (let k = PER_MINUTE - 1; k >= 0; k--) {
			traces.push(buildTrace(services, i, k));
		}
	}
	return { traces, services };
}

export const TRACE_FILTERS = {
	all: { label: "All", match: (_: Trace) => true },
	error: { label: "With errors", match: (t: Trace) => t.error },
	slow: {
		label: `Slow (> ${SLOW_MS} ms)`,
		match: (t: Trace) => t.durationMs > SLOW_MS,
	},
};

const MESSAGES: Record<
	ServiceId,
	{ ok: string; slow: string; failed: string }
> = {
	gateway: {
		ok: "request completed",
		slow: "slow routing response",
		failed: "internal error while routing the request",
	},
	checkout: {
		ok: "order created",
		slow: "slow order assembly",
		failed: "failed to assemble the order",
	},
	payment: {
		ok: "payment authorized",
		slow: "slow authorization",
		failed: "payment provider refused the connection",
	},
	database: {
		ok: "query executed",
		slow: "slow query",
		failed: "failed to execute the query",
	},
};

// One line per span, written when the span ends. Oldest first.
export function logsOf(trace: Trace, services: ServiceSeries[]): LogLine[] {
	const minute = Math.floor(trace.t / 60_000) * 60_000;

	return trace.spans
		.map((span, index) => {
			const service = services.find((s) => s.id === span.service)!;
			const point = service.points.find((p) => p.t === minute)!;
			const msg = MESSAGES[span.service];
			const expected =
				service.baseOwnMs / (span.service === "database" ? DB_QUERIES : 1);
			const slow = span.selfMs > expected * 3;
			const child = trace.spans[index + 1];

			let level: LogLine["level"] = "info";
			let text = msg.ok;
			if (span.error) {
				level = "error";
				if (!span.origin) {
					const name = services.find((s) => s.id === child.service)!.name;
					text = `call to ${name} failed`;
				} else {
					text = point.timedOut ? "timeout: no response in 2 s" : msg.failed;
				}
			} else if (slow) {
				level = "warn";
				text =
					point.saturationPct >= 90
						? `${msg.slow}: resource near its limit`
						: msg.slow;
			}

			return {
				time: new Date(trace.t + span.startMs + span.durationMs).toISOString(),
				level,
				service: span.service,
				msg: text,
				trace_id: trace.traceId,
				span_id: span.spanId,
				duration_ms: Math.round(span.durationMs),
			};
		})
		.sort((a, b) => a.time.localeCompare(b.time));
}
