// The real synthetic probes behind /sondas. Few on purpose: each one shows a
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
		name: "Cloudflare: o que este site usa",
		type: "components",
		url: "https://www.cloudflarestatus.com/api/v2/summary.json",
		components: ["Workers", "Workers KV", "Authoritative DNS", "CDN/Cache"],
		technique: "Componentes de um status page",
		lesson:
			"Meça as suas dependências. O indicador global fica alterado com qualquer problema parcial entre centenas de componentes, e um alerta sempre aceso deixa de ser lido.",
	},
	{
		id: "github-status-page",
		name: "GitHub: o que o provedor declara",
		type: "statuspage",
		url: "https://www.githubstatus.com/api/v2/status.json",
		technique: "Indicador de status page",
		lesson:
			"É a versão do provedor: confiável para saber se há um incidente reconhecido, mas costuma atrasar em relação ao que o usuário já está sentindo.",
	},
	{
		id: "github-api-rate-limit",
		name: "GitHub: a API responde?",
		type: "http",
		url: "https://api.github.com/rate_limit",
		technique: "Requisição HTTP a um endpoint leve",
		lesson:
			"A sonda não pode consumir a cota que ela mede. A raiz da API aceita 60 chamadas anônimas por hora por IP e passava a responder 403, um falso incidente. Este endpoint não gasta cota.",
	},
	{
		id: "azure-devops-health",
		name: "Azure DevOps: saúde no Brasil",
		type: "azure-devops",
		url: "https://status.dev.azure.com/_apis/status/health?api-version=7.1-preview.1",
		geography: "BR",
		technique: "API de saúde por serviço e região",
		lesson:
			"Prefira uma API de saúde a uma página. A sonda antiga abria dev.azure.com, era redirecionada para uma página de marketing e media a página errada.",
	},
	{
		id: "aws-health-dashboard",
		name: "AWS: a página abre?",
		type: "http",
		url: "https://health.aws.amazon.com/health/status",
		technique: "Sonda rasa de página web",
		lesson:
			"Um HTTP 200 só prova que a página abriu. Ela pode estar no ar enquanto uma região inteira está fora. É o tipo de verde que engana.",
	},
];
