# Observability Lab

**Publicado em:** [observability-lab.marcioaraujo.workers.dev](https://observability-lab.marcioaraujo.workers.dev)

Laboratório para demonstrar conceitos de observabilidade com uma loja simulada
que você pode quebrar. Feito com React Router 7 (SSR), TypeScript, Tailwind CSS 4
e Cloudflare Workers.

> Projeto de demonstração. Não é uma ferramenta de monitoração para produção.

## O que cada página ensina

| Página | Rota | Conceitos |
|---|---|---|
| Visão geral | `/` | 4 golden signals: latência (p50/p95/p99), tráfego, erros, saturação |
| SLOs | `/slos` | SLI, SLO, error budget, alertas multi-janela por burn rate |
| Traces | `/traces` | Waterfall de spans, tempo próprio, origem do erro, amostragem |
| Logs | `/logs` | JSON estruturado, correlação por `trace_id` |
| Caos | `/caos` | Injeção de latência, erros e queda de dependência |
| Sondas reais | `/sondas` | Monitoria sintética contra endpoints públicos |

## Roteiro de demonstração (5 minutos)

1. **Visão geral**: comece em "Normal", depois escolha "Banco fora do ar".
2. **SLOs**: veja os alertas disparando e o error budget caindo.
3. **Traces**: filtre "Com erro". O erro começa no banco e sobe até o gateway.
4. **Logs**: abra os logs daquele trace e leia a falha em ordem.
5. **Caos**: rode o experimento "O alerta que se cala sozinho".

A falha escolhida fica na URL (`?cenario=banco`, por exemplo), então dá para
compartilhar um cenário sem afetar outros visitantes.

## Como funciona

- **Simulador** (`app/lib/sim.ts`): cada valor é uma função de serviço, minuto e
  falha. Não há banco de dados nem estado.
- **SLOs** (`app/lib/slo.ts`): janelas e limites de burn rate do capítulo
  [Alerting on SLOs](https://sre.google/workbook/alerting-on-slos/) do SRE Workbook.
- **Traces e logs** (`app/lib/traces.ts`): 4 requisições amostradas por minuto na
  última hora.
- **Sondas** (`app/lib/health-check.ts`, `app/lib/history.ts`): um cron a cada
  5 minutos grava no Workers KV o estado atual e 31 dias de agregados.

### Simplificações assumidas

- Os percentis são somados ao longo da cadeia; os traces só se aproximam deles.
- O error budget de 30 dias simula as últimas 8 horas e considera o resto normal.
- A falha é relativa ao horário atual: um link de trace vale por até 60 minutos e
  seu conteúdo pode mudar conforme a falha "anda" no tempo.

## Sondas reais

| Sonda | Técnica | Armadilha que ela evita ou demonstra |
|---|---|---|
| Cloudflare | Componentes específicos do status page | O indicador global fica quase sempre alterado |
| GitHub (status) | Indicador do status page | É a versão do provedor, com atraso |
| GitHub (API) | `GET /rate_limit` | Sonda que consome a própria cota gera 403 |
| Azure DevOps | API de saúde, região Brasil | Redirecionamento faz medir a página errada |
| AWS | HTTP na página pública | 200 não prova que a nuvem está saudável |

Uma sonda recusada (401, 403, 429), com timeout, 5xx ou resposta fora do formato
vira `unknown` (perda de visibilidade), nunca `down`.

## Desenvolvimento

Requer Node.js 22.18 ou mais novo (os testes rodam TypeScript direto no Node).

```bash
npm install
```

```bash
npm run dev
```

| Script | O que faz |
|---|---|
| `npm test` | Testes do simulador, SLOs, traces, sondas e histórico |
| `npm run lint` | ESLint |
| `npm run check` | Testes, lint, tipos, build e deploy em modo dry-run |
| `npm run cf-typegen` | Regenera os tipos depois de editar `wrangler.json` |

## Deploy

O repositório está ligado à integração Git da Cloudflare: um push na `main`
publica o site, incluindo o cron. Para publicar manualmente:

```bash
npm run build
```

```bash
npm run deploy
```

O namespace do KV já está declarado em `wrangler.json`. Em outra conta, crie um:

```bash
npx wrangler kv namespace create HEALTH_KV --update-config
```

## Licença

MIT
