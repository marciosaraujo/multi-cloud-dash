import type {
	ServiceDefinition,
	ServiceHealth,
	ServiceStatus,
} from "./services";

const TIMEOUT_MS = 5000;
const CACHE_TTL_S = 60;
const USER_AGENT = "observability-lab/1.0 (+health-check)";

interface Verdict {
	status: ServiceStatus;
	message?: string;
}

// statuspage.io v2 (status.json and summary.json)
interface Statuspage {
	status?: { indicator?: string; description?: string };
	components?: { name: string; status: string; group?: boolean }[];
}

interface AzureDevOpsHealth {
	services?: { id: string; geographies: { id: string; health: string }[] }[];
}

const INDICATOR: Record<string, ServiceStatus> = {
	none: "up",
	minor: "degraded",
	major: "degraded",
	critical: "down",
};

const COMPONENT: Record<string, ServiceStatus> = {
	operational: "up",
	under_maintenance: "degraded",
	degraded_performance: "degraded",
	partial_outage: "degraded",
	major_outage: "down",
};

const ADO_HEALTH: Record<string, ServiceStatus> = {
	healthy: "up",
	advisory: "up", // informational notice, nothing is impaired
	degraded: "degraded",
	unhealthy: "down",
};

const RANK: Record<ServiceStatus, number> = {
	up: 0,
	unknown: 1,
	degraded: 2,
	down: 3,
};

const worst = (all: ServiceStatus[]) =>
	all.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), "up");

// Being refused (401, 403, 429) or hitting a 5xx is loss of visibility, not
// proof that the provider is down: UNKNOWN, never DOWN.
function httpVerdict(code: number): Verdict {
	if (code >= 200 && code < 400) return { status: "up" };
	if ([401, 403, 429].includes(code))
		return { status: "unknown", message: `Sonda recusada (HTTP ${code})` };
	if (code >= 400 && code < 500) return { status: "degraded" };
	return { status: "unknown" };
}

const BROKEN_CONTRACT: Verdict = {
	status: "unknown",
	message: "Resposta fora do formato esperado",
};

// Turn a response into a verdict. For the JSON probes a 200 is not enough: the
// body has to say what we expect, otherwise the probe itself is blind.
export function interpret(
	def: ServiceDefinition,
	code: number,
	body: unknown,
): Verdict {
	if (def.type === "http") return httpVerdict(code);
	if (code < 200 || code >= 300)
		return { status: "unknown", message: `HTTP ${code}` };
	if (typeof body !== "object" || body === null) return BROKEN_CONTRACT;

	if (def.type === "statuspage") {
		const { status } = body as Statuspage;
		const verdict = INDICATOR[status?.indicator ?? ""];
		return verdict
			? { status: verdict, message: status?.description }
			: BROKEN_CONTRACT;
	}

	if (def.type === "components") {
		const { components, status } = body as Statuspage;
		if (!Array.isArray(components)) return BROKEN_CONTRACT;
		const found = (def.components ?? []).map((name) => {
			const c = components.find((x) => !x.group && x.name === name);
			return { name, raw: c?.status ?? "não encontrado" };
		});
		const verdicts = found.map((f) => COMPONENT[f.raw] ?? "unknown");
		const affected = found.filter((f) => f.raw !== "operational");
		const detail = affected.length
			? affected.map((f) => `${f.name}: ${f.raw}`).join(", ")
			: `${found.length} componentes operacionais`;
		return {
			status: worst(verdicts),
			message: `${detail} (indicador global: ${status?.indicator ?? "?"})`,
		};
	}

	const { services } = body as AzureDevOpsHealth;
	if (!Array.isArray(services)) return BROKEN_CONTRACT;
	const regional = services.flatMap((s) =>
		(s.geographies ?? [])
			.filter((g) => g.id === def.geography)
			.map((g) => ({ name: s.id, health: g.health })),
	);
	if (!regional.length) return BROKEN_CONTRACT;
	const affected = regional.filter((r) => r.health !== "healthy");
	return {
		status: worst(regional.map((r) => ADO_HEALTH[r.health] ?? "unknown")),
		message: affected.length
			? affected.map((r) => `${r.name}: ${r.health}`).join(", ")
			: `${regional.length} serviços saudáveis na região ${def.geography}`,
	};
}

async function runCheck(def: ServiceDefinition): Promise<ServiceHealth> {
	const base = {
		serviceId: def.id,
		name: def.name,
		checkedAt: new Date().toISOString(),
	};
	const start = Date.now();

	try {
		const res = await fetch(def.url, {
			headers: {
				"User-Agent": USER_AGENT,
				Accept: def.type === "http" ? "text/html,*/*" : "application/json",
			},
			signal: AbortSignal.timeout(TIMEOUT_MS),
			redirect: "follow",
		});
		const latencyMs = Date.now() - start;
		// An unparseable body becomes null, which `interpret` reports.
		const body =
			def.type === "http" ? null : await res.json().catch(() => null);
		return {
			...base,
			latencyMs,
			statusCode: res.status,
			...interpret(def, res.status, body),
		};
	} catch (err) {
		const message =
			err instanceof Error && err.name === "TimeoutError"
				? `Sem resposta em ${TIMEOUT_MS} ms`
				: err instanceof Error
					? err.message
					: "Erro desconhecido";
		// Timeout / DNS / connection errors: we cannot see, so UNKNOWN.
		return { ...base, status: "unknown", latencyMs: null, message };
	}
}

// Cache a health result in the edge Cache API for CACHE_TTL_S seconds.
// Keyed by serviceId via a synthetic request URL.
function cacheKey(serviceId: string): Request {
	return new Request(
		`https://health-cache.internal/service/${encodeURIComponent(serviceId)}`,
	);
}

// `caches.default` is a Cloudflare Workers extension not present in the DOM
// CacheStorage type, so reach it through a narrow local interface.
interface EdgeCacheStorage {
	default: Cache;
}

function edgeCache(): Cache | undefined {
	if (typeof caches === "undefined") return undefined;
	return (caches as unknown as Partial<EdgeCacheStorage>).default;
}

export async function checkService(
	def: ServiceDefinition,
): Promise<ServiceHealth> {
	const cache = edgeCache();
	const key = cacheKey(def.id);

	if (cache) {
		const hit = await cache.match(key);
		if (hit) {
			return (await hit.json()) as ServiceHealth;
		}
	}

	const health = await runCheck(def);

	if (cache) {
		const body = new Response(JSON.stringify(health), {
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": `max-age=${CACHE_TTL_S}`,
			},
		});
		await cache.put(key, body);
	}

	return health;
}

// Workers free tier allows only 6 simultaneous outbound connections per
// invocation (spec §7), so cap concurrency rather than fan out all at once.
const MAX_CONCURRENCY = 6;

async function mapLimit<T, R>(
	items: T[],
	limit: number,
	fn: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
	const out: PromiseSettledResult<R>[] = new Array(items.length);
	let next = 0;
	async function worker() {
		while (next < items.length) {
			const i = next++;
			try {
				out[i] = { status: "fulfilled", value: await fn(items[i]) };
			} catch (reason) {
				out[i] = { status: "rejected", reason };
			}
		}
	}
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, worker),
	);
	return out;
}

export async function checkAll(
	defs: ServiceDefinition[],
): Promise<ServiceHealth[]> {
	const results = await mapLimit(defs, MAX_CONCURRENCY, (d) => checkService(d));
	return results.map((r, i) =>
		r.status === "fulfilled"
			? r.value
			: {
					serviceId: defs[i].id,
					name: defs[i].name,
					status: "unknown" as const,
					latencyMs: null,
					checkedAt: new Date().toISOString(),
					message: "A sonda falhou inesperadamente",
				},
	);
}
