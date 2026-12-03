// Status never travels by color alone: shape + label always come with it.
const TONES = {
	good: { icon: "●", color: "text-good" },
	warning: { icon: "▲", color: "text-warning" },
	critical: { icon: "■", color: "text-critical" },
	unknown: { icon: "○", color: "text-muted" },
};

export function Status({
	tone,
	children,
}: {
	tone: keyof typeof TONES;
	children: React.ReactNode;
}) {
	return (
		<span className="inline-flex items-center gap-1.5 whitespace-nowrap">
			<span aria-hidden="true" className={TONES[tone].color}>
				{TONES[tone].icon}
			</span>
			{children}
		</span>
	);
}
