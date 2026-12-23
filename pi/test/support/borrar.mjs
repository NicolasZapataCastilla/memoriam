import { chmodSync, lstatSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

function borrarArchivo(ruta) {
	try {
		unlinkSync(ruta);
	} catch (e) {
		if (e?.code === "ENOENT") return;
		if (e?.code !== "EPERM" && e?.code !== "EACCES") throw e;
		chmodSync(ruta, 0o666);
		unlinkSync(ruta);
	}
}

export function borrar(ruta, { carpeta = false } = {}) {
	let info;
	try {
		info = lstatSync(ruta);
	} catch (e) {
		if (e?.code === "ENOENT") return;
		throw e;
	}
	if (info.isSymbolicLink()) {
		try {
			unlinkSync(ruta);
		} catch {
			rmdirSync(ruta);
		}
		return;
	}
	if (!info.isDirectory()) return borrarArchivo(ruta);
	if (!carpeta) throw Object.assign(new Error(`Es una carpeta y no se pidió borrarla con lo que tiene: ${ruta}`), { code: "EISDIR" });
	for (const nombre of readdirSync(ruta)) borrar(join(ruta, nombre), { carpeta: true });
	rmdirSync(ruta);
}
