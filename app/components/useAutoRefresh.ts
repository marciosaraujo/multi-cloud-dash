import { useEffect } from "react";
import { useRevalidator } from "react-router";

// A new simulated minute appears every 60s; poll a bit faster than that.
export function useAutoRefresh() {
	const { revalidate } = useRevalidator();
	useEffect(() => {
		const id = setInterval(revalidate, 20_000);
		return () => clearInterval(id);
	}, [revalidate]);
}
