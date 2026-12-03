import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
	index("routes/home.tsx"),
	route("slos", "routes/slos.tsx"),
	route("caos", "routes/chaos.tsx"),
	route("traces", "routes/traces.tsx"),
	route("logs", "routes/logs.tsx"),
	route("sondas", "routes/probes.tsx"),
	route("about", "routes/about.tsx"),
	route("api/state", "routes/api.state.tsx"),
	route("api/history", "routes/api.history.tsx"),
] satisfies RouteConfig;
