import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { marcaIso, marcaLegible } from "./marca.ts";
import { redactSecrets } from "../private-redaction.js";

export const CARPETA_WIKI = "wiki";
export const RESERVADOS = ["index", "log", "gaps"];
const TIPO_POR_DEFECTO = "article";

export type DatosPagina = { titulo: string; descripcion: string; cuerpo: string; tipo?: string; tema?: string; etiquetas?: string[] };
export type Pagina = { ruta: string; relativa: string; tipo: string; titulo: string; descripcion: string; etiquetas: string[]; timestamp: string; cuerpo: string };
export type ResultadoGuardado = "guardado" | "igual" | "sin-git" | "error";
export type ResultadoPagina = { accion: "creada" | "corregida" | "igual"; relativa: string; ruta: string; guardado: ResultadoGuardado };

export function nombreDePagina(texto: string): string {
	return texto
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 60)
		.replace(/-+$/g, "");
}

const unaLinea = (t: string) => t.replace(/\s+/g, " ").trim();

export function armarFicha(campos: Record<string, string | string[]>): string {
	const esMarca = (v: string) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d([+-]\d\d:\d\d|Z)$/.test(v);
	const lineas = Object.entries(campos).map(([k, v]) => `${k}: ${Array.isArray(v) || (!esMarca(v) && /[:#"'[\]{},&*!|>%@`]|^\s|\s$/.test(v)) ? JSON.stringify(v) : v}`);
	return `---\n${lineas.join("\n")}\n---\n`;
}

export function partirFicha(texto: string): { campos: Record<string, unknown>; resto: string } {
	const t = texto.replace(/\r\n/g, "\n");
	const m = /^---\n([\s\S]*?)\n---\n?/.exec(t);
	if (!m) return { campos: {}, resto: t };
	const campos: Record<string, unknown> = {};
	for (const linea of m[1].split("\n")) {
		const i = linea.indexOf(":");
		if (i <= 0 || linea.trimStart().startsWith("#")) continue;
		const clave = linea.slice(0, i).trim();
		const valor = linea.slice(i + 1).trim();
		try {
			campos[clave] = valor.startsWith('"') || valor.startsWith("[") ? JSON.parse(valor) : valor;
		} catch {
			campos[clave] = valor;
		}
	}
	return { campos, resto: t.slice(m[0].length) };
}

const carpetaWiki = (parteComun: string) => join(parteComun, CARPETA_WIKI);

export function leerPagina(parteComun: string, relativa: string): Pagina | undefined {
	const ruta = join(carpetaWiki(parteComun), relativa);
	if (!existsSync(ruta)) return undefined;
	const { campos, resto } = partirFicha(readFileSync(ruta, "utf8"));
	const titulo = String(campos.title ?? "");
	const cuerpo = resto.replace(/^\s*#\s+.*\n?/, "").replace(/^\n+/, "").replace(/\n+$/, "");
	return {
		ruta,
		relativa: relativa.replace(/\\/g, "/"),
		tipo: String(campos.type ?? ""),
		titulo,
		descripcion: String(campos.description ?? ""),
		etiquetas: Array.isArray(campos.tags) ? (campos.tags as unknown[]).map(String) : [],
		timestamp: String(campos.timestamp ?? ""),
		cuerpo,
	};
}

export function listarPaginas(parteComun: string): Pagina[] {
	const wiki = carpetaWiki(parteComun);
	if (!existsSync(wiki)) return [];
	const relativas: string[] = [];
	for (const n of readdirSync(wiki)) {
		const ruta = join(wiki, n);
		if (statSync(ruta).isDirectory()) {
			if (n.startsWith(".")) continue;
			for (const m of readdirSync(ruta)) if (m.endsWith(".md") && statSync(join(ruta, m)).isFile()) relativas.push(`${n}/${m}`);
		} else if (n.endsWith(".md") && !RESERVADOS.includes(n.slice(0, -3))) relativas.push(n);
	}
	return relativas
		.map((r) => leerPagina(parteComun, r))
		.filter((p): p is Pagina => !!p)
		.sort((a, b) => a.relativa.localeCompare(b.relativa, "es"));
}

export type Relacionada = { pagina: Pagina; nivel: number; como: "enlaza" | "la enlaza"; desde: string };
export const NIVELES_MAXIMOS = 3;

export function enlacesDe(p: Pagina): string[] {
	const carpeta = p.relativa.includes("/") ? p.relativa.slice(0, p.relativa.lastIndexOf("/")) : "";
	const destinos = new Set<string>();
	for (const m of p.cuerpo.matchAll(/\]\(([^)\s]+?)(?:#[^)]*)?\)/g)) {
		const destino = decodeURIComponent(m[1]);
		if (/^[a-z]+:/i.test(destino) || !destino.endsWith(".md")) continue;
		const partes: string[] = carpeta ? carpeta.split("/") : [];
		for (const trozo of destino.replace(/\\/g, "/").split("/")) {
			if (trozo === "..") partes.pop();
			else if (trozo && trozo !== ".") partes.push(trozo);
		}
		destinos.add(partes.join("/"));
	}
	return [...destinos];
}

export function paginasRelacionadas(parteComun: string, relativa: string, niveles: number): Relacionada[] {
	const todas = listarPaginas(parteComun);
	const porRuta = new Map(todas.map((p) => [p.relativa, p]));
	const inicio = relativa.replace(/\\/g, "/");
	if (!porRuta.has(inicio)) return [];
	const salida = new Map(todas.map((p) => [p.relativa, enlacesDe(p).filter((d) => porRuta.has(d))]));
	const vistas = new Set([inicio]);
	const encontradas: Relacionada[] = [];
	let frente = [inicio];
	for (let nivel = 1; nivel <= Math.min(Math.max(0, Math.floor(niveles)), NIVELES_MAXIMOS) && frente.length; nivel++) {
		const siguiente: string[] = [];
		for (const desde of frente) {
			const vecinas: [string, Relacionada["como"]][] = [
				...(salida.get(desde) ?? []).map((d): [string, Relacionada["como"]] => [d, "enlaza"]),
				...todas.filter((p) => salida.get(p.relativa)?.includes(desde)).map((p): [string, Relacionada["como"]] => [p.relativa, "la enlaza"]),
			];
			for (const [ruta, como] of vecinas) {
				if (vistas.has(ruta)) continue;
				vistas.add(ruta);
				encontradas.push({ pagina: porRuta.get(ruta) as Pagina, nivel, como, desde });
				siguiente.push(ruta);
			}
		}
		frente = siguiente;
	}
	return encontradas;
}

function escribirAtomico(ruta: string, texto: string): void {
	mkdirSync(dirname(ruta), { recursive: true });
	writeFileSync(`${ruta}.tmp`, redactSecrets(texto), "utf8");
	renameSync(`${ruta}.tmp`, ruta);
}

const celda = (t: string) => unaLinea(t).replace(/\|/g, "\\|");
const legibleDe = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso : marcaLegible(new Date(iso)));

export function rearmarMapa(parteComun: string): string {
	const ruta = join(carpetaWiki(parteComun), "index.md");
	const actual = existsSync(ruta) ? partirFicha(readFileSync(ruta, "utf8")).resto : "# Mapa de la wiki\n";
	const corte = actual.search(/^\| Página/m);
	const encabezado = (corte >= 0 ? actual.slice(0, corte) : actual).replace(/^\n+/, "").replace(/\n+$/, "");
	const filas = listarPaginas(parteComun).map((p) => `| [${celda(p.titulo)}](${p.relativa}) | ${celda(p.descripcion)} | ${celda(legibleDe(p.timestamp))} |`);
	escribirAtomico(ruta, `${encabezado}\n\n| Página | Qué contiene | Actualizada |\n| --- | --- | --- |\n${filas.join("\n")}${filas.length ? "\n" : ""}`);
	return ruta;
}

export function anotarEnRegistro(parteComun: string, linea: string, cuando = new Date()): string {
	const ruta = join(carpetaWiki(parteComun), "log.md");
	const texto = existsSync(ruta) ? readFileSync(ruta, "utf8").replace(/\r\n/g, "\n") : "# Registro de la wiki\n";
	const { campos, resto } = partirFicha(texto);
	const lineas = resto.split("\n");
	const titulo = lineas.findIndex((l) => /^#\s/.test(l));
	const primera = lineas.findIndex((l, i) => i > titulo && /^\* /.test(l));
	const nueva = `* ${linea}`;
	if (primera >= 0) lineas.splice(primera, 0, nueva);
	else lineas.splice(titulo + 1, 0, "", nueva);
	const cuerpo = lineas.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
	const ficha = Object.keys(campos).length ? armarFicha({ ...Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, Array.isArray(v) ? v.map(String) : String(v)])), timestamp: marcaIso(cuando) }) + "\n" : "";
	escribirAtomico(ruta, ficha + cuerpo.replace(/^\n+/, ""));
	return ruta;
}

const git = (cwd: string, args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();

export function guardarRutas(carpeta: string, rutas: string[], mensaje: string): ResultadoGuardado {
	let raiz: string;
	try {
		raiz = git(carpeta, ["rev-parse", "--show-toplevel"]);
	} catch {
		return "sin-git";
	}
	try {
		const relativas = rutas.map((r) => relative(resolve(raiz), resolve(r)).replace(/\\/g, "/"));
		if (relativas.some((r) => r.startsWith("..") || /^[a-zA-Z]:/.test(r))) return "error";
		if (!git(raiz, ["status", "--porcelain", "--untracked-files=all", "--", ...relativas])) return "igual";
		git(raiz, ["add", "--", ...relativas]);
		let autor: string[] = [];
		try {
			if (!git(raiz, ["config", "user.name"])) autor = ["-c", "user.name=Organización agéntica", "-c", "user.email=entorno@local"];
		} catch {
			autor = ["-c", "user.name=Organización agéntica", "-c", "user.email=entorno@local"];
		}
		git(raiz, [...autor, "commit", "-q", "-m", mensaje, "--", ...relativas]);
		return "guardado";
	} catch {
		return "error";
	}
}

export function escribirPagina(parteComun: string, datos: DatosPagina, cuando = new Date()): ResultadoPagina {
	const titulo = unaLinea(datos.titulo ?? "");
	const descripcion = unaLinea(datos.descripcion ?? "");
	if (!titulo) throw new Error("La página necesita un título.");
	if (!descripcion) throw new Error("La página necesita una descripción de una línea.");
	const wiki = carpetaWiki(parteComun);
	if (!existsSync(wiki)) throw new Error(`La carpeta común no tiene wiki (${wiki}).`);
	const nombre = nombreDePagina(titulo);
	const tema = datos.tema ? nombreDePagina(datos.tema) : "";
	if (!nombre) throw new Error("El título no deja un nombre de archivo válido.");
	if (!tema && RESERVADOS.includes(nombre)) throw new Error(`"${titulo}" es un nombre reservado de la wiki (${RESERVADOS.join(", ")}).`);
	const relativa = tema ? `${tema}/${nombre}.md` : `${nombre}.md`;
	const ruta = join(wiki, relativa);
	const anterior = leerPagina(parteComun, relativa);
	const tipo = nombreDePagina(datos.tipo ?? "") || anterior?.tipo || TIPO_POR_DEFECTO;
	const etiquetas = (datos.etiquetas ?? anterior?.etiquetas ?? []).map(unaLinea).filter(Boolean);
	const cuerpo = (datos.cuerpo ?? "").replace(/\r\n/g, "\n").replace(/^\s*#\s+.*\n?/, "").trim();
	if (
		anterior &&
		anterior.titulo === titulo &&
		anterior.descripcion === descripcion &&
		anterior.tipo === tipo &&
		JSON.stringify(anterior.etiquetas) === JSON.stringify(etiquetas) &&
		anterior.cuerpo.trim() === cuerpo
	) {
		return { accion: "igual", relativa, ruta, guardado: "igual" };
	}
	const ficha = armarFicha({ type: tipo, title: titulo, description: descripcion, tags: etiquetas, timestamp: marcaIso(cuando) });
	escribirAtomico(ruta, `${ficha}\n# ${titulo}\n\n${cuerpo}\n`);
	const accion = anterior ? "corregida" : "creada";
	const mapa = rearmarMapa(parteComun);
	const registro = anotarEnRegistro(parteComun, `${marcaLegible(cuando)}: ${accion} [${titulo}](${relativa})`, cuando);
	const guardado = guardarRutas(parteComun, [ruta, mapa, registro], `Wiki: ${titulo} (${accion})`);
	return { accion, relativa, ruta, guardado };
}

export const PAGINA_RESPUESTAS = "preguntas-respondidas.md";
const TITULO_RESPUESTAS = "Preguntas respondidas";
const DESCRIPCION_RESPUESTAS = "Lo que ya se preguntó y su respuesta, para no volver a preguntarlo.";

type Respuesta = { pregunta: string; respuesta: string; pie: string };
const claveDe = (pregunta: string) => unaLinea(pregunta).toLowerCase();

function leerRespuestas(cuerpo: string): Respuesta[] {
	return cuerpo
		.split(/^## /m)
		.slice(1)
		.map((bloque) => {
			const [pregunta, ...resto] = bloque.split("\n");
			const texto = resto.join("\n").trim();
			const pie = /\n?(_[^\n]*_)$/.exec(texto)?.[1] ?? "";
			return { pregunta: pregunta.trim(), respuesta: (pie ? texto.slice(0, texto.length - pie.length) : texto).trim(), pie };
		});
}

export function anotarRespuesta(parteComun: string, datos: { pregunta: string; respuesta: string; fuente?: string }, cuando = new Date()): ResultadoPagina {
	const pregunta = datos.pregunta.trim().replace(/\s*\n\s*/g, " ");
	const respuesta = datos.respuesta.trim();
	if (!pregunta) throw new Error("Falta la pregunta.");
	if (!respuesta) throw new Error("Falta la respuesta.");
	const anteriores = leerRespuestas(leerPagina(parteComun, PAGINA_RESPUESTAS)?.cuerpo ?? "").filter((r) => claveDe(r.pregunta) !== claveDe(pregunta));
	const fuente = datos.fuente ? ` · ${unaLinea(datos.fuente)}` : "";
	const todas = [{ pregunta, respuesta, pie: `_Respondida el ${marcaLegible(cuando)}${fuente}._` }, ...anteriores];
	const cuerpo = todas.map((r) => `## ${r.pregunta}\n\n${r.respuesta}${r.pie ? `\n\n${r.pie}` : ""}`).join("\n\n");
	return escribirPagina(parteComun, { titulo: TITULO_RESPUESTAS, descripcion: DESCRIPCION_RESPUESTAS, cuerpo, tipo: "faq" }, cuando);
}
