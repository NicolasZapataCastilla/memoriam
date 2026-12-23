import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { extname, join, relative, resolve } from "node:path";
import { marcaIso, marcaLegible } from "./marca.ts";
import { anotarEnRegistro, guardarRutas, type ResultadoGuardado } from "./wiki.ts";
import { redactSecrets } from "../private-redaction.js";

export const CARPETA_BANDEJA = "bandeja";
export const CARPETA_FUENTES = "fuentes";
export const TOPE_GIT_BYTES = 10 * 1024 * 1024;

export type EnBandeja = { nombre: string; ruta: string; bytes: number };
export type Archivado = { original: string; texto: string; enGit: boolean; guardado: ResultadoGuardado };

const dos = (n: number) => String(n).padStart(2, "0");
const fechaCorta = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const visible = (n: string) => !n.startsWith(".") && !n.endsWith(".tmp");

export function listarBandeja(parteComun: string): EnBandeja[] {
	const carpeta = join(parteComun, CARPETA_BANDEJA);
	if (!existsSync(carpeta)) return [];
	return readdirSync(carpeta)
		.filter(visible)
		.map((nombre) => ({ nombre, ruta: join(carpeta, nombre), bytes: statSync(join(carpeta, nombre)).size }))
		.filter((a) => statSync(a.ruta).isFile())
		.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

function autorDeGit(carpeta: string): string {
	try {
		return execFileSync("git", ["config", "user.name"], { cwd: carpeta, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() || "(sin nombre)";
	} catch {
		return "(sin nombre)";
	}
}

export function dejarNota(parteComun: string, texto: string, cuando = new Date()): { nombre: string; ruta: string; guardado: ResultadoGuardado } {
	const limpio = (texto ?? "").replace(/\r\n/g, "\n").trim();
	if (!limpio) throw new Error("La nota está vacía.");
	const carpeta = join(parteComun, CARPETA_BANDEJA);
	mkdirSync(carpeta, { recursive: true });
	const base = `${fechaCorta(cuando)} ${dos(cuando.getHours())}-${dos(cuando.getMinutes())} nota`;
	let nombre = `${base}.txt`;
	for (let n = 2; existsSync(join(carpeta, nombre)); n++) nombre = `${base} ${n}.txt`;
	const ruta = join(carpeta, nombre);
	writeFileSync(ruta, redactSecrets(`${marcaLegible(cuando)} · ${autorDeGit(parteComun)}\n\n${limpio}\n`), "utf8");
	return { nombre, ruta, guardado: guardarRutas(parteComun, [ruta], `Bandeja: nota del ${marcaLegible(cuando)}`) };
}

const git = (cwd: string, args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();

function seguidoPorGit(carpeta: string, ruta: string): boolean {
	try {
		const raiz = git(carpeta, ["rev-parse", "--show-toplevel"]);
		return !!git(raiz, ["ls-files", "--", relative(resolve(raiz), resolve(ruta)).replace(/\\/g, "/")]);
	} catch {
		return false;
	}
}

export function archivar(parteComun: string, nombre: string, texto: string, resultado: string, cuando = new Date()): Archivado {
	const limpio = (nombre ?? "").replace(/\\/g, "/");
	if (!limpio || limpio.includes("/") || !visible(limpio)) throw new Error("Da el nombre del archivo tal como aparece en la bandeja.");
	const origen = join(parteComun, CARPETA_BANDEJA, limpio);
	if (!existsSync(origen) || !statSync(origen).isFile()) throw new Error(`"${limpio}" no está en la bandeja.`);
	if (!(texto ?? "").trim()) throw new Error("Falta la versión en texto del original (lo que se extrajo o transcribió).");
	if (!(resultado ?? "").trim()) throw new Error("Falta decir qué se hizo con el original.");
	const fuentes = join(parteComun, CARPETA_FUENTES);
	mkdirSync(fuentes, { recursive: true });
	const conFecha = /^\d{4}-\d\d-\d\d /.test(limpio) ? limpio : `${fechaCorta(cuando)} ${limpio}`;
	let destino = join(fuentes, conFecha);
	const ext = extname(conFecha);
	for (let n = 2; existsSync(destino); n++) destino = join(fuentes, `${conFecha.slice(0, conFecha.length - ext.length)} ${n}${ext}`);
	const bytes = statSync(origen).size;
	const enGit = bytes <= TOPE_GIT_BYTES;
	const estabaEnGit = seguidoPorGit(parteComun, origen);
	renameSync(origen, destino);
	const nombreFinal = destino.slice(fuentes.length + 1);
	const rutasGit = [destino];
	if (!enGit) {
		const ignorar = join(parteComun, ".gitignore");
		const previo = existsSync(ignorar) ? readFileSync(ignorar, "utf8") : "";
		const linea = `/${CARPETA_FUENTES}/${nombreFinal}`;
		if (!previo.split(/\r?\n/).includes(linea)) appendFileSync(ignorar, `${previo && !previo.endsWith("\n") ? "\n" : ""}${previo.includes("# Originales pesados") ? "" : "# Originales pesados de fuentes (quedan en la laptop donde se procesaron)\n"}${linea}\n`, "utf8");
		rutasGit.splice(0, 1, ignorar);
	}
	const textoRuta = `${destino}.md`;
	const ficha = [
		"---",
		"type: source",
		`title: ${JSON.stringify(nombreFinal)}`,
		`description: ${JSON.stringify(resultado.replace(/\s+/g, " ").trim())}`,
		`timestamp: ${marcaIso(cuando)}`,
		"---",
	].join("\n");
	const donde = enGit ? `[${nombreFinal}](${encodeURI(nombreFinal)})` : `${nombreFinal} (${Math.round(bytes / 1048576)} MB: quedó fuera de Git, en el equipo ${hostname()})`;
	writeFileSync(textoRuta, redactSecrets(`${ficha}\n\n# ${nombreFinal}\n\n* Original: ${donde}\n* Procesado: ${marcaLegible(cuando)}\n* Qué se hizo: ${resultado.trim()}\n\n## Contenido\n\n${texto.replace(/\r\n/g, "\n").trim()}\n`), "utf8");
	const registro = anotarEnRegistro(parteComun, `${marcaLegible(cuando)}: procesado ${nombreFinal} → ${resultado.replace(/\s+/g, " ").trim()}`, cuando);
	if (estabaEnGit) rutasGit.push(origen);
	const guardado = guardarRutas(parteComun, [...rutasGit, textoRuta, registro], `Bandeja: procesado ${nombreFinal}`);
	return { original: destino, texto: textoRuta, enGit, guardado };
}
