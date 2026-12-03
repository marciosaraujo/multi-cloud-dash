import { Link, NavLink, useLocation } from "react-router";
import { faultSearch } from "~/lib/sim";

const NAV = [
	{ to: "/", label: "Visão geral", lab: true },
	{ to: "/slos", label: "SLOs", lab: true },
	{ to: "/traces", label: "Traces", lab: true },
	{ to: "/logs", label: "Logs", lab: true },
	{ to: "/caos", label: "Caos", lab: true },
	{ to: "/sondas", label: "Sondas reais" },
	{ to: "/about", label: "Sobre" },
];

export function Shell({
	children,
	lastUpdatedAt,
}: {
	children: React.ReactNode;
	lastUpdatedAt?: string | null;
}) {
	// The injected fault lives in the URL: carry it between the lab pages.
	const search = faultSearch(useLocation().search);

	return (
		<div className="min-h-screen">
			<header className="border-b border-line">
				<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
					<Link
						to={{ pathname: "/", search }}
						className="font-semibold tracking-tight"
					>
						Observability Lab
					</Link>
					<nav className="flex flex-wrap items-center gap-1 text-sm">
						{NAV.map((item) => (
							<NavLink
								key={item.to}
								to={{ pathname: item.to, search: item.lab ? search : "" }}
								end
								className={({ isActive }) =>
									`rounded-md px-3 py-1.5 transition hover:text-ink ${isActive ? "bg-surface text-ink" : "text-muted"}`
								}
							>
								{item.label}
							</NavLink>
						))}
						<a
							href="https://github.com/marciosaraujo/observability-lab"
							className="rounded-md px-3 py-1.5 text-muted transition hover:text-ink"
						>
							Código
						</a>
					</nav>
				</div>
			</header>
			<main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
			<footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted">
				Márcio Araújo · DevOps/SRE
				{lastUpdatedAt
					? ` · última coleta ${new Date(lastUpdatedAt).toISOString().slice(11, 19)} UTC`
					: ""}
			</footer>
		</div>
	);
}
