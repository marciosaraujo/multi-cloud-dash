// Self-check for probe verdicts. Run: node --test app/lib/health-check.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { interpret } from "./health-check.ts";
import type { ProbeType, ServiceDefinition } from "./services";

const probe = (type: ProbeType): ServiceDefinition => ({
	id: "x",
	name: "x",
	type,
	url: "https://example.test",
	technique: "",
	lesson: "",
	components: ["Workers"],
	geography: "BR",
});

const status = (type: ProbeType, code: number, body: unknown = null) =>
	interpret(probe(type), code, body).status;

test("a refused probe is blind, not an incident", () => {
	for (const code of [401, 403, 429, 500, 503]) {
		assert.equal(status("http", code), "unknown", String(code));
	}
	assert.equal(status("http", 200), "up");
	assert.equal(status("http", 404), "degraded");
});

test("a 200 with an unexpected body is not up", () => {
	for (const type of ["statuspage", "components", "azure-devops"] as const) {
		assert.equal(status(type, 200, null), "unknown");
		assert.equal(status(type, 200, {}), "unknown");
	}
});

test("statuspage indicator", () => {
	const body = (indicator: string) => ({ status: { indicator } });
	assert.equal(status("statuspage", 200, body("none")), "up");
	assert.equal(status("statuspage", 200, body("minor")), "degraded");
	assert.equal(status("statuspage", 200, body("critical")), "down");
});

test("only the components we depend on count", () => {
	const body = (name: string, state: string) => ({
		status: { indicator: "minor" },
		components: [
			{ name, status: state },
			{ name: "Somewhere else", status: "major_outage" },
		],
	});
	assert.equal(status("components", 200, body("Workers", "operational")), "up");
	assert.equal(
		status("components", 200, body("Workers", "major_outage")),
		"down",
	);
	// A renamed component must not silently turn green.
	assert.equal(
		status("components", 200, body("Workers v2", "operational")),
		"unknown",
	);
});

test("Azure DevOps health is read for one region", () => {
	const body = (br: string) => ({
		services: [
			{
				id: "Boards",
				geographies: [
					{ id: "BR", health: br },
					{ id: "US", health: "unhealthy" },
				],
			},
		],
	});
	assert.equal(status("azure-devops", 200, body("healthy")), "up");
	assert.equal(status("azure-devops", 200, body("advisory")), "up");
	assert.equal(status("azure-devops", 200, body("degraded")), "degraded");
});
