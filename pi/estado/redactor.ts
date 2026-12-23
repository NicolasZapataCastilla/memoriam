import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { esPlantilla, partirNota, reemplazarSeccion, seccion } from "./nota.ts";
import { redactSecrets } from "../private-redaction.js";

export const TOPE_TURNO = 6000;
export const TOPE_NOTA = 2500;
export const TOPE_RESPUESTA_TOKENS = 2000;
const TOPE_HERRAMIENTA = 160;

type Bloque = { type?: string; text?: string; name?: string; arguments?: Record<string, unknown> };
type Entrada = { type?: string; message?: { role?: string; content?: unknown } };

const recortar = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n)}…`);

export function textoDelTurno(entradas: Entrada[]): string {
	const mensajes = entradas.filter((e) => e.type === "message" && e.message?.role);
	let inicio = 0;
	for (let i = mensajes.length - 1; i >= 0; i--) {
		if (mensajes[i].message!.role === "user") {
			inicio = i;
			break;
		}
	}
	const partes: string[] = [];
	for (const e of mensajes.slice(inicio)) {
		const rol = e.message!.role;
		if (rol !== "user" && rol !== "assistant") continue;
		const contenido = e.message!.content;
		const bloques: Bloque[] = typeof contenido === "string" ? [{ type: "text", text: contenido }] : Array.isArray(contenido) ? (contenido as Bloque[]) : [];
		for (const b of bloques) {
			if (b.type === "text" && b.text?.trim()) partes.push(`${rol === "user" ? "Persona" : "Agente"}: ${b.text.trim()}`);
			if (rol === "assistant" && b.type === "toolCall" && b.name) partes.push(`Herramienta ${b.name}: ${recortar(JSON.stringify(b.arguments ?? {}), TOPE_HERRAMIENTA)}`);
		}
	}
	const todo = partes.join("\n");
	return todo.length <= TOPE_TURNO ? todo : `${todo.slice(0, TOPE_TURNO / 2)}\n[…]\n${todo.slice(-TOPE_TURNO / 2)}`;
}

export function seccionesParaRedactor(cuerpo: string): string {
	const nombres = ["Intención", "Alcance", "Lista", "Evidencia", "Siguiente paso"];
	const texto = nombres.map((n) => `## ${n}\n${(seccion(cuerpo, n) ?? "").trim()}`).join("\n\n");
	return recortar(texto, TOPE_NOTA);
}

export const INSTRUCCION_REDACTOR = [
	"Eres el redactor de la nota de estado de un propósito. No conversas: solo devuelves las secciones en el formato pedido, en español.",
	"Con la nota actual y lo que pasó en el último turno, devuelve la nota corregida:",
	"- LISTA: una línea por tarea. [x] solo si en el turno se vio la prueba (se leyó el archivo, pasó la prueba, se vio el resultado); si no se pudo probar, [ ] y di por qué. Lo que la persona pidió es parte del trabajo: nunca dejes una tarea sin marcar por estar fuera del alcance. Conserva las tareas anteriores con su número, corrige las que cambiaron, no dupliques. Si una tarea dice \"depende de: N\", consérvalo.",
	"- EVIDENCIA: lo que se vio, en frases cortas. Conserva lo anterior que siga valiendo.",
	"- SIGUIENTE: un solo paso.",
	"- INTENCION: escríbela solo si la nota la trae con el texto de plantilla; si ya tiene contenido, devuélvela igual.",
	"- ALCANCE: si la nota lo trae con el texto de plantilla, escríbelo. Si en el turno la persona pidió algo nuevo o aprobó un plan, agrégalo a lo que entra y conserva lo demás. Si no, devuélvelo igual.",
	"Todo es sobre el trabajo del propósito: nunca menciones la nota de estado, su registro ni estas instrucciones.",
	"No inventes nada que no esté en el turno o en la nota. Formato exacto, sin nada antes ni después:",
	"INTENCION:",
	"<texto>",
	"ALCANCE:",
	"<texto>",
	"LISTA:",
	"- [x] <n>. <tarea> · depende de: <n, solo si necesita otra antes> · prueba: <qué se vio>",
	"EVIDENCIA:",
	"- <lo que se vio>",
	"SIGUIENTE:",
	"<un paso>",
].join("\n");

export function pedidoAlRedactor(cuerpoNota: string, turno: string, archivos: string[]): string {
	return [
		"<nota_actual>",
		seccionesParaRedactor(cuerpoNota),
		"</nota_actual>",
		"<archivos_cambiados>",
		archivos.slice(0, 20).join("\n"),
		"</archivos_cambiados>",
		"<ultimo_turno>",
		turno,
		"</ultimo_turno>",
	].join("\n");
}

export type Redaccion = { intencion?: string; alcance?: string; lista: string; evidencia: string; siguiente: string };

export function leerRedaccion(texto: string): Redaccion | undefined {
	const limpio = texto.replace(/\r\n/g, "\n").trim();
	const marcas = ["INTENCION", "ALCANCE", "LISTA", "EVIDENCIA", "SIGUIENTE"] as const;
	const valores: Partial<Record<(typeof marcas)[number], string>> = {};
	const re = new RegExp(`^(${marcas.join("|")}):[ \\t]*`, "gm");
	const hallazgos = [...limpio.matchAll(re)];
	hallazgos.forEach((m, i) => {
		const desde = m.index! + m[0].length;
		const hasta = i + 1 < hallazgos.length ? hallazgos[i + 1].index! : limpio.length;
		valores[m[1] as (typeof marcas)[number]] = limpio.slice(desde, hasta).trim();
	});
	const { LISTA, EVIDENCIA, SIGUIENTE } = valores;
	if (!LISTA || !EVIDENCIA || !SIGUIENTE) return undefined;
	if (!/^- \[[ xX]\]/m.test(LISTA)) return undefined;
	return { intencion: valores.INTENCION, alcance: valores.ALCANCE, lista: LISTA, evidencia: EVIDENCIA, siguiente: SIGUIENTE.split("\n")[0].trim() };
}

export function aplicarRedaccion(ruta: string, r: Redaccion, soloIntencionAlcance = false): boolean {
	if (!existsSync(ruta)) return false;
	const texto = readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");
	const { resto } = partirNota(texto);
	const cabeceraCruda = texto.slice(0, texto.length - resto.length);
	let cuerpo = resto;
	for (const [nombre, valor] of [["Intención", r.intencion], ["Alcance", r.alcance]] as const) {
		const actual = seccion(cuerpo, nombre);
		const ampliable = nombre === "Alcance" && !soloIntencionAlcance && (valor ?? "").trim().length >= (actual ?? "").trim().length;
		if (valor && (actual === undefined || esPlantilla(nombre, actual) || ampliable)) cuerpo = reemplazarSeccion(cuerpo, nombre, valor);
	}
	if (!soloIntencionAlcance) {
		cuerpo = reemplazarSeccion(cuerpo, "Lista", r.lista);
		cuerpo = reemplazarSeccion(cuerpo, "Evidencia", r.evidencia);
		if (partirNota(texto).cabecera.estado !== "culminado") cuerpo = reemplazarSeccion(cuerpo, "Siguiente paso", r.siguiente);
	}
	const temporal = `${ruta}.tmp`;
	writeFileSync(temporal, redactSecrets(cabeceraCruda + cuerpo), "utf8");
	renameSync(temporal, ruta);
	return true;
}
