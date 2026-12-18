import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { redactSecrets } from "../private-redaction.js";

export const CARPETA_NOTAS = join(".memoriam", "propositos");
export const ARCHIVO_NOTA = "nota.md";
export const EN_PROCESO = "en proceso";
export const CULMINADO = "culminado";

export type Cabecera = Record<string, string>;
export type Nota = { ruta: string; cabecera: Cabecera; titulo: string; cuerpo: string };

export const rutaNota = (carpeta: string, id: string) => join(carpeta, CARPETA_NOTAS, id, ARCHIVO_NOTA);

const SECCIONES = ["Intención", "Alcance", "Lista", "Evidencia", "Siguiente paso"] as const;

function escribir(ruta: string, texto: string): void {
	mkdirSync(dirname(ruta), { recursive: true });
	const temporal = `${ruta}.tmp`;
	writeFileSync(temporal, redactSecrets(texto), "utf8");
	renameSync(temporal, ruta);
}

export function partirNota(texto: string): { cabecera: Cabecera; resto: string } {
	const limpio = texto.replace(/\r\n/g, "\n");
	const m = /^---\n([\s\S]*?)\n---\n?/.exec(limpio);
	if (!m) return { cabecera: {}, resto: limpio };
	const cabecera: Cabecera = {};
	for (const linea of m[1].split("\n")) {
		const i = linea.indexOf(":");
		if (i > 0) cabecera[linea.slice(0, i).trim()] = linea.slice(i + 1).trim();
	}
	return { cabecera, resto: limpio.slice(m[0].length) };
}

function armar(cabecera: Cabecera, resto: string): string {
	const lineas = Object.entries(cabecera).map(([k, v]) => `${k}: ${v}`);
	return `---\n${lineas.join("\n")}\n---\n${resto.startsWith("\n") ? resto.slice(1) : resto}`;
}

export function leerNota(ruta: string): Nota | undefined {
	if (!existsSync(ruta)) return undefined;
	const { cabecera, resto } = partirNota(readFileSync(ruta, "utf8"));
	const titulo = /^#\s+(.+)$/m.exec(resto)?.[1]?.trim() ?? "";
	return { ruta, cabecera, titulo, cuerpo: resto };
}

export type DatosNuevaNota = { id: string; nombre: string; autor?: string; rama?: string; intencion?: string };

export function crearNota(carpeta: string, datos: DatosNuevaNota): { ruta: string; nueva: boolean } {
	const ruta = rutaNota(carpeta, datos.id);
	if (existsSync(ruta)) return { ruta, nueva: false };
	const cabecera: Cabecera = {
		autor: datos.autor?.trim() || "(sin nombre)",
		rama: datos.rama?.trim() || "(sin rama)",
		estado: EN_PROCESO,
		creado: new Date().toISOString(),
	};
	const cuerpo = [
		`# ${datos.nombre.trim()}`,
		"",
		"## Intención",
		datos.intencion?.trim() || "Qué cambia y por qué vale la pena.",
		"",
		"## Alcance",
		"Qué entra y qué queda fuera.",
		"",
		"## Lista",
		"Una línea por tarea, con lo que prueba que está hecha. Se marca [x] solo cuando se vio la prueba.",
		"",
		"## Evidencia",
		"Lo que se vio al probar cada tarea.",
		"",
		"## Siguiente paso",
		"Uno solo, para que una interrupción no cueste nada.",
		"",
	].join("\n");
	escribir(ruta, armar(cabecera, cuerpo));
	return { ruta, nueva: true };
}

export function todasLasNotas(carpeta: string): (Nota & { hora: number })[] {
	const madre = join(carpeta, CARPETA_NOTAS);
	if (!existsSync(madre)) return [];
	const notas: (Nota & { hora: number })[] = [];
	for (const d of readdirSync(madre, { withFileTypes: true })) {
		if (!d.isDirectory()) continue;
		const ruta = join(madre, d.name, ARCHIVO_NOTA);
		const n = leerNota(ruta);
		if (n) notas.push({ ...n, hora: statSync(ruta).mtimeMs });
	}
	return notas;
}

export function notasEnProceso(carpeta: string): Nota[] {
	const madre = join(carpeta, CARPETA_NOTAS);
	if (!existsSync(madre)) return [];
	const notas: Nota[] = [];
	for (const d of readdirSync(madre, { withFileTypes: true })) {
		if (!d.isDirectory()) continue;
		const n = leerNota(join(madre, d.name, ARCHIVO_NOTA));
		if (n && n.cabecera.estado === EN_PROCESO) notas.push(n);
	}
	return notas;
}

export function reemplazarSeccion(cuerpo: string, seccion: string, texto: string): string {
	const lineas = cuerpo.split("\n");
	const inicio = lineas.findIndex((l) => l.trim() === `## ${seccion}`);
	if (inicio < 0) return `${cuerpo.replace(/\n*$/, "\n")}\n## ${seccion}\n${texto}\n`;
	let fin = lineas.findIndex((l, i) => i > inicio && /^##\s/.test(l));
	if (fin < 0) fin = lineas.length;
	return [...lineas.slice(0, inicio + 1), texto, "", ...lineas.slice(fin)].join("\n").replace(/\n{3,}/g, "\n\n");
}

export function cerrarNota(ruta: string, donde: string, cuando = new Date()): boolean {
	return cerrarCon(ruta, cuando, (fecha) => `Culminado: unido a ${donde} el ${fecha}.`, true);
}

const hablaDeUnir = (texto: string) => /\b(uni[óo]n|unir|unirla|unirlo|unid[oa]s?|merge(ar|ad[oa])?)\b/i.test(texto);

export function cerrarNotaSinUnion(ruta: string, cuando = new Date()): boolean {
	return cerrarCon(ruta, cuando, (fecha) => `Culminado el ${fecha} (trabajado directo en la carpeta, sin rama).`);
}

function cerrarCon(ruta: string, cuando: Date, frase: (fecha: string) => string, porUnion = false): boolean {
	const n = leerNota(ruta);
	if (!n || n.cabecera.estado === CULMINADO) return false;
	const fecha = `${cuando.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" })} a las ${cuando.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false })}`;
	const cabecera: Cabecera = { ...n.cabecera, estado: CULMINADO, culminado: cuando.toISOString() };
	const anterior = (seccion(n.cuerpo, "Siguiente paso") ?? "").trim();
	const sigueAbierto = anterior && !esPlantilla("Siguiente paso", anterior) && !(porUnion && hablaDeUnir(anterior));
	const abierto = sigueAbierto ? `\nQuedó abierto: ${anterior}` : "";
	let cuerpo = reemplazarSeccion(n.cuerpo, "Siguiente paso", `${frase(fecha)}${abierto}`);
	if (porUnion) {
		const lista = seccion(cuerpo, "Lista");
		if (lista !== undefined) {
			const marcada = lista
				.split("\n")
				.map((l) => (/^- \[ \]/.test(l) && hablaDeUnir(l) ? `${l.replace(/^- \[ \]/, "- [x]").replace(/\s*·\s*prueba:.*$/, "")} · prueba: unido el ${fecha}` : l))
				.join("\n");
			if (marcada !== lista) cuerpo = reemplazarSeccion(cuerpo, "Lista", marcada.trim());
		}
	}
	escribir(ruta, armar(cabecera, cuerpo));
	return true;
}

export function seccion(cuerpo: string, nombre: string): string | undefined {
	const lineas = cuerpo.split("\n");
	const inicio = lineas.findIndex((l) => l.trim() === `## ${nombre}`);
	if (inicio < 0) return undefined;
	let fin = lineas.findIndex((l, i) => i > inicio && /^##\s/.test(l));
	if (fin < 0) fin = lineas.length;
	return lineas.slice(inicio + 1, fin).join("\n");
}

export const PLANTILLA: Record<string, string> = {
	"Intención": "Qué cambia y por qué vale la pena.",
	"Alcance": "Qué entra y qué queda fuera.",
	"Lista": "Una línea por tarea, con lo que prueba que está hecha. Se marca [x] solo cuando se vio la prueba.",
	"Evidencia": "Lo que se vio al probar cada tarea.",
	"Siguiente paso": "Uno solo, para que una interrupción no cueste nada.",
};
export const esPlantilla = (nombre: string, texto: string) => texto.trim() === PLANTILLA[nombre];

const TAREA = /^- \[([ xX])\]\s*(\d+)[.)]\s/;
const DEPENDE = /depende de:\s*([\d\s,y]+)/i;

export const usaDependencias = (lista: string): boolean => lista.split("\n").some((l) => TAREA.test(l) && DEPENDE.test(l));

export function tareasDisponibles(lista: string): number[] {
	const tareas = new Map<number, { hecha: boolean; depende: number[] }>();
	for (const linea of lista.split("\n")) {
		const m = TAREA.exec(linea);
		if (!m) continue;
		const depende = (DEPENDE.exec(linea)?.[1] ?? "").match(/\d+/g)?.map(Number) ?? [];
		tareas.set(Number(m[2]), { hecha: m[1] !== " ", depende });
	}
	return [...tareas]
		.filter(([, t]) => !t.hecha && t.depende.every((d) => tareas.get(d)?.hecha === true))
		.map(([n]) => n)
		.sort((a, b) => a - b);
}

export function seccionesSinLlenar(nota: Nota): string[] {
	return Object.keys(PLANTILLA).filter((s) => {
		const t = seccion(nota.cuerpo, s);
		return t === undefined || esPlantilla(s, t);
	});
}

export { SECCIONES };
