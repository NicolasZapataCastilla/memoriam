import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { join } from "node:path";

export type Foto = Map<string, number> & { head?: string; raiz?: string };

export function fotoDeCambios(carpeta: string): Foto {
	const foto: Foto = new Map() as Foto;
	let salida = "";
	try {
		salida = execFileSync("git", ["--no-optional-locks", "status", "--porcelain=v1", "-z", "--untracked-files=all"], {
			cwd: carpeta,
			encoding: "utf8",
			timeout: 4000,
			windowsHide: true,
			stdio: ["ignore", "pipe", "ignore"],
		});
	} catch {
		return foto;
	}
	let raiz = carpeta;
	try {
		raiz = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: carpeta, encoding: "utf8", timeout: 4000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() || carpeta;
	} catch {
	}
	const entradas = salida.split("\0").filter(Boolean);
	for (let i = 0; i < entradas.length; i++) {
		const e = entradas[i];
		const ruta = e.slice(3);
		if (e[0] === "R" || e[0] === "C") i++;
		let hora = 0;
		try {
			hora = statSync(join(raiz, ruta)).mtimeMs;
		} catch {
			hora = -1;
		}
		foto.set(ruta.replace(/\\/g, "/"), hora);
	}
	foto.raiz = raiz;
	try {
		foto.head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: raiz, encoding: "utf8", timeout: 4000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() || undefined;
	} catch {
	}
	return foto;
}

const esDeMemoriam = (ruta: string) => ruta.startsWith(".memoriam/") || ruta.startsWith(".engram/");

export function archivosTrabajados(antes: Foto, despues: Foto): string[] {
	const tocados = new Set<string>();
	for (const [ruta, hora] of despues) {
		if (esDeMemoriam(ruta)) continue;
		if (antes.get(ruta) !== hora) tocados.add(ruta);
	}
	if (antes.head && despues.head && antes.head !== despues.head && despues.raiz) {
		try {
			const salida = execFileSync("git", ["diff", "--name-only", "-z", antes.head, despues.head], { cwd: despues.raiz, encoding: "utf8", timeout: 4000, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
			for (const r of salida.split("\0").filter(Boolean)) if (!esDeMemoriam(r)) tocados.add(r);
		} catch {
		}
	}
	return [...tocados];
}

export function horaDe(ruta: string): number {
	try {
		return statSync(ruta).mtimeMs;
	} catch {
		return -1;
	}
}
