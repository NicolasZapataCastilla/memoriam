const dos = (n: number) => String(n).padStart(2, "0");

export function marcaIso(d: Date): string {
	const min = -d.getTimezoneOffset();
	const zona = `${min >= 0 ? "+" : "-"}${dos(Math.floor(Math.abs(min) / 60))}:${dos(Math.abs(min) % 60)}`;
	return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}${zona}`;
}

export function marcaLegible(d: Date): string {
	return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()} a las ${dos(d.getHours())}:${dos(d.getMinutes())} hrs`;
}
