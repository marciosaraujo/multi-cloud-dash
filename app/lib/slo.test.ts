// Self-check for SLO math against the simulator. Run: node --test app/lib/slo.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { HISTORY_MIN, parseSelection, simulate } from "./sim.ts";
import { SLOS, evaluate } from "./slo.ts";

const NOW = Date.UTC(2026, 11, 3, 15, 0, 30);
const normal = simulate(null, NOW, HISTORY_MIN)[0].points;

function report(query: string) {
	const { fault } = parseSelection(new URLSearchParams(query));
	const points = simulate(fault, NOW, HISTORY_MIN)[0].points;
	const [availability, latency] = SLOS.map((slo) =>
		evaluate(points, normal, slo),
	);
	return { availability, latency };
}

const firing = (r: ReturnType<typeof report>["availability"]) =>
	r.alerts.map((a) => a.firing);

test("normal: nothing fires and part of the budget is left", () => {
	const r = report("");
	for (const slo of [r.availability, r.latency]) {
		assert.deepEqual(firing(slo), [false, false, false]);
		assert.ok(slo.budgetUsedPct < 70, String(slo.budgetUsedPct));
		assert.equal(slo.burn5m.length, 360);
	}
	assert.ok(r.availability.budgetUsedPct > 20);
});

test("database down: availability pages and burns the budget", () => {
	const { availability } = report("scenario=database");
	assert.deepEqual(firing(availability), [true, true, true]);
	assert.ok(availability.budgetUsedPct > 70);
});

test("each preset trips the SLO it should", () => {
	const slow = report("scenario=latency");
	assert.equal(slow.latency.alerts[0].firing, true);
	assert.deepEqual(firing(slow.availability), [false, false, false]);

	const errors = report("scenario=errors");
	assert.equal(errors.availability.alerts[0].firing, true);
	assert.deepEqual(firing(errors.latency), [false, false, false]);
});

test("after recovery the short window silences the page", () => {
	const [fast] = report("target=database&down=1&dur=20&ended=30").availability
		.alerts;
	assert.ok(fast.longBurn >= fast.burn);
	assert.ok(fast.shortBurn < fast.burn);
	assert.equal(fast.firing, false);
});

test("a long outage overspends the budget", () => {
	assert.ok(
		report("target=database&down=1&dur=60").availability.budgetUsedPct > 100,
	);
});

test("slow leak: only the 6 h rule and the ticket catch it", () => {
	const { availability } = report("target=payment&error=1&dur=360");
	assert.deepEqual(firing(availability), [false, true, true]);
});
