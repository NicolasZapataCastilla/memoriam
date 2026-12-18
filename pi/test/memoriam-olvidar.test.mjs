import test from "node:test";
import assert from "node:assert/strict";
import { runtimeMetadataResponse } from "./support/runtime-contract-fixture.mjs";
import { importPluginFromSandbox, PLUGIN_ROOT, withPluginSandbox } from "./plugin-sandbox.mjs";

function motorFalso() {
  const llamadas = [];
  const stub = async (url, init = {}) => {
    const pedido = new URL(url);
    const method = init.method ?? "GET";
    llamadas.push({ method, path: pedido.pathname, query: Object.fromEntries(pedido.searchParams) });
    const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok", capabilities: { isolated_session_registration: true } });
    if (pedido.pathname === "/project/current") return json({ project: "proyecto-a", project_path: PLUGIN_ROOT });
    if (pedido.pathname === "/observations/8" && method === "GET") return json({ id: 8, title: "Dueño del negocio de prueba", project: "proyecto-a" });
    if (pedido.pathname === "/observations/8" && method === "DELETE") return json({ id: 8, status: "deleted" });
    return json({});
  };
  return { llamadas, stub, borrados: () => llamadas.filter((l) => l.method === "DELETE") };
}

async function conOlvidar(motor, ui, cuerpo) {
  const fetchOriginal = globalThis.fetch;
  const urlOriginal = process.env.ENGRAM_URL;
  process.env.ENGRAM_URL = "http://127.0.0.1:17437";
  globalThis.fetch = motor.stub;
  try {
    await withPluginSandbox("memoriam-olvidar-", async ({ sandbox }) => {
      const herramientas = new Map();
      (await importPluginFromSandbox(sandbox))({ registerTool(t) { herramientas.set(t.name, t); }, on() {} });
      const ctx = { cwd: PLUGIN_ROOT, sessionManager: { getSessionId: () => "sesion-olvidar" }, ...ui };
      await cuerpo((params) => herramientas.get("mem_delete").execute("olvidar", params, undefined, undefined, ctx), herramientas);
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    if (urlOriginal === undefined) delete process.env.ENGRAM_URL; else process.env.ENGRAM_URL = urlOriginal;
  }
}

test("el agente tiene mem_delete, sin borrar para siempre", async () => {
  await conOlvidar(motorFalso(), { hasUI: false }, async (_olvidar, herramientas) => {
    assert.ok(herramientas.has("mem_delete"));
    assert.equal(Object.hasOwn(herramientas.get("mem_delete").parameters.args[0], "hard_delete"), false);
  });
});

test("con el clic de la persona, la memoria se olvida y la ventana dice cuál es", async () => {
  const motor = motorFalso();
  const preguntas = [];
  const ui = { hasUI: true, ui: { setStatus() {}, select: async (titulo, opciones) => { preguntas.push([titulo, opciones]); return "Olvidar"; } } };
  await conOlvidar(motor, ui, async (olvidar) => {
    const r = await olvidar({ id: 8, expected_project: "proyecto-a" });
    assert.notEqual(r.isError, true, JSON.stringify(r));
    assert.deepEqual(preguntas, [["¿Olvidar esta memoria?\n#8 · Dueño del negocio de prueba", ["No olvidar", "Olvidar"]]]);
    assert.deepEqual(motor.borrados().map((l) => [l.path, l.query]), [["/observations/8", { expected_project: "proyecto-a" }]]);
  });
});

test("si la persona dice que no, no se borra nada", async () => {
  const motor = motorFalso();
  const ui = { hasUI: true, ui: { setStatus() {}, select: async () => "No olvidar" } };
  await conOlvidar(motor, ui, async (olvidar) => {
    const r = await olvidar({ id: 8, expected_project: "proyecto-a" });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /^Not deleted: the person did not confirm forgetting memory #8/);
    assert.equal(motor.borrados().length, 0);
  });
});

test("sin pantalla no se puede confirmar, así que no se borra", async () => {
  const motor = motorFalso();
  await conOlvidar(motor, { hasUI: false, ui: { setStatus() {} } }, async (olvidar) => {
    const r = await olvidar({ id: 8, expected_project: "proyecto-a" });
    assert.equal(r.isError, true);
    assert.equal(motor.borrados().length, 0);
  });
});
