import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { randomUUID } from "node:crypto";
import { relative } from "node:path";
import { notasEnProceso, seccion, seccionesSinLlenar, leerNota, tareasDisponibles, todasLasNotas, usaDependencias, type Nota } from "./nota.ts";
import { archivosTrabajados, fotoDeCambios, horaDe, type Foto } from "./vigilancia.ts";
import { lineaRegistro, registrarEnNota } from "./registro.ts";
import { guardarNota } from "./guardar.ts";

const guardarLaNota = (ruta: string) => guardarNota(ruta, `Nota de estado: ${leerNota(ruta)?.titulo || "al día"}`);
import { aplicarRedaccion, INSTRUCCION_REDACTOR, leerRedaccion, pedidoAlRedactor, textoDelTurno, TOPE_RESPUESTA_TOKENS } from "./redactor.ts";

type Modelo = { provider: string; id: string };
type Ctx = {
	cwd: string;
	hasUI?: boolean;
	ui?: { notify?: (texto: string, tipo?: "info" | "warning" | "error") => void };
	model?: Modelo;
	sessionManager?: { getBranch?: () => unknown[] };
	modelRegistry?: {
		find?: (proveedor: string, id: string) => Modelo | undefined;
		hasConfiguredAuth?: (m: Modelo) => boolean;
		complete?: (m: Modelo, contexto: unknown, opciones?: unknown) => Promise<{ content?: { type: string; text?: string }[]; usage?: { input?: number; output?: number }; stopReason?: string; errorMessage?: string }>;
	};
};

export const REDACTOR_POR_DEFECTO = "claude-bridge/claude-sonnet-5-5";

export function notaVigente(carpeta: string): Nota | undefined {
	const notas = notasEnProceso(carpeta);
	if (notas.length <= 1) return notas[0];
	return [...notas].sort((a, b) => (b.cabecera.creado ?? "").localeCompare(a.cabecera.creado ?? ""))[0];
}

export function instruccionNota(nota: Nota, carpeta: string): string {
	const ruta = relative(carpeta, nota.ruta).replace(/\\/g, "/");
	const vacias = seccionesSinLlenar(nota).filter((s) => s === "Intención" || s === "Alcance");
	const lista = seccion(nota.cuerpo, "Lista") ?? "";
	const disponibles = usaDependencias(lista) ? tareasDisponibles(lista) : [];
	return [
		"<nota_de_estado>",
		`Este trabajo tiene una nota de estado en proceso: ${ruta} (propósito "${nota.titulo}").`,
		"Léela antes de empezar. Al terminar cada tarea, actualízala ahí mismo: Lista (marca [x] solo cuando viste la prueba; lo que no se pudo probar, anótalo así), Evidencia (lo que viste) y Siguiente paso (uno solo). Corrige lo que quedó viejo en lugar de agregar otra versión. No cambies la cabecera ni el Registro.",
		vacias.length ? `${vacias.join(" y ")} siguen con el texto de la plantilla: llénalas con lo que se busca en este propósito.` : "",
		disponibles.length ? `Tareas con sus dependencias hechas, que ya se pueden hacer${disponibles.length > 1 ? " (en paralelo si no tocan los mismos archivos)" : ""}: ${disponibles.join(", ")}.` : "",
		"</nota_de_estado>",
	].filter(Boolean).join("\n");
}

export function redactorDelReparto(cwd: string): string | null | undefined {
	const senal = (globalThis as { [k: symbol]: { modeloDe?: (puesto: string, cwd: string) => string | null | undefined } | undefined })[Symbol.for("organizacion-agentica.reparto")];
	try {
		return senal?.modeloDe?.("redactor", cwd);
	} catch {
		return undefined;
	}
}

export function modeloRedactor(ctx: Ctx, configurado = process.env.MEMORIAM_REDACTOR?.trim() || redactorDelReparto(ctx.cwd) || REDACTOR_POR_DEFECTO): Modelo | undefined {
	const i = configurado.indexOf("/");
	const elegido = i > 0 ? ctx.modelRegistry?.find?.(configurado.slice(0, i), configurado.slice(i + 1)) : undefined;
	const usable = (m?: Modelo) => !!m && (ctx.modelRegistry?.hasConfiguredAuth?.(m) ?? true);
	if (usable(elegido)) return elegido;
	return usable(ctx.model) ? ctx.model : undefined;
}

export function respaldoDelRedactor(ctx: Ctx, usado: Modelo): Modelo | undefined {
	if (process.env.MEMORIAM_REDACTOR?.trim()) return undefined;
	const senal = (globalThis as { [k: symbol]: { respaldosDe?: (puesto: string, cwd: string) => string[] } | undefined })[Symbol.for("organizacion-agentica.reparto")];
	try {
		for (const ocupa of senal?.respaldosDe?.("redactor", ctx.cwd) ?? []) {
			const i = ocupa.indexOf("/");
			if (i <= 0 || ocupa === `${usado.provider}/${usado.id}`) continue;
			const m = ctx.modelRegistry?.find?.(ocupa.slice(0, i), ocupa.slice(i + 1));
			if (m && (ctx.modelRegistry?.hasConfiguredAuth?.(m) ?? true)) return m;
		}
	} catch {
	}
	return undefined;
}

const CUPO_EN_TOPE = "cupo de su cuenta en el tope";

export function cuentaEnTope(proveedor: string, senal: { frenado?: boolean; cuentas?: string[] } | undefined): boolean {
	if (!senal) return false;
	if (Array.isArray(senal.cuentas)) return senal.cuentas.includes(proveedor);
	return !!senal.frenado && /claude/i.test(proveedor);
}

export type ResultadoRedactor = { ok: true; tokens: number; estimado: boolean; modelo: string } | { ok: false; motivo: string };

export async function redactar(ctx: Ctx, ruta: string, archivos: string[], soloIntencionAlcance = false): Promise<ResultadoRedactor> {
	try {
		if (!process.env.MEMORIAM_REDACTOR?.trim() && redactorDelReparto(ctx.cwd) === null) return { ok: false, motivo: CUPO_EN_TOPE };
		const modelo = modeloRedactor(ctx);
		if (!modelo || !ctx.modelRegistry?.complete) return { ok: false, motivo: "sin modelo para el redactor" };
		const cupo = (globalThis as { [k: symbol]: { frenado?: boolean; cuentas?: string[] } | undefined })[Symbol.for("organizacion-agentica.cupo")];
		if (cuentaEnTope(String((modelo as { provider?: string }).provider ?? ""), cupo)) return { ok: false, motivo: CUPO_EN_TOPE };
		const nota = leerNota(ruta);
		if (!nota) return { ok: false, motivo: "no se pudo leer la nota" };
		const turno = textoDelTurno((ctx.sessionManager?.getBranch?.() ?? []) as never[]);
		if (!turno.trim()) return { ok: false, motivo: "turno sin texto" };
		const pedido = pedidoAlRedactor(nota.cuerpo, turno, archivos);
		const completar = ctx.modelRegistry.complete.bind(ctx.modelRegistry);
		const pedirA = async (m: Modelo) => {
			const respuesta = await completar(
			m,
			{
				systemPrompt: INSTRUCCION_REDACTOR,
				messages: [{ role: "user", content: [{ type: "text", text: pedido }], timestamp: Date.now() }],
			},
			{ maxTokens: TOPE_RESPUESTA_TOKENS, cacheRetention: "none", sessionId: randomUUID() },
			);
			const texto = (respuesta.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
			const redaccion = leerRedaccion(texto);
			const motivo = respuesta.errorMessage
				? `error del modelo: ${respuesta.errorMessage.slice(0, 80)}`
				: respuesta.stopReason === "length" ? "respuesta cortada por su tope" : "respuesta sin el formato pedido";
			const reportado = (respuesta.usage?.input ?? 0) + (respuesta.usage?.output ?? 0);
			const estimado = Math.ceil((INSTRUCCION_REDACTOR.length + pedido.length + texto.length) / 4);
			return { redaccion, motivo, reportado, estimado, modelo: m };
		};
		let r = await pedirA(modelo);
		let gastados = r.reportado || r.estimado;
		if (!r.redaccion) {
			const respaldo = respaldoDelRedactor(ctx, modelo);
			if (respaldo && !cuentaEnTope(respaldo.provider, cupo)) {
				const primero = r.motivo;
				r = await pedirA(respaldo);
				gastados += r.reportado || r.estimado;
				if (!r.redaccion) r.motivo = `${primero}; con el respaldo, ${r.motivo}`;
			}
		}
		if (!r.redaccion) return { ok: false, motivo: r.motivo };
		aplicarRedaccion(ruta, r.redaccion, soloIntencionAlcance);
		return { ok: true, tokens: gastados, estimado: !r.reportado, modelo: `${r.modelo.provider}/${r.modelo.id}` };
	} catch (e) {
		return { ok: false, motivo: (e as Error).message.slice(0, 80) };
	}
}

export default function estado(pi: ExtensionAPI): void {
	let foto: Foto | undefined;
	let notaAlEmpezar: { ruta: string; hora: number } | undefined;
	let pendiente: Promise<void> | undefined;
	let inicioTurno = 0;

	pi.on("before_agent_start", async (evento: { systemPromptOptions?: unknown }, contexto) => {
		const ctx = contexto as unknown as Ctx;
		if (pendiente) await Promise.race([pendiente, new Promise((r) => setTimeout(r, 20_000))]);
		foto = undefined;
		notaAlEmpezar = undefined;
		inicioTurno = Date.now();
		try {
			foto = fotoDeCambios(ctx.cwd);
			const nota = notaVigente(ctx.cwd);
			if (!nota) return undefined;
			notaAlEmpezar = { ruta: nota.ruta, hora: horaDe(nota.ruta) };
			const bloque = instruccionNota(nota, ctx.cwd);
			const opciones = evento.systemPromptOptions as { appendSystemPrompt?: string } | undefined;
			if (opciones && typeof opciones === "object" && !(opciones.appendSystemPrompt ?? "").includes(bloque)) {
				opciones.appendSystemPrompt = opciones.appendSystemPrompt ? `${opciones.appendSystemPrompt}\n\n${bloque}` : bloque;
			}
		} catch {
		}
		return undefined;
	});

	pi.on("agent_end", (_evento, contexto) => {
		const ctx = contexto as unknown as Ctx;
		const antes = foto;
		let nota = notaAlEmpezar;
		foto = undefined;
		notaAlEmpezar = undefined;
		if (!antes) return;
		if (!nota) {
			const nueva = notaVigente(ctx.cwd) ?? todasLasNotas(ctx.cwd).filter((n) => n.hora >= inicioTurno - 1000).sort((a, b) => b.hora - a.hora)[0];
			if (!nueva) return;
			nota = { ruta: nueva.ruta, hora: -1 };
		}
		let trabajados: string[] = [];
		try {
			trabajados = archivosTrabajados(antes, fotoDeCambios(ctx.cwd));
		} catch {
			return;
		}
		if (trabajados.length === 0) return;
		const actual = leerNota(nota.ruta);
		const enBlanco = actual ? ["Lista", "Evidencia"].every((s) => seccionesSinLlenar(actual).includes(s)) : true;
		const laActualizoElAgente = horaDe(nota.ruta) !== nota.hora && !enBlanco;
		const faltanIntencionAlcance = actual ? ["Intención", "Alcance"].some((s) => seccionesSinLlenar(actual).includes(s)) : false;
		if (laActualizoElAgente && !faltanIntencionAlcance) {
			try {
				registrarEnNota(nota.ruta, lineaRegistro(trabajados));
			} catch {
			}
			guardarLaNota(nota.ruta);
			return;
		}
		const solo = laActualizoElAgente;
		pendiente = (async () => {
			const r = await redactar(ctx, nota.ruta, trabajados, solo);
			const hecho = solo ? "intención y alcance redactados aparte" : "nota redactada aparte";
			try {
				registrarEnNota(nota.ruta, lineaRegistro(trabajados, new Date(), r.ok ? `${hecho} (${r.estimado ? "~" : ""}${r.tokens} tokens)` : `nota sin redactar: ${r.motivo}`));
			} catch {
			}
			guardarLaNota(nota.ruta);
			if (!r.ok && r.motivo !== CUPO_EN_TOPE && ctx.hasUI !== false) ctx.ui?.notify?.(`La nota de estado quedó desactualizada (${r.motivo}). Los archivos tocados quedaron en su Registro; se vuelve a intentar en el próximo turno con cambios.`, "warning");
		})().finally(() => {
			pendiente = undefined;
		});
	});
}
