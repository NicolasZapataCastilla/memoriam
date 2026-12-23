import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve, isAbsolute } from "node:path";

export const CARPETA_MEMORIA = ".memoria";
export const PARTE_COMUN = "0_Memoria";
export const esParteComun = (nombre: string): boolean => nombre === PARTE_COMUN;
export const FICHA_DE_PROYECTO = "proyecto.json";
export const CARPETA_MODULAR = "Modular";
const ARCHIVO_ESPACIOS = join(homedir(), ".organizacion-agentica", "espacios.json");

export type Destino =
	| { tipo: "proyecto"; carpeta: string; datos: string; proyecto: string }
	| { tipo: "general"; datos?: string };

function leerJson<T>(ruta: string): T | undefined {
	try {
		return JSON.parse(readFileSync(ruta, "utf8").replace(/^﻿/, "")) as T;
	} catch {
		return undefined;
	}
}

function dentroDe(ruta: string, base: string): boolean {
	const r = relative(resolve(base).toLowerCase(), resolve(ruta).toLowerCase());
	return r === "" || (!r.startsWith("..") && !isAbsolute(r));
}

export function nombreDeFicha(carpeta: string): string | undefined {
	const nombre = leerJson<{ nombre?: unknown }>(join(carpeta, FICHA_DE_PROYECTO))?.nombre;
	return typeof nombre === "string" && nombre.trim() ? nombre.trim() : undefined;
}

export const esCarpetaDeProyecto = (carpeta: string): boolean => nombreDeFicha(carpeta) !== undefined;

function carpetaProyecto(cwd: string, espacio: string): string | undefined {
	if (!dentroDe(cwd, espacio)) return undefined;
	let actual = resolve(cwd);
	while (dirname(actual) !== actual) {
		if (resolve(dirname(actual)).toLowerCase() === resolve(espacio).toLowerCase()) {
			return esCarpetaDeProyecto(actual) ? actual : undefined;
		}
		actual = dirname(actual);
	}
	return undefined;
}

export function carpetaComun(carpetaProyecto: string): string {
	return join(carpetaProyecto, PARTE_COMUN);
}

export function carpetaDeLaBase(carpetaProyecto: string): string {
	return join(carpetaProyecto, PARTE_COMUN, CARPETA_MEMORIA);
}

export function nombreProyecto(carpeta: string): string {
	return nombreDeFicha(carpeta) ?? basename(carpeta);
}

export function destinoMemoria(cwd: string, base?: string): Destino {
	const lista = leerJson<{ proyectos?: unknown; trabajos?: unknown }>(ARCHIVO_ESPACIOS);
	for (const trabajo of Array.isArray(lista?.trabajos) ? lista.trabajos : []) {
		if (typeof trabajo !== "string" || !trabajo.trim() || !dentroDe(cwd, trabajo) || !esCarpetaDeProyecto(trabajo)) continue;
		const carpeta = resolve(trabajo);
		return { tipo: "proyecto", carpeta, datos: carpetaDeLaBase(carpeta), proyecto: nombreProyecto(carpeta) };
	}
	for (const espacio of Array.isArray(lista?.proyectos) ? lista.proyectos : []) {
		if (typeof espacio !== "string" || !espacio.trim()) continue;
		const carpeta = carpetaProyecto(cwd, join(espacio, CARPETA_MODULAR)) ?? carpetaProyecto(cwd, espacio);
		if (carpeta) return { tipo: "proyecto", carpeta, datos: carpetaDeLaBase(carpeta), proyecto: nombreProyecto(carpeta) };
	}
	return { tipo: "general", datos: base };
}

function raizGit(cwd: string, tope: string): string | undefined {
	let actual = resolve(cwd);
	while (dentroDe(actual, tope)) {
		if (existsSync(join(actual, ".git"))) return actual;
		if (dirname(actual) === actual) break;
		actual = dirname(actual);
	}
	return undefined;
}

export function escribirProyecto(carpeta: string, proyecto: string): boolean {
	const archivo = join(carpeta, ".engram", "config.json");
	const actual = leerJson<{ project_name?: string }>(archivo);
	if (actual?.project_name?.trim()) return false;
	mkdirSync(dirname(archivo), { recursive: true });
	writeFileSync(archivo, JSON.stringify({ ...(actual ?? {}), project_name: proyecto }, null, 2) + "\n", "utf8");
	return true;
}

export function prepararMemoria(cwd: string, base?: string): Destino {
	const destino = destinoMemoria(cwd, base);
	if (destino.datos) {
		mkdirSync(destino.datos, { recursive: true });
		process.env.ENGRAM_DATA_DIR = destino.datos;
	} else {
		delete process.env.ENGRAM_DATA_DIR;
	}
	if (destino.tipo === "proyecto") {
		const raiz = raizGit(cwd, destino.carpeta);
		if (raiz && resolve(raiz).toLowerCase() !== resolve(destino.carpeta).toLowerCase()) {
			try {
				escribirProyecto(raiz, destino.proyecto);
			} catch {
			}
		}
	}
	return destino;
}
