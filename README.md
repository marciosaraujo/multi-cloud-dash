# Observability Lab

**Live at:** [observability-lab.marcioaraujo.workers.dev](https://observability-lab.marcioaraujo.workers.dev)

A lab that demonstrates observability concepts with a simulated online shop that
you can break. Built with React Router 7 (SSR), TypeScript, Tailwind CSS 4 and
Cloudflare Workers.

> Demo project. It is not a production monitoring tool.

## What each page teaches

| Page | Route | Concepts |
|---|---|---|
| Overview | `/` | 4 golden signals: latency (p50/p95/p99), traffic, errors, saturation |
| SLOs | `/slos` | SLI, SLO, error budget, multi-window burn-rate alerts |
| Traces | `/traces` | Span waterfall, self time, error origin, sampling |
| Logs | `/logs` | Structured JSON, correlation by `trace_id` |
| Chaos | `/chaos` | Injecting latency, errors and dependency outages |
| Real probes | `/probes` | Synthetic monitoring against public endpoints |

## Demo script (5 minutes)

1. **Overview**: start on "Normal", then choose "Database down".
2. **SLOs**: watch the alerts fire and the error budget drop.
3. **Traces**: filter by "With errors". The error starts in the database and
   propagates up to the gateway.
4. **Logs**: open the logs of that trace and read the failure in order.
5. **Chaos**: run the experiment "The alert that silences itself".

The chosen fault lives in the URL (`?scenario=database`, for example), so you can
share a scenario without affecting other visitors.

## How it works

- **Simulator** (`app/lib/sim.ts`): every value is a function of service, minute
  and fault. There is no database and no state.
- **SLOs** (`app/lib/slo.ts`): burn-rate windows and thresholds from the
  [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) chapter of the
  SRE Workbook.
- **Traces and logs** (`app/lib/traces.ts`): 4 sampled requests per minute over
  the last hour.
- **Probes** (`app/lib/health-check.ts`, `app/lib/history.ts`): a cron runs every
  5 minutes and writes the current state and 31 days of aggregates to Workers KV.

### Known simplifications

- Percentiles are summed along the service chain; traces only approximate them.
- The 30-day error budget simulates the last 8 hours and treats the rest as
  normal.
- The fault is relative to the current time: a trace link lasts at most 60
  minutes, and its content can change as the fault moves through the window.

## Real probes

| Probe | Technique | Trap it avoids or demonstrates |
|---|---|---|
| Cloudflare | Specific status page components | The global indicator is almost always degraded |
| GitHub (status) | Status page indicator | It is the provider's version, and it lags |
| GitHub (API) | `GET /rate_limit` | A probe that consumes its own quota gets a 403 |
| Azure DevOps | Health API, Brazil region | A redirect makes you measure the wrong page |
| AWS | HTTP against the public page | A 200 does not prove the cloud is healthy |

A probe that is refused (401, 403, 429), times out, gets a 5xx or receives an
unexpected response becomes `unknown` (loss of visibility), never `down`.

## Development

Requires Node.js 22.18 or newer (the tests run TypeScript directly in Node).

```bash
npm install
```

```bash
npm run dev
```

| Script | What it does |
|---|---|
| `npm test` | Tests for the simulator, SLOs, traces, probes and history |
| `npm run lint` | ESLint |
| `npm run check` | Tests, lint, types, build and a dry-run deploy |
| `npm run cf-typegen` | Regenerates types after editing `wrangler.json` |

## Deployment

The repository is connected to Cloudflare's Git integration: a push to `main`
publishes the site, including the cron. To publish manually:

```bash
npm run build
```

```bash
npm run deploy
```

The KV namespace is already declared in `wrangler.json`. On another account,
create your own:

```bash
npx wrangler kv namespace create HEALTH_KV --update-config
```

## License

MIT
