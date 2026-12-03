// Self-check for the simulator. Run: node --test app/lib/sim.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import {
	WINDOW_MIN,
	healthOf,
	faultRange,
	parseSelection,
	simulate,
	type Scenario,
} from "./sim.ts";

const NOW = Date.UTC(2026, 11, 3, 15, 0, 30);
const FAULT_MIN = 20; // preset fault duration

const parse = (query: string) => parseSelection(new URLSearchParams(query));
const run = (scenario: Scenario, now = NOW) =>
	simulate(parse(`scenario=${scenario}`).fault, now);

function last(scenario: Scenario) {
	return Object.fromEntries(
		run(scenario).map((s) => [
			s.id,
			{
				...s.points.at(-1)!,
				health: healthOf(s.points.at(-1)!, s.p95TargetMs),
			},
		]),
	);
}

test("deterministic, full window, ordered percentiles", () => {
	const a = run("normal");
	assert.deepEqual(a, run("normal"));
	assert.equal(a[0].id, "gateway");
	for (const s of a) {
		assert.equal(s.points.length, WINDOW_MIN);
		for (const p of s.points) assert.ok(p.p50 <= p.p95 && p.p95 <= p.p99);
	}
});

test("normal is healthy at every hour of the day", () => {
	for (let h = 0; h < 24; h++) {
		for (const s of run("normal", NOW + h * 3_600_000)) {
			for (const p of s.points) assert.equal(healthOf(p, s.p95TargetMs), "ok");
		}
	}
});

test("fault only touches the last FAULT_MIN minutes", () => {
	const cut = WINDOW_MIN - FAULT_MIN;
	const normal = run("normal");
	const broken = run("database");
	assert.deepEqual(
		broken[0].points.slice(0, cut),
		normal[0].points.slice(0, cut),
	);
	assert.notDeepEqual(broken[0].points[cut], normal[0].points[cut]);
});

test("slow database: latency propagates, errors do not", () => {
	const s = last("latency");
	assert.equal(s.gateway.health, "critical");
	assert.ok(s.database.saturationPct >= 90);
	assert.ok(s.gateway.saturationPct < 75);
	assert.ok(s.gateway.errorPct < 1);
});

test("payment errors: propagate upward only, latency unchanged", () => {
	const s = last("errors");
	assert.ok(s.gateway.errorPct > 5);
	assert.equal(s.database.health, "ok");
	assert.equal(s.gateway.p95, last("normal").gateway.p95);
});

test("database down: cascade to the gateway", () => {
	const s = last("database");
	assert.ok(s.gateway.errorPct > 80);
	assert.ok(s.gateway.p95 >= 2000);
});

test("URL input is clamped or whitelisted", () => {
	assert.equal(parse("scenario=toString").scenario, "normal");
	assert.equal(parse("").fault, null);
	assert.equal(parse("target=database&lat=1&error=0").fault, null);
	assert.deepEqual(
		parse("target=xyz&lat=9999&error=-5&dur=7&ended=abc").fault,
		{
			target: "database",
			latencyX: 30,
			errorPct: 0,
			down: false,
			durationMin: 20,
			endedAgoMin: 0,
		},
	);
});

test("a recovered fault leaves the latest minutes normal", () => {
	const { fault } = parse("target=payment&error=50&dur=5&ended=10");
	assert.deepEqual(faultRange(fault, 60), [45, 49]);
	assert.equal(faultRange(fault, 10), undefined);
	const points = simulate(fault, NOW)[0].points;
	assert.ok(points[47].errorPct > 30);
	assert.deepEqual(points.slice(50), run("normal")[0].points.slice(50));
});
