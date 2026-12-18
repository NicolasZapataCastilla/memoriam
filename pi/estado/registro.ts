import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { PLANTILLA, partirNota, reemplazarSeccion, seccion } from "./nota.ts";
import { redactSecrets } from "../private-redaction.js";

export const MAX_LINEAS_REGISTRO = 40;

export function horaCorta(cuando = new Date()): string {
	const dos = (n: number) => String(n).padStart(2, "0");
	return `${dos(cuando.getDate())}/${dos(cuando.getMonth() + 1)} ${dos(cuando.getHours())}:${dos(cuando.getMinutes())}`;
}

export function lineaRegistro(archivos: string[], cuando = new Date(), marca?: string): string {
	const nombrados = archivos.slice(0, 8).join(", ");
	const resto = archivos.length > 8 ? ` y ${archivos.length - 8} más` : "";
	return `- ${horaCorta(cuando)} · ${nombrados}${resto}${marca ? ` · ${marca}` : ""}`;
}

export function agregarLinea(registroActual: string | undefined, linea: string): string {
	const lineas = (registroActual ?? "").split("\n").map((l) => l.trimEnd()).filter((l) => l.startsWith("- "));
	return [...lineas, linea].slice(-MAX_LINEAS_REGISTRO).join("\n");
}

export function registrarEnNota(ruta: string, linea: string): boolean {
	if (!existsSync(ruta)) return false;
	const texto = readFileSync(ruta, "utf8").replace(/\r\n/g, "\n");
	const { resto } = partirNota(texto);
	const cabeceraCruda = texto.slice(0, texto.length - resto.length);
	let nuevo = reemplazarSeccion(resto, "Registro", agregarLinea(seccion(resto, "Registro"), linea));
	for (const nombre of ["Lista", "Evidencia"]) {
		const actual = seccion(nuevo, nombre);
		const frase = PLANTILLA[nombre];
		if (actual?.includes(frase) && actual.replace(frase, "").trim()) {
			nuevo = reemplazarSeccion(nuevo, nombre, actual.replace(frase, "").replace(/^\n+/, "").trimEnd());
		}
	}
	const temporal = `${ruta}.tmp`;
	writeFileSync(temporal, redactSecrets(cabeceraCruda + nuevo), "utf8");
	renameSync(temporal, ruta);
	return true;
}
