// Self-check for sampled traces and logs. Run: node --test app/lib/traces.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSelection, faultSearch } from "./sim.ts";
import { TRACE_FILTERS, logsOf, sampleTraces } from "./traces.ts";

const NOW = Date.UTC(2026, 11, 3, 15, 0, 30);

const sampled = (query: string) =>
	sampleTraces(parseSelection(new URLSearchParams(query)).fault, NOW);

test("deterministic, unique ids, spans nest inside their parents", () => {
	const { traces } = sampled("");
	assert.deepEqual(traces, sampled("").traces);
	assert.equal(traces.length, 240);
	assert.equal(new Set(traces.map((t) => t.traceId)).size, 240);
	for (const t of traces) {
		assert.match(t.traceId, /^[0-9a-f]{32}$/);
		const [root, checkout] = t.spans;
		assert.equal(root.service, "gateway");
		assert.equal(root.durationMs, t.durationMs);
		assert.ok(checkout.startMs >= 0);
		const end = (s: typeof root) => s.startMs + s.durationMs;
		assert.ok(t.spans.every((s) => end(s) <= end(root) + 0.001));
		assert.ok(t.spans.every((s) => s.selfMs <= s.durationMs + 0.001));
	}
});

test("normal traffic: three queries, rarely slow", () => {
	const { traces } = sampled("");
	assert.equal(traces[0].spans.length, 6);
	assert.ok(traces.filter(TRACE_FILTERS.slow.match).length < 12);
});

test("database down: errors start at the database and climb", () => {
	const { traces, services } = sampled("scenario=database");
	const failed = traces.filter(TRACE_FILTERS.error.match);
	assert.ok(failed.length > 50);
	const [trace] = failed;
	assert.deepEqual(
		trace.spans.filter((s) => s.origin).map((s) => s.service),
		["database"],
	);
	assert.ok(trace.spans.every((s) => s.error));
	assert.ok(trace.durationMs >= 2000);

	const logs = logsOf(trace, services);
	assert.equal(logs.length, trace.spans.length);
	assert.equal(logs[0].service, "database");
	assert.match(logs[0].msg, /timeout/);
	assert.ok(logs.every((l) => l.trace_id === trace.traceId));
});

test("payment errors: the database stays clean", () => {
	const { traces } = sampled("scenario=errors");
	const failed = traces.filter(TRACE_FILTERS.error.match);
	assert.ok(failed.length > 3);
	for (const t of failed) {
		assert.ok(
			t.spans.filter((s) => s.service === "database").every((s) => !s.error),
		);
	}
});

test("only fault parameters travel between pages", () => {
	assert.equal(
		faultSearch("?scenario=database&trace=abc&level=error"),
		"?scenario=database",
	);
	assert.equal(faultSearch("?trace=abc"), "");
});
