import assert from "node:assert/strict";
import { test } from "node:test";
import { importPluginFromSandbox, withPluginSandbox } from "./plugin-sandbox.mjs";

const DIRECTAS = ["mem_context", "mem_get_observation", "mem_save", "mem_search", "mem_session_summary", "mem_update"];

async function cargar(sandbox, activas) {
	const tools = new Map();
	const eventos = new Map();
	let fijadas;
	const pi = {
		registerTool(tool) { tools.set(tool.name, tool); },
		on(nombre, fn) { eventos.set(nombre, [...(eventos.get(nombre) ?? []), fn]); },
		getActiveTools: () => [...activas],
		setActiveTools(nombres) { fijadas = nombres; },
	};
	(await importPluginFromSandbox(sandbox))(pi);
	return { tools, eventos, fijadas: () => fijadas };
}

test("solo las herramientas del protocolo son directas; las demás son diferidas con su propia descripción", async () => {
	await withPluginSandbox("memoriam-diferidas-", async ({ sandbox }) => {
		const { tools } = await cargar(sandbox, ["read", "tool_search"]);
		const directas = [...tools.values()].filter((t) => t.exposure === "direct").map((t) => t.name).sort();
		assert.deepEqual(directas, DIRECTAS);
		const diferidas = [...tools.values()].filter((t) => t.exposure === "deferred");
		assert.equal(diferidas.length + directas.length, tools.size);
		const descripciones = new Set(diferidas.map((t) => t.description));
		assert.equal(descripciones.size, diferidas.length, "cada diferida se distingue en la búsqueda");
		for (const t of diferidas) assert.doesNotMatch(t.description, /Compact UI/);
	});
});

test("sin tool_search activa, las diferidas se declaran al abrir la sesión; con tool_search, no", async () => {
	await withPluginSandbox("memoriam-diferidas-sin-busqueda-", async ({ sandbox }) => {
		const sin = await cargar(sandbox, ["read", ...DIRECTAS]);
		const alAbrir = sin.eventos.get("session_start")?.at(-1);
		assert.ok(alAbrir);
		await alAbrir({}, { sessionManager: {}, cwd: sandbox }).catch(() => {});
		const fijadas = sin.fijadas();
		assert.ok(fijadas?.includes("mem_doctor"), "mem_doctor queda declarada");
		assert.ok(fijadas?.includes("read"), "conserva las que ya estaban");
		const con = await cargar(sandbox, ["read", "tool_search", ...DIRECTAS]);
		await con.eventos.get("session_start")?.at(-1)?.({}, { sessionManager: {}, cwd: sandbox }).catch(() => {});
		assert.equal(con.fijadas(), undefined);
	});
});
