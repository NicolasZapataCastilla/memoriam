import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const MEMORIA = pathToFileURL(join(import.meta.dirname, "..", "capa", "memoria.ts")).href;

function destino(casa, cwd) {
	const guion = `const M = await import(${JSON.stringify(MEMORIA)}); console.log(JSON.stringify(M.destinoMemoria(${JSON.stringify(cwd)})));`;
	return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", guion], { env: { ...process.env, USERPROFILE: casa, HOME: casa }, encoding: "utf8" }).trim());
}

function proyecto(espacio, nombre, ficha = "proyecto.json") {
	const carpeta = join(espacio, nombre);
	mkdirSync(join(carpeta, "1 Principal"), { recursive: true });
	writeFileSync(join(carpeta, ficha), JSON.stringify({ nombre }));
	return carpeta;
}

test("cada proyecto tiene su base, en cualquier espacio; fuera de ellos, la general", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const a = join(casa, "Proyectos");
		const b = join(casa, "Otros");
		const uno = proyecto(a, "26_11_N01 Uno");
		const dos = proyecto(b, "26_11_N02 Dos");
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [a, b] }));
		const d1 = destino(casa, join(uno, "1 Principal"));
		assert.equal(d1.tipo, "proyecto");
		assert.equal(d1.datos, join(uno, "0_Memoria", ".memoria"), "un proyecto nuevo: la base va en 0_Memoria");
		assert.equal(d1.proyecto, "26_11_N01 Uno");
		assert.equal(destino(casa, join(dos, "1 Principal")).datos, join(dos, "0_Memoria", ".memoria"), "también en el segundo espacio");
		mkdirSync(join(casa, "otra"));
		assert.equal(destino(casa, join(casa, "otra")).tipo, "general");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("solo cuentan la ficha proyecto.json y la lista proyectos: otra ficha u otra clave van a la general", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const a = join(casa, "Proyectos");
		const sinFicha = proyecto(a, "26_11_N01 Otra ficha", "otra.json");
		const bien = proyecto(a, "26_11_N02 Bien");
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [a] }));
		assert.equal(destino(casa, join(bien, "1 Principal")).tipo, "proyecto");
		assert.equal(destino(casa, join(sinFicha, "1 Principal")).tipo, "general", "sin proyecto.json no es un proyecto");
		const sinNombre = join(a, "26_11_N03 Sin nombre");
		mkdirSync(join(sinNombre, "1 Principal"), { recursive: true });
		writeFileSync(join(sinNombre, "proyecto.json"), JSON.stringify({ codigo: "26_11_N03" }));
		assert.equal(destino(casa, join(sinNombre, "1 Principal")).tipo, "general", "una ficha sin nombre no hace proyecto");
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ otros: a }));
		assert.equal(destino(casa, join(bien, "1 Principal")).tipo, "general", "una clave que no es proyectos no cuenta como espacio");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

function carpetaComun(cwd) {
	const guion = `const M = await import(${JSON.stringify(MEMORIA)}); console.log(JSON.stringify(M.carpetaComun(${JSON.stringify(cwd)})));`;
	return JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", guion], { encoding: "utf8" }).trim());
}

test("0_Memoria: un proyecto guarda su base dentro de 0_Memoria, aunque tenga otras carpetas", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const a = join(casa, "Proyectos");
		const nuevo = proyecto(a, "26_12_N01 Nuevo");
		mkdirSync(join(nuevo, "0_Memoria"));
		const conBase = proyecto(a, "26_11_N06 Con base");
		mkdirSync(join(conBase, ".memoria"));
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [a] }));
		assert.equal(destino(casa, join(nuevo, "1 Principal")).datos, join(nuevo, "0_Memoria", ".memoria"));
		assert.equal(destino(casa, join(conBase, "1 Principal")).datos, join(conBase, "0_Memoria", ".memoria"), "una carpeta .memoria suelta no cambia dónde se guarda");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("carpetaComun: siempre 0_Memoria, exista o no", () => {
	const base = mkdtempSync(join(tmpdir(), "comun-"));
	try {
		assert.equal(carpetaComun(base), join(base, "0_Memoria"), "sin crearla");
		mkdirSync(join(base, "0_Memoria"));
		assert.equal(carpetaComun(base), join(base, "0_Memoria"), "ya creada");
	} finally {
		borrar(base, { carpeta: true });
	}
});

test("un proyecto de un solo trabajo (lista trabajos): la carpeta misma es el proyecto, desde ella o cualquier subcarpeta", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const trabajo = join(casa, "Mi tesis");
		mkdirSync(join(trabajo, "capitulos", "uno"), { recursive: true });
		writeFileSync(join(trabajo, "proyecto.json"), JSON.stringify({ nombre: "Mi tesis", modo: "unico" }));
		const sinFicha = join(casa, "Sin ficha");
		mkdirSync(sinFicha);
		const fuera = join(casa, "Fuera");
		mkdirSync(fuera);
		writeFileSync(join(fuera, "proyecto.json"), JSON.stringify({ nombre: "Fuera", modo: "unico" }));
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [], trabajos: [trabajo, sinFicha] }));
		const d = destino(casa, trabajo);
		assert.equal(d.tipo, "proyecto");
		assert.equal(d.carpeta, trabajo);
		assert.equal(d.datos, join(trabajo, "0_Memoria", ".memoria"));
		assert.equal(d.proyecto, "Mi tesis");
		assert.equal(destino(casa, join(trabajo, "capitulos", "uno")).carpeta, trabajo, "desde una subcarpeta, el mismo proyecto");
		assert.equal(destino(casa, sinFicha).tipo, "general", "en la lista pero sin ficha: no es un proyecto");
		assert.equal(destino(casa, fuera).tipo, "general", "con ficha pero fuera de la lista: no es un proyecto");
	} finally {
		borrar(casa, { carpeta: true });
	}
});

test("un proyecto con partes dentro de la carpeta Modular del espacio también tiene su base", () => {
	const casa = mkdtempSync(join(tmpdir(), "casa-"));
	try {
		const a = join(casa, "Proyectos");
		const modular = proyecto(join(a, "Modular"), "26_12_N01 Evento");
		const antes = proyecto(a, "26_11_N01 De antes");
		mkdirSync(join(casa, ".organizacion-agentica"), { recursive: true });
		writeFileSync(join(casa, ".organizacion-agentica", "espacios.json"), JSON.stringify({ proyectos: [a] }));
		const d = destino(casa, join(modular, "1 Principal"));
		assert.equal(d.tipo, "proyecto");
		assert.equal(d.datos, join(modular, "0_Memoria", ".memoria"));
		assert.equal(d.proyecto, "26_12_N01 Evento");
		assert.equal(destino(casa, join(antes, "1 Principal")).datos, join(antes, "0_Memoria", ".memoria"), "los de la raíz siguen igual");
		mkdirSync(join(a, "Modular", "suelta"), { recursive: true });
		assert.equal(destino(casa, join(a, "Modular", "suelta")).tipo, "general", "una carpeta sin ficha dentro de Modular no es proyecto");
	} finally {
		borrar(casa, { carpeta: true });
	}
});
