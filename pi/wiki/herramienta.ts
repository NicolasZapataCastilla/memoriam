import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync, mkdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { anotarRespuesta, escribirPagina, leerPagina, listarPaginas, PAGINA_RESPUESTAS, paginasRelacionadas } from "./wiki.ts";
import { archivar, CARPETA_BANDEJA, listarBandeja } from "./bandeja.ts";
import { anotarHueco, listarHuecos, resolverHueco } from "./huecos.ts";
import { carpetaComun, esCarpetaDeProyecto, nombreDeFicha, PARTE_COMUN } from "../capa/memoria.ts";
import { envolverMemoria } from "../entre-marcas.js";
import { anotarVisita, cambiosDesde, ultimaVisita } from "./ciclo.ts";
import { anotarRevision, avisoParaElAgente, diaLocal, informeDeVigencia, raizDeGit, revisarRutasDeLaWiki, tocaRevision } from "../vigencia.js";

export { PARTE_COMUN };
const TOPE_FILAS = 40;
const TOPE_PAGINA = 12_000;

export function carpetaProyectoDe(cwd: string): string | undefined {
	let actual = resolve(cwd);
	for (let i = 0; i < 8; i++) {
		if (esCarpetaDeProyecto(actual)) return actual;
		const arriba = dirname(actual);
		if (arriba === actual) return undefined;
		actual = arriba;
	}
	return undefined;
}

export function parteComunDe(cwd: string): { parte: string; proyecto: string } | undefined {
	const carpeta = carpetaProyectoDe(cwd);
	if (!carpeta) return undefined;
	const parte = carpetaComun(carpeta);
	if (!existsSync(join(parte, "wiki"))) return undefined;
	return { parte, proyecto: nombreDeFicha(carpeta) ?? basename(carpeta) };
}

const REGLAS = [
	"The project's shared wiki (in its common part, read by every part and every person working on this project). Use the wiki tool:",
	"- leer: open a page from the map below when your task touches its topic, before deciding or writing (do not contradict it; if it seems wrong, tell the person).",
	"- guardar: create or correct a page ONLY with confirmed facts about the project that more than one part needs (data, schedules, rules, decisions the person made). Not drafts, guesses, conversation details or things only this part needs (those go in the purpose's status note). Never keys or passwords.",
	"- Every save asks the person for approval with a click. If they do not approve, do not insist or retry unless they ask.",
	"- Questions already answered: before asking the person something about the project, read preguntas-respondidas.md if it is in the map. When they answer something worth keeping, offer to keep it with respuesta_guardar.",
	"- Glossary: the page titled \"Glosario\" (glosario.md) gives one name per thing of this project, with what it is and the other names people use for it. Use those names; when a thing gets a second name or a new key term appears, propose adding it there with guardar.",
	"- Informal notes and originals already processed (e.g. a comment someone made) are kept, with date and time, as text versions (*.md) in the fuentes folder of the common part: search there when asked about past comments.",
].join("\n");

export function bloqueDeWiki(parte: string, proyecto: string): string {
	const paginas = listarPaginas(parte);
	const filas = paginas.slice(0, TOPE_FILAS).map((p) => `- ${p.relativa} · ${p.titulo}: ${p.descripcion}`);
	const resto = paginas.length > TOPE_FILAS ? `\n(${paginas.length - TOPE_FILAS} more pages not listed.)` : "";
	const mapa = filas.length ? filas.join("\n") + resto : "(The wiki has no pages yet.)";
	const titulo = paginas.length > TOPE_FILAS ? "Map (first pages; path · title: what it contains)" : "Map: the complete and current list of pages, refreshed on every request (path · title: what it contains)";
	return `<wiki_del_proyecto proyecto="${proyecto}">\n${REGLAS}\n\n${titulo}:\n${mapa}${bloqueDeBandeja(parte)}${bloqueDeHuecos(parte)}\n</wiki_del_proyecto>`;
}

const TOPE_HUECOS = 15;
export function bloqueDeHuecos(parte: string): string {
	const { abiertos } = listarHuecos(parte);
	const lista = abiertos.length
		? abiertos.slice(0, TOPE_HUECOS).map((h) => `- ${h.id}: ${h.pregunta}`).join("\n") + (abiertos.length > TOPE_HUECOS ? `\n(${abiertos.length - TOPE_HUECOS} more)` : "")
		: "(none open)";
	return [
		"",
		"",
		"Open questions (huecos en caliente): questions that came up while working, that nobody saw before and only the person or whoever the project is for can answer.",
		"- If your task depends on an open gap, do not assume the answer: tell the person.",
		"- If you find a NEW one, first check the wiki and the project's material; only if the answer is truly missing, propose it with wiki hueco_anotar (the person approves with a click). One clear question per gap.",
		"- When the person brings the answer, propose wiki hueco_resolver (approval with a click), and if it is a confirmed fact, also save it in the right wiki page.",
		"Open gaps:",
		lista,
	].join("\n");
}

const TOPE_BANDEJA = 15;
export function bloqueDeBandeja(parte: string): string {
	const enBandeja = listarBandeja(parte);
	if (!enBandeja.length) return "";
	const nombres = enBandeja.slice(0, TOPE_BANDEJA).map((a) => `- ${a.nombre}`).join("\n") + (enBandeja.length > TOPE_BANDEJA ? `\n(${enBandeja.length - TOPE_BANDEJA} more)` : "");
	return [
		"",
		"",
		`Inbox (bandeja, ${join(parte, CARPETA_BANDEJA)}): ${enBandeja.length} item(s) waiting. Process them ONLY when the person asks.`,
		"To process one: read it with the read tool (text and images); propose wiki pages with wiki guardar if it holds confirmed shared facts (each needs approval); then ALWAYS call wiki archivar with its text version (what you read or transcribed) and what was done with it. Informal notes that are not wiki facts are simply archived (resultado: \"guardado como nota\"). If you cannot read a file (PDF, Excel, audio…), leave it in the inbox and tell the person.",
		nombres,
	].join("\n");
}

const PARAMETROS = {
	type: "object",
	additionalProperties: false,
	required: ["accion"],
	properties: {
		accion: { type: "string", enum: ["leer", "guardar", "archivar", "hueco_anotar", "hueco_resolver", "respuesta_guardar"], description: "leer: open a page; guardar: create or correct a page (asks the person first); respuesta_guardar: keep a question already answered and its answer in the page Preguntas respondidas, so it is not asked again (asks first); archivar: move a processed inbox item to the sources with its text version; hueco_anotar: propose a new hot gap (asks first); hueco_resolver: close an open gap with its answer (asks first)." },
		pregunta: { type: "string", description: "For hueco_anotar: one clear question whose answer is truly missing. For respuesta_guardar: the question that was answered." },
		proposito: { type: "string", description: "For hueco_anotar, optional: the purpose you were working on when it came up." },
		hueco: { type: "string", description: "For hueco_resolver: the gap id as listed (e.g. H2)." },
		respuesta: { type: "string", description: "For hueco_resolver and respuesta_guardar: the answer, as the person gave it or as it was confirmed." },
		fuente: { type: "string", description: "For respuesta_guardar, optional: who or what gave the answer (e.g. 'la dueña' or a document)." },
		archivo: { type: "string", description: "For archivar: the inbox file name exactly as listed." },
		texto: { type: "string", description: "For archivar: the text version of the original (what you read or transcribed), kept next to it in the sources." },
		resultado: { type: "string", description: "For archivar: one line saying what was done with it (e.g. 'pasado a la página Reglas del descuento' or 'guardado como nota')." },
		pagina: { type: "string", description: "For leer: the page path exactly as in the map (e.g. reglas-del-descuento.md or compras/proveedores.md)." },
		niveles: { type: "number", description: "For leer, optional: how many levels of related pages to list (pages it links to and pages that link to it), 0 to 3; default 1. Follow them before guessing." },
		titulo: { type: "string", description: "For guardar: the page title, in the person's language. The same title corrects the existing page." },
		descripcion: { type: "string", description: "For guardar: one line saying what the page contains (shown in the map)." },
		contenido: { type: "string", description: "For guardar: the full page body in Markdown (without the title). When correcting, send the whole corrected body." },
		tema: { type: "string", description: "For guardar, optional: a topic folder to group related pages (one level)." },
	},
};
type Params = {
	accion: "leer" | "guardar" | "archivar" | "hueco_anotar" | "hueco_resolver" | "respuesta_guardar";
	pagina?: string; niveles?: number; titulo?: string; descripcion?: string; contenido?: string; tema?: string;
	archivo?: string; texto?: string; resultado?: string;
	pregunta?: string; proposito?: string; hueco?: string; respuesta?: string; fuente?: string;
};

type Ctx = {
	cwd: string;
	hasUI?: boolean;
	ui?: { select?: (titulo: string, opciones: string[]) => Promise<string | undefined>; notify?: (t: string, tipo?: "info" | "warning" | "error") => void };
};
type Confirmar = (ctx: unknown, titulo: string, mensaje: string, textos?: { si?: string; no?: string; marcarNo?: boolean }) => Promise<boolean>;

async function pedirPermiso(ctx: Ctx, titulo: string, mensaje: string, si = "Guardar", no = "No guardar"): Promise<boolean> {
	const global = globalThis as unknown as Record<symbol, { confirmar?: Confirmar } | undefined>;
	const confirmarDelEntorno = global[Symbol.for("organizacion-agentica.acciones")]?.confirmar;
	if (confirmarDelEntorno) return confirmarDelEntorno(ctx, titulo, mensaje, { si, no, marcarNo: true });
	if (!ctx.ui?.select) return false;
	return (await ctx.ui.select(`${titulo}\n${mensaje}`, [no, si])) === si;
}

function parteDe(cwd: string): string | undefined {
	const proyecto = carpetaProyectoDe(cwd);
	if (!proyecto) return undefined;
	const rel = relative(proyecto, resolve(cwd));
	return rel && !rel.startsWith("..") ? rel.split(/[\\/]/)[0] : undefined;
}

const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }], details: {} });

const dePersona = (ctx: Ctx) => ctx.hasUI === true && !process.env.GENTLE_PI_AGENTS_CHILD;

export function cambiosAlAbrir(ctx: Ctx): string | undefined {
	try {
		if (!dePersona(ctx)) return undefined;
		const comun = parteComunDe(ctx.cwd);
		if (!comun) return undefined;
		const carpeta = process.env.ENGRAM_DATA_DIR;
		const desde = ultimaVisita(carpeta, comun.proyecto);
		anotarVisita(carpeta, comun.proyecto);
		if (!desde) return undefined;
		return cambiosDesde([raizDeGit(ctx.cwd), raizDeGit(comun.parte)].filter((r): r is string => Boolean(r)), comun.parte, desde);
	} catch {
		return undefined;
	}
}

const wikisRevisadasHoy = new Map<string, string>();

export function revisarRutasDelDia(ctx: Ctx): string | undefined {
	try {
		if (ctx.hasUI !== true) return undefined;
		const comun = parteComunDe(ctx.cwd);
		if (!comun) return undefined;
		const clave = `wiki:${comun.proyecto}`;
		const carpeta = process.env.ENGRAM_DATA_DIR;
		const hoy = diaLocal();
		if (wikisRevisadasHoy.get(clave) === hoy || !tocaRevision(carpeta, clave, hoy)) return undefined;
		wikisRevisadasHoy.set(clave, hoy);
		anotarRevision(carpeta, clave, hoy);
		const bases = [dirname(comun.parte), comun.parte, raizDeGit(ctx.cwd), resolve(ctx.cwd)].filter((b): b is string => Boolean(b));
		const rotas = revisarRutasDeLaWiki(listarPaginas(comun.parte), bases);
		if (rotas.length === 0) return undefined;
		ctx.ui?.notify?.(`🧠 Revisión de vigencia de la wiki de ${comun.proyecto}: ${rotas.length === 1 ? "1 ruta que no existe" : `${rotas.length} rutas que no existen`}.`, "info");
		return avisoParaElAgente(informeDeVigencia({ vencidas: [], pendientes: [], rutas: { corregidas: [], rotas } }), `the wiki of ${comun.proyecto}`);
	} catch {
		return undefined;
	}
}

export default function wiki(pi: ExtensionAPI): void {
	if (process.env.GENTLE_PI_AGENTS_CHILD === "1") return;

	let avisoDeRutas: string | undefined;
	let avisoDeCambios: string | undefined;

	pi.on("session_start", (_evento: unknown, ctx: Ctx) => {
		try {
			const activas = pi.getActiveTools();
			if (parteComunDe(ctx.cwd) && !activas.includes("wiki")) pi.setActiveTools([...activas, "wiki"]);
		} catch {
		}
		const aviso = revisarRutasDelDia(ctx);
		if (aviso) avisoDeRutas = aviso;
		avisoDeCambios = cambiosAlAbrir(ctx);
	});

	pi.on("agent_end", (_evento: unknown, ctx: Ctx) => {
		try {
			const comun = dePersona(ctx) ? parteComunDe(ctx.cwd) : undefined;
			if (comun) anotarVisita(process.env.ENGRAM_DATA_DIR, comun.proyecto);
		} catch {
		}
	});

	pi.on("before_agent_start", (evento: { systemPromptOptions?: unknown }, ctx: Ctx) => {
		try {
			const comun = parteComunDe(ctx.cwd);
			if (!comun) return undefined;
			mkdirSync(join(comun.parte, CARPETA_BANDEJA), { recursive: true });
			const bloque = bloqueDeWiki(comun.parte, comun.proyecto);
			const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string } | undefined;
			if (opciones && typeof opciones === "object" && !(opciones.appendSystemPrompt ?? "").includes(bloque)) {
				opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${bloque}` : bloque;
			}
			if (avisoDeRutas && opciones && typeof opciones === "object") {
				opciones.appendSystemPrompt = `${opciones.appendSystemPrompt ?? ""}\n\n${avisoDeRutas}`.trimStart();
				avisoDeRutas = undefined;
			}
			if (avisoDeCambios) {
				const content = avisoDeCambios;
				avisoDeCambios = undefined;
				return { message: { customType: "memoriam-desde-la-ultima-vez", content, display: false } };
			}
		} catch {
		}
		return undefined;
	});

	pi.registerTool({
		name: "wiki",
		label: "Páginas del proyecto",
		exposure: "deferred",
		description:
			"The project's shared wiki (its common part); the person sees it as «páginas del proyecto» and may call it that. leer: open a page listed in the wiki map. " +
			"guardar: create or correct a page with confirmed facts that more than one part of the project needs; the person must approve each save with a click. " +
			"archivar: after processing an inbox (bandeja) item the person asked for, move it to the sources with its text version. " +
			"hueco_anotar / hueco_resolver: note a new open question (found while working, answer truly missing) or close one with its answer; both ask the person first (wiki del proyecto, páginas, bandeja, preguntas abiertas).",
		promptSnippet: "Read the project's shared wiki pages, and save confirmed shared facts (with the person's approval)",
		parameters: PARAMETROS as never,
		executionMode: "sequential",
		async execute(_id: string, params: unknown, _senal: unknown, _alActualizar: unknown, ctx: Ctx) {
			const p = params as Params;
			const comun = parteComunDe(ctx.cwd);
			if (!comun) return texto("This session is not inside a project folder with a memory folder (0_Memoria) and wiki, so there is no project wiki here.");
			try {
				if (p.accion === "leer") {
					const relativa = (p.pagina ?? "").replace(/\\/g, "/").replace(/^\/+/, "");
					if (!relativa || relativa.includes("..")) return texto("Give the page path exactly as it appears in the wiki map.");
					const pagina = leerPagina(comun.parte, relativa);
					if (!pagina) return texto(`There is no page "${relativa}" in the wiki. Pages: ${listarPaginas(comun.parte).map((x) => x.relativa).join(", ") || "none"}.`);
					const cuerpo = pagina.cuerpo.length > TOPE_PAGINA ? `${pagina.cuerpo.slice(0, TOPE_PAGINA)}\n[…cut]` : pagina.cuerpo;
					const relacionadas = paginasRelacionadas(comun.parte, relativa, p.niveles ?? 1);
					const lista = relacionadas.length
						? `\n\nRelated pages (read them with wiki leer when you need them):\n${relacionadas.map((r) => `* level ${r.nivel} · ${r.como === "enlaza" ? "links to" : "linked from"}${r.nivel > 1 ? ` (from ${r.desde})` : ""} · ${r.pagina.relativa}: ${r.pagina.titulo} · ${r.pagina.descripcion}`).join("\n")}`
						: "";
					return texto(envolverMemoria(`# ${pagina.titulo}\n(${pagina.descripcion} · updated ${pagina.timestamp})\n\n${cuerpo}${lista}`, "wiki"));
				}
				if (p.accion === "guardar") {
					const titulo = (p.titulo ?? "").trim();
					const descripcion = (p.descripcion ?? "").replace(/\s+/g, " ").trim();
					if (!titulo || !descripcion || !(p.contenido ?? "").trim()) return texto("To save, give titulo, descripcion (one line) and contenido.");
					if (ctx.hasUI === false) return texto("Not saved: saving to the project's wiki needs the person's approval, and this session has no screen to ask.");
					const existe = listarPaginas(comun.parte).some((x) => x.titulo.toLowerCase() === titulo.toLowerCase());
					const permiso = await pedirPermiso(ctx, `📘 Guardar en las páginas de ${comun.proyecto}`, `${titulo} (${existe ? "corrige la página que ya existe" : "página nueva"})\n${descripcion}`);
					if (!permiso) return texto("The person did NOT approve saving this page. It was not saved. Do not insist or retry unless the person asks.");
					const r = escribirPagina(comun.parte, { titulo, descripcion, cuerpo: p.contenido ?? "", tema: p.tema });
					if (r.accion === "igual") return texto(`Nothing changed: the page ${r.relativa} already says exactly that.`);
					ctx.ui?.notify?.(`📘 Páginas de ${comun.proyecto}: ${titulo} (${r.accion}).`, "info");
					return texto(`Saved: page ${r.relativa} ${r.accion === "creada" ? "created" : "corrected"}; the map and the log were updated${r.guardado === "guardado" ? " and it was saved in Git" : ""}.`);
				}
				if (p.accion === "archivar") {
					const r = archivar(comun.parte, p.archivo ?? "", p.texto ?? "", p.resultado ?? "");
					const nombre = r.original.split(/[\\/]/).pop();
					ctx.ui?.notify?.(`📥 Bandeja de ${comun.proyecto}: ${nombre} procesado y guardado en fuentes.`, "info");
					return texto(`Archived: ${nombre} is now in the sources with its text version${r.enGit ? "" : " (the original is over 10 MB: it stays on this laptop, out of Git)"}; the wiki log was updated.`);
				}
				if (p.accion === "hueco_anotar") {
					const pregunta = (p.pregunta ?? "").replace(/\s+/g, " ").trim();
					if (!pregunta) return texto("To propose a gap, give pregunta (one clear question).");
					if (ctx.hasUI === false) return texto("Not noted: a new gap needs the person's approval, and this session has no screen to ask.");
					const parte = parteDe(ctx.cwd);
					const donde = [parte, p.proposito?.trim() ? `desde "${p.proposito.trim()}"` : ""].filter(Boolean).join(" · ");
					const permiso = await pedirPermiso(ctx, `❓ Anotar una pregunta pendiente para ${comun.proyecto}`, `${pregunta}${donde ? `\n(apareció en ${donde})` : ""}`, "Anotar", "No anotar");
					if (!permiso) return texto("The person did NOT approve noting this gap. It was not noted. Do not insist or retry unless the person asks.");
					const r = anotarHueco(comun.parte, { pregunta, parte, proposito: p.proposito });
					if (!r.nuevo) return texto(`That question is already open as ${r.hueco.id}; nothing new was noted.`);
					ctx.ui?.notify?.(`❓ ${comun.proyecto}: pregunta pendiente ${r.hueco.id} anotada.`, "info");
					return texto(`Noted as ${r.hueco.id}; the gaps list and the wiki log were updated${r.guardado === "guardado" ? " and saved in Git" : ""}.`);
				}
				if (p.accion === "hueco_resolver") {
					const respuesta = (p.respuesta ?? "").replace(/\s+/g, " ").trim();
					const abierto = listarHuecos(comun.parte).abiertos.find((h) => h.id === (p.hueco ?? "").trim().toUpperCase().replace(/^(\d+)$/, "H$1"));
					if (!abierto) return texto(`There is no open gap "${p.hueco ?? ""}". Open: ${listarHuecos(comun.parte).abiertos.map((h) => h.id).join(", ") || "none"}.`);
					if (!respuesta) return texto("To resolve a gap, give respuesta (the answer).");
					if (ctx.hasUI === false) return texto("Not resolved: closing a gap needs the person's approval, and this session has no screen to ask.");
					const permiso = await pedirPermiso(ctx, `✅ Resolver la pregunta ${abierto.id} de ${comun.proyecto}`, `${abierto.pregunta}\nRespuesta: ${respuesta}`, "Resolver", "No resolver");
					if (!permiso) return texto("The person did NOT approve closing this gap. It stays open. Do not insist or retry unless the person asks.");
					resolverHueco(comun.parte, abierto.id, respuesta);
					anotarRespuesta(comun.parte, { pregunta: abierto.pregunta, respuesta, fuente: `pregunta ${abierto.id}` });
					ctx.ui?.notify?.(`✅ ${comun.proyecto}: pregunta ${abierto.id} resuelta.`, "info");
					return texto(`${abierto.id} resolved, moved to the resolved list and kept in ${PAGINA_RESPUESTAS}. If the answer is a confirmed fact that belongs in another page, also save it there (wiki guardar).`);
				}
				if (p.accion === "respuesta_guardar") {
					const pregunta = (p.pregunta ?? "").trim();
					const respuesta = (p.respuesta ?? "").trim();
					if (!pregunta || !respuesta) return texto("To keep an answer, give pregunta and respuesta.");
					if (ctx.hasUI === false) return texto("Not saved: saving to the project's wiki needs the person's approval, and this session has no screen to ask.");
					const permiso = await pedirPermiso(ctx, `📘 Guardar una respuesta en las páginas de ${comun.proyecto}`, `${pregunta}\nRespuesta: ${respuesta}`);
					if (!permiso) return texto("The person did NOT approve saving this answer. It was not saved. Do not insist or retry unless the person asks.");
					const r = anotarRespuesta(comun.parte, { pregunta, respuesta, fuente: p.fuente });
					ctx.ui?.notify?.(`📘 Páginas de ${comun.proyecto}: respuesta guardada en Preguntas respondidas.`, "info");
					return texto(`Saved in ${r.relativa}${r.guardado === "guardado" ? " and in Git" : ""}. Before asking the person something, check that page first.`);
				}
				return texto("Unknown action. Use leer, guardar, archivar, hueco_anotar, hueco_resolver or respuesta_guardar.");
			} catch (e) {
				return texto(`The wiki could not do it: ${(e as Error).message}`);
			}
		},
	} as never);
}
