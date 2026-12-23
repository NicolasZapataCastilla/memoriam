import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { marcaIso, marcaLegible } from "./marca.ts";
import { anotarEnRegistro, armarFicha, guardarRutas, partirFicha, type ResultadoGuardado } from "./wiki.ts";
import { redactSecrets } from "../private-redaction.js";

export type Hueco = { id: string; numero: number; linea: string; pregunta: string; resuelto: boolean; respuesta?: string };
export type Huecos = { abiertos: Hueco[]; resueltos: Hueco[] };

const ABIERTOS = "## Abiertos";
const RESUELTOS = "## Resueltos";
const rutaHuecos = (parteComun: string) => join(parteComun, "wiki", "gaps.md");
const unaLinea = (t: string) => (t ?? "").replace(/\s+/g, " ").trim();

function autorDeGit(carpeta: string): string {
	try {
		return execFileSync("git", ["config", "user.name"], { cwd: carpeta, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim() || "(sin nombre)";
	} catch {
		return "(sin nombre)";
	}
}

function leerLinea(linea: string, resuelto: boolean): Hueco | undefined {
	const m = /^\* \[H(\d+)\] (.+)$/.exec(linea.trim());
	if (!m) return undefined;
	const numero = Number(m[1]);
	const resto = m[2];
	const dosPuntos = resto.indexOf(": ");
	let pregunta = dosPuntos >= 0 ? resto.slice(dosPuntos + 2) : resto;
	let respuesta: string | undefined;
	if (resuelto) {
		const flecha = pregunta.indexOf(" → ");
		if (flecha >= 0) {
			respuesta = pregunta.slice(flecha + 3).replace(/ \(resuelto el [^)]*\)$/, "");
			pregunta = pregunta.slice(0, flecha);
		}
	}
	return { id: `H${numero}`, numero, linea: linea.trim(), pregunta, resuelto, respuesta };
}

export function listarHuecos(parteComun: string): Huecos {
	const ruta = rutaHuecos(parteComun);
	const vacio: Huecos = { abiertos: [], resueltos: [] };
	if (!existsSync(ruta)) return vacio;
	let seccion: "abiertos" | "resueltos" | undefined;
	for (const linea of partirFicha(readFileSync(ruta, "utf8")).resto.split("\n")) {
		if (linea.trim() === ABIERTOS) seccion = "abiertos";
		else if (linea.trim() === RESUELTOS) seccion = "resueltos";
		else if (/^#{1,2}\s/.test(linea)) seccion = undefined;
		else if (seccion) {
			const h = leerLinea(linea, seccion === "resueltos");
			if (h) vacio[seccion].push(h);
		}
	}
	return vacio;
}

function escribirHuecos(parteComun: string, huecos: Huecos, cuando: Date): string {
	const ruta = rutaHuecos(parteComun);
	const texto = existsSync(ruta) ? readFileSync(ruta, "utf8").replace(/\r\n/g, "\n") : "";
	const { campos, resto } = partirFicha(texto);
	const corte = resto.search(/^## (Abiertos|Resueltos)\s*$/m);
	const encabezado = (corte >= 0 ? resto.slice(0, corte) : resto).replace(/^\n+/, "").replace(/\n+$/, "") || "# Huecos en caliente";
	const ficha = Object.keys(campos).length
		? `${armarFicha({ ...Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, Array.isArray(v) ? v.map(String) : String(v)])), timestamp: marcaIso(cuando) })}
`
		: "";
	const seccion = (titulo: string, lista: Hueco[]) => `${titulo}\n${lista.length ? `\n${lista.map((h) => h.linea).join("\n")}\n` : ""}`;
	mkdirSync(join(parteComun, "wiki"), { recursive: true });
	writeFileSync(`${ruta}.tmp`, redactSecrets(`${ficha}${encabezado}\n\n${seccion(ABIERTOS, huecos.abiertos)}\n${seccion(RESUELTOS, huecos.resueltos)}`), "utf8");
	renameSync(`${ruta}.tmp`, ruta);
	return ruta;
}

export function anotarHueco(parteComun: string, datos: { pregunta: string; parte?: string; proposito?: string }, cuando = new Date()): { hueco: Hueco; nuevo: boolean; guardado: ResultadoGuardado } {
	const pregunta = unaLinea(datos.pregunta);
	if (!pregunta) throw new Error("Falta la pregunta del hueco.");
	const huecos = listarHuecos(parteComun);
	const igual = huecos.abiertos.find((h) => h.pregunta.toLowerCase() === pregunta.toLowerCase());
	if (igual) return { hueco: igual, nuevo: false, guardado: "igual" };
	const numero = Math.max(0, ...huecos.abiertos.map((h) => h.numero), ...huecos.resueltos.map((h) => h.numero)) + 1;
	const donde = [unaLinea(datos.parte ?? ""), datos.proposito?.trim() ? `desde "${unaLinea(datos.proposito)}"` : ""].filter(Boolean).join(" · ");
	const linea = `* [H${numero}] ${marcaLegible(cuando)} · ${autorDeGit(parteComun)}${donde ? ` · ${donde}` : ""}: ${pregunta}`;
	const hueco: Hueco = { id: `H${numero}`, numero, linea, pregunta, resuelto: false };
	const ruta = escribirHuecos(parteComun, { abiertos: [...huecos.abiertos, hueco], resueltos: huecos.resueltos }, cuando);
	const registro = anotarEnRegistro(parteComun, `${marcaLegible(cuando)}: hueco H${numero} anotado: ${pregunta}`, cuando);
	return { hueco, nuevo: true, guardado: guardarRutas(parteComun, [ruta, registro], `Hueco H${numero}: ${pregunta.slice(0, 60)}`) };
}

export function resolverHueco(parteComun: string, id: string, respuesta: string, cuando = new Date()): { hueco: Hueco; guardado: ResultadoGuardado } {
	const limpio = unaLinea(respuesta);
	if (!limpio) throw new Error("Falta la respuesta.");
	const huecos = listarHuecos(parteComun);
	const buscado = (id ?? "").trim().toUpperCase().replace(/^(\d+)$/, "H$1");
	const hueco = huecos.abiertos.find((h) => h.id === buscado);
	if (!hueco) throw new Error(`No hay un hueco abierto "${id}". Abiertos: ${huecos.abiertos.map((h) => h.id).join(", ") || "ninguno"}.`);
	const resuelto: Hueco = { ...hueco, resuelto: true, respuesta: limpio, linea: `${hueco.linea} → ${limpio} (resuelto el ${marcaLegible(cuando)})` };
	const ruta = escribirHuecos(parteComun, { abiertos: huecos.abiertos.filter((h) => h.id !== hueco.id), resueltos: [resuelto, ...huecos.resueltos] }, cuando);
	const registro = anotarEnRegistro(parteComun, `${marcaLegible(cuando)}: hueco ${hueco.id} resuelto: ${hueco.pregunta} → ${limpio}`, cuando);
	return { hueco: resuelto, guardado: guardarRutas(parteComun, [ruta, registro], `Hueco ${hueco.id} resuelto`) };
}
