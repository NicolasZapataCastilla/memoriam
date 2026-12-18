import { execFileSync } from "node:child_process";
import { dirname, relative } from "node:path";

const NOTAS = ":(glob).memoriam/propositos/*/nota.md";
const AUTOR = ["-c", "user.name=Organización agéntica", "-c", "user.email=entorno@local"];

export type ResultadoGuardar = "guardado" | "igual" | "sin-git" | "error";

const git = (cwd: string, args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();

function raizDe(carpeta: string): string | undefined {
	try {
		return git(carpeta, ["rev-parse", "--show-toplevel"]);
	} catch {
		return undefined;
	}
}

export function guardarNotas(carpeta: string, mensaje: string, ruta?: string): ResultadoGuardar {
	const raiz = raizDe(carpeta);
	if (!raiz) return "sin-git";
	try {
		const objetivo = ruta ? relative(raiz, ruta).replace(/\\/g, "/") : NOTAS;
		if (ruta && !/^\.memoriam\/propositos\/[^/]+\/nota\.md$/.test(objetivo)) return "error";
		if (!git(raiz, ["status", "--porcelain", "--untracked-files=all", "--", objetivo])) return "igual";
		git(raiz, ["add", "-A", "--", objetivo]);
		let autor: string[] = [];
		try {
			if (!git(raiz, ["config", "user.name"])) autor = AUTOR;
		} catch {
			autor = AUTOR;
		}
		git(raiz, [...autor, "commit", "-q", "-m", mensaje, "--", objetivo]);
		return "guardado";
	} catch {
		return "error";
	}
}

export function guardarNota(rutaNota: string, mensaje: string): ResultadoGuardar {
	return guardarNotas(dirname(rutaNota), mensaje, rutaNota);
}
