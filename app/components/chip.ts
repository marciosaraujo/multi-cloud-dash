export const chip = (active: boolean) =>
	`rounded-md border px-3 py-1.5 transition ${active ? "border-ink bg-ink text-page" : "border-line text-muted hover:text-ink"}`;
