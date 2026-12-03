import {
	isRouteErrorResponse,
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";

export function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="pt-BR">
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<Meta />
				<Links />
			</head>
			<body>
				{children}
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}

export default function App() {
	return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
	let message = "Ops!";
	let details = "Ocorreu um erro inesperado.";
	let stack: string | undefined;

	if (isRouteErrorResponse(error)) {
		message = error.status === 404 ? "404" : "Erro";
		details =
			error.status === 404
				? "Página não encontrada."
				: error.statusText || details;
	} else if (import.meta.env.DEV && error && error instanceof Error) {
		details = error.message;
		stack = error.stack;
	}

	return (
		<main className="mx-auto max-w-6xl px-4 py-16">
			<h1 className="text-2xl font-semibold">{message}</h1>
			<p className="mt-2 text-muted">{details}</p>
			<a href="/" className="mt-4 inline-block underline">
				Voltar à visão geral
			</a>
			{stack && (
				<pre className="mt-6 w-full overflow-x-auto text-xs">
					<code>{stack}</code>
				</pre>
			)}
		</main>
	);
}
