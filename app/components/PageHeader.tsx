export function PageHeader({
	title,
	badge = "Dados simulados, para demonstração",
	children,
}: {
	title: string;
	badge?: string;
	children: React.ReactNode;
}) {
	return (
		<header>
			<p className="inline-block rounded-md border border-line px-2 py-0.5 text-xs text-muted">
				{badge}
			</p>
			<h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
			<p className="mt-2 max-w-2xl text-sm text-muted">{children}</p>
		</header>
	);
}
