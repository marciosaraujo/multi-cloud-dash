// The real synthetic probes behind /probes. Few on purpose: each one shows a
// different technique, and the lesson that goes with it.

export type ProbeType = "http" | "statuspage" | "components" | "azure-devops";

export interface ServiceDefinition {
	id: string;
	name: string;
	type: ProbeType;
	url: string;
	technique: string;
	lesson: string;
	components?: string[]; // type "components": what we actually depend on
	geography?: string; // type "azure-devops": region we care about
}

export type ServiceStatus = "up" | "degraded" | "down" | "unknown";

export interface ServiceHealth {
	serviceId: string;
	name: string;
	status: ServiceStatus;
	latencyMs: number | null;
	statusCode?: number;
	checkedAt: string; // ISO timestamp
	message?: string;
}

export const SERVICES: ServiceDefinition[] = [
	{
		id: "cloudflare-components",
		name: "Cloudflare: what this site uses",
		type: "components",
		url: "https://www.cloudflarestatus.com/api/v2/summary.json",
		components: ["Workers", "Workers KV", "Authoritative DNS", "CDN/Cache"],
		technique: "Status page components",
		lesson:
			"Measure your own dependencies. The global indicator changes with any partial problem among hundreds of components, and an alert that is always on stops being read.",
	},
	{
		id: "github-status-page",
		name: "GitHub: what the provider reports",
		type: "statuspage",
		url: "https://www.githubstatus.com/api/v2/status.json",
		technique: "Status page indicator",
		lesson:
			"This is the provider's version: reliable for knowing whether there is an acknowledged incident, but it often lags behind what users are already feeling.",
	},
	{
		id: "github-api-rate-limit",
		name: "GitHub: does the API respond?",
		type: "http",
		url: "https://api.github.com/rate_limit",
		technique: "HTTP request to a lightweight endpoint",
		lesson:
			"A probe must not consume the quota it measures. The API root allows 60 anonymous calls per hour per IP and started answering 403, a false incident. This endpoint costs no quota.",
	},
	{
		id: "azure-devops-health",
		name: "Azure DevOps: health in Brazil",
		type: "azure-devops",
		url: "https://status.dev.azure.com/_apis/status/health?api-version=7.1-preview.1",
		geography: "BR",
		technique: "Health API per service and region",
		lesson:
			"Prefer a health API to a web page. The old probe opened dev.azure.com, got redirected to a marketing page, and measured the wrong page.",
	},
	{
		id: "aws-health-dashboard",
		name: "AWS: does the page load?",
		type: "http",
		url: "https://health.aws.amazon.com/health/status",
		technique: "Shallow web page probe",
		lesson:
			"An HTTP 200 only proves the page loaded. It can be up while a whole region is down. This is the kind of green that misleads.",
	},
];
