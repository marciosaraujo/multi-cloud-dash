// Self-check for the simulator. Run: node --test app/lib/sim.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	FAULT_MIN,
	WINDOW_MIN,
	healthOf,
	parseScenario,
	simulate,
	type Scenario,
} from "./sim.ts";

const NOW = Date.UTC(2026, 11, 3, 15, 0, 30);

function last(scenario: Scenario) {
	return Object.fromEntries(
		simulate(scenario, NOW).map((s) => [
			s.id,
			{
				...s.points.at(-1)!,
				health: healthOf(s.points.at(-1)!, s.p95TargetMs),
			},
		]),
	);
}

test("deterministic, full window, ordered percentiles", () => {
	const a = simulate("normal", NOW);
	assert.deepEqual(a, simulate("normal", NOW));
	assert.equal(a[0].id, "gateway");
	for (const s of a) {
		assert.equal(s.points.length, WINDOW_MIN);
		for (const p of s.points) assert.ok(p.p50 <= p.p95 && p.p95 <= p.p99);
	}
});

test("normal is healthy at every hour of the day", () => {
	for (let h = 0; h < 24; h++) {
		for (const s of simulate("normal", NOW + h * 3_600_000)) {
			for (const p of s.points) assert.equal(healthOf(p, s.p95TargetMs), "ok");
		}
	}
});

test("fault only touches the last FAULT_MIN minutes", () => {
	const cut = WINDOW_MIN - FAULT_MIN;
	const normal = simulate("normal", NOW);
	const broken = simulate("banco", NOW);
	assert.deepEqual(
		broken[0].points.slice(0, cut),
		normal[0].points.slice(0, cut),
	);
	assert.notDeepEqual(broken[0].points[cut], normal[0].points[cut]);
});

test("slow database: latency propagates, errors do not", () => {
	const s = last("latencia");
	assert.equal(s.gateway.health, "critico");
	assert.ok(s.database.saturationPct >= 90);
	assert.ok(s.gateway.saturationPct < 75);
	assert.ok(s.gateway.errorPct < 1);
});

test("payment errors: propagate upward only, latency unchanged", () => {
	const s = last("erros");
	assert.ok(s.gateway.errorPct > 5);
	assert.equal(s.database.health, "ok");
	assert.equal(s.gateway.p95, last("normal").gateway.p95);
});

test("database down: cascade to the gateway", () => {
	const s = last("banco");
	assert.ok(s.gateway.errorPct > 80);
	assert.ok(s.gateway.p95 >= 2000);
});

test("unknown scenario falls back to normal", () => {
	assert.equal(parseScenario("toString"), "normal");
	assert.equal(parseScenario(null), "normal");
	assert.equal(parseScenario("banco"), "banco");
});
