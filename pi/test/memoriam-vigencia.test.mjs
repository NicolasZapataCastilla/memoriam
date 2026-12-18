import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtimeMetadataResponse } from "./support/runtime-contract-fixture.mjs";
import { importPluginFromSandbox, PLUGIN_ROOT, withPluginSandbox } from "./plugin-sandbox.mjs";
import { ARCHIVO_DE_VIGENCIA, anotarRevision, avisoParaElAgente, desdeLaRevision, diaLocal, informeDeVigencia, lineaParaLaPersona, tocaRevision, ultimaRevision } from "../vigencia.js";
import { anotarInsistida, tomarInsistidas } from "../candado.js";

const carpetaTemporal = () => mkdtempSync(join(tmpdir(), "memoriam-vigencia-"));

test("la revisión toca una vez por proyecto y día", () => {
  const carpeta = carpetaTemporal();
  try {
    assert.equal(tocaRevision(carpeta, "a", "2026-11-27"), true);
    anotarRevision(carpeta, "a", "2026-11-27");
    assert.equal(tocaRevision(carpeta, "a", "2026-11-27"), false);
    assert.equal(tocaRevision(carpeta, "b", "2026-11-27"), true, "otro proyecto de la misma base todavía no");
    assert.equal(tocaRevision(carpeta, "a", "2026-11-28"), true, "al día siguiente vuelve a tocar");
    anotarRevision(carpeta, "b", "2026-11-27");
    assert.deepEqual(JSON.parse(readFileSync(join(carpeta, ARCHIVO_DE_VIGENCIA), "utf8")), { a: "2026-11-27", b: "2026-11-27" });
    writeFileSync(join(carpeta, ARCHIVO_DE_VIGENCIA), "no es JSON");
    assert.equal(tocaRevision(carpeta, "a", "2026-11-27"), true, "un archivo dañado no impide revisar");
    assert.equal(tocaRevision(undefined, "a"), true);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("el día es el de la laptop", () => {
  assert.equal(diaLocal(new Date(2026, 10, 7, 23, 59)), "2026-11-07");
});

const VENCIDAS = { count: 2, observations: [{ id: 4, title: "Proveedor de pagos" }, { id: 9, title: "Horario de atención" }] };
const PENDIENTES = { relations: [
  { sync_id: "rel-1", judgment_status: "pending", source_title: "Horario de lunes a viernes", target_title: "Horario de lunes a sábado" },
  { sync_id: "rel-2", judgment_status: "judged", source_title: "x", target_title: "y" },
] };

test("el informe cuenta solo lo que queda por hacer", () => {
  const informe = informeDeVigencia({ vencidas: VENCIDAS, pendientes: PENDIENTES });
  assert.deepEqual(informe.vencidas.map((o) => o.id), [4, 9]);
  assert.deepEqual(informe.pendientes.map((r) => r.sync_id), ["rel-1"]);
  assert.equal(informe.vacio, false);
  assert.equal(informeDeVigencia({ vencidas: null, pendientes: undefined }).vacio, true);
});

test("la línea para la persona dice cuánto hay de cada cosa", () => {
  assert.equal(lineaParaLaPersona(informeDeVigencia({ vencidas: VENCIDAS, pendientes: PENDIENTES }), "Tienda"),
    "🧠 Revisión de vigencia de Tienda: 2 memorias por revisar, 1 posible contradicción.");
  assert.equal(lineaParaLaPersona(informeDeVigencia({ vencidas: [], pendientes: [] }), "Tienda"), "🧠 Revisión de vigencia de Tienda: todo al día.");
});

test("el aviso al agente no interrumpe la tarea, dice qué herramienta resuelve cada cosa y deja las listas entre marcas", () => {
  const aviso = avisoParaElAgente(informeDeVigencia({ vencidas: VENCIDAS, pendientes: PENDIENTES }), "Tienda");
  assert.match(aviso, /^Memoriam freshness review for Tienda\. Do not stop the current task/);
  assert.match(aviso, /mem_review action mark_reviewed/);
  assert.match(aviso, /mem_judge and its judgment_id: supersedes/);
  assert.match(aviso, /<stored-memory source="freshness_review">[^<]*#4 · Proveedor de pagos\n#9 · Horario de atención\n<\/stored-memory>/);
  assert.match(aviso, /judgment_id rel-1 · "Horario de lunes a viernes" ↔ "Horario de lunes a sábado"/);
  assert.equal(avisoParaElAgente(informeDeVigencia({ vencidas: [], pendientes: [] }), "Tienda"), "");
});

const INSISTIDAS = [{ id: 99, title: "Precios del plan", parecidas: [{ id: 42, title: "Precios del plan básico" }, { id: 43, title: "Plan y precios" }] }];

test("lo que se guardó a pesar del candado llega a la revisión, para la persona y para el agente", () => {
  const informe = informeDeVigencia({ vencidas: [], pendientes: [], insistidas: INSISTIDAS });
  assert.equal(informe.vacio, false);
  assert.equal(lineaParaLaPersona(informe, "Tienda"), "🧠 Revisión de vigencia de Tienda: 1 memoria que puede estar repetida.");
  const aviso = avisoParaElAgente(informe, "Tienda");
  assert.match(aviso, /Saved although the lock against duplicates found memories with a similar title \(1\)[\s\S]*mem_update[\s\S]*mem_delete/);
  assert.match(aviso, /<stored-memory source="freshness_review">[^<]*#99 · Precios del plan ↔ #42 · Precios del plan básico, #43 · Plan y precios\n<\/stored-memory>/);
  assert.equal(informeDeVigencia({ vencidas: [], pendientes: [], insistidas: [{ title: "sin id" }, null] }).vacio, true);
});

test("una lista larga se recorta y dice cuántas faltan", () => {
  const muchas = { observations: Array.from({ length: 13 }, (_, i) => ({ id: i + 1, title: `M${i + 1}` })) };
  const aviso = avisoParaElAgente(informeDeVigencia({ vencidas: muchas, pendientes: [] }), "Tienda");
  assert.match(aviso, /#10 · M10\n\(3 more\)\n<\/stored-memory>/);
  assert.doesNotMatch(aviso, /#11 · M11/);
});

function motorFalso() {
  const llamadas = [];
  const stub = async (url, init = {}) => {
    const pedido = new URL(url);
    const method = init.method ?? "GET";
    llamadas.push({ method, path: pedido.pathname, query: Object.fromEntries(pedido.searchParams), body: init.body ? JSON.parse(init.body) : undefined });
    const json = (payload) => new Response(JSON.stringify(payload), { headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok" });
    if (pedido.pathname === "/project/current") return json({ project: "tienda", project_path: PLUGIN_ROOT });
    if (pedido.pathname === "/review") return json(VENCIDAS);
    if (pedido.pathname === "/conflicts/scan") {
      const pagina = llamadas.filter((l) => l.path === "/conflicts/scan").length;
      return json(pagina === 1 ? { inserted: 1, next_cursor: 100 } : { inserted: 0 });
    }
    if (pedido.pathname === "/conflicts") return json(PENDIENTES);
    return json({});
  };
  return { llamadas, stub };
}

async function conConector(motor, carpeta, cuerpo) {
  const fetchOriginal = globalThis.fetch;
  const originales = { url: process.env.ENGRAM_URL, datos: process.env.ENGRAM_DATA_DIR };
  process.env.ENGRAM_URL = "http://127.0.0.1:17437";
  process.env.ENGRAM_DATA_DIR = carpeta;
  globalThis.fetch = motor.stub;
  try {
    await withPluginSandbox("memoriam-vigencia-", async ({ sandbox }) => {
      const herramientas = new Map();
      const eventos = new Map();
      const registrar = await importPluginFromSandbox(sandbox);
      registrar({ registerTool(t) { herramientas.set(t.name, t); }, on(nombre, fn) { eventos.set(nombre, fn); } });
      await cuerpo({ herramientas, eventos });
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    for (const [clave, variable] of [["url", "ENGRAM_URL"], ["datos", "ENGRAM_DATA_DIR"]]) {
      if (originales[clave] === undefined) delete process.env[variable]; else process.env[variable] = originales[clave];
    }
  }
}

const contexto = (id, avisos, conPantalla = true) => ({
  cwd: PLUGIN_ROOT, hasUI: conPantalla,
  sessionManager: { getSessionId: () => id },
  ui: { setStatus() {}, notify(texto, nivel) { avisos.push([texto, nivel]); } },
});

const esperar = async (condicion) => {
  for (let i = 0; i < 100 && !condicion(); i++) await new Promise((r) => setTimeout(r, 10));
};

test("mem_review check corre la revisión ahora y devuelve el informe sin envolverlo dos veces", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorFalso();
  try {
    await conConector(motor, carpeta, async ({ herramientas }) => {
      const r = await herramientas.get("mem_review").execute("check", { action: "check" }, undefined, undefined, contexto("s-check", []));
      assert.notEqual(r.isError, true, r.content[0].text);
      assert.match(r.content[0].text, /^Memoriam freshness review for tienda\./);
      assert.equal((r.content[0].text.match(/<stored-memory /g) ?? []).length, 2, "una caja por lista, sin caja de afuera");
      const escaneos = motor.llamadas.filter((l) => l.path === "/conflicts/scan");
      assert.deepEqual(escaneos.map((l) => l.body), [
        { project: "tienda", apply: true, max_insert: 20 },
        { project: "tienda", apply: true, max_insert: 20, cursor: 100 },
      ]);
      assert.deepEqual(motor.llamadas.find((l) => l.path === "/conflicts").query, { project: "tienda", status: "pending", limit: "50" });
      assert.equal(tocaRevision(carpeta, "tienda"), false, "a pedido también cuenta como la revisión del día");
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("la revisión entrega una vez lo que se guardó a pesar del candado", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorFalso();
  try {
    anotarInsistida(carpeta, "tienda", INSISTIDAS[0]);
    anotarInsistida(carpeta, "otro", { id: 7, title: "De otro proyecto", parecidas: [] });
    await conConector(motor, carpeta, async ({ herramientas }) => {
      const revisar = () => herramientas.get("mem_review").execute("check", { action: "check" }, undefined, undefined, contexto("s-insistidas", []));
      const r = await revisar();
      assert.match(r.content[0].text, /#99 · Precios del plan ↔ #42 · Precios del plan básico/);
      assert.doesNotMatch(r.content[0].text, /De otro proyecto/);
      assert.doesNotMatch((await revisar()).content[0].text, /#99 · Precios del plan/, "ya se entregó");
    });
    assert.deepEqual(tomarInsistidas(carpeta, "otro").map((m) => m.id), [7], "lo de otro proyecto queda");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("al abrir la sesión, la revisión del día avisa a la persona y deja el aviso para el primer turno del agente", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorFalso();
  try {
    await conConector(motor, carpeta, async ({ eventos }) => {
      const avisos = [];
      await eventos.get("session_start")({}, contexto("s-dia", avisos));
      await esperar(() => avisos.some(([t]) => t.startsWith("🧠 Revisión de vigencia")));
      assert.deepEqual(avisos.filter(([t]) => t.startsWith("🧠 Revisión")), [["🧠 Revisión de vigencia de tienda: 2 memorias por revisar, 1 posible contradicción.", "info"]]);
      const turno = await eventos.get("before_agent_start")({ systemPrompt: "base" }, contexto("s-dia", []));
      assert.equal(turno.message.customType, "memoriam-freshness-review");
      assert.match(turno.message.content, /^Memoriam freshness review for tienda\./);
      assert.equal(turno.message.display, false);
      const siguiente = await eventos.get("before_agent_start")({ systemPrompt: "base" }, contexto("s-dia", []));
      assert.equal(siguiente.message, undefined, "el aviso llega una sola vez");

      const antes = motor.llamadas.filter((l) => l.path === "/review").length;
      await eventos.get("session_start")({}, contexto("s-otra", []));
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(motor.llamadas.filter((l) => l.path === "/review").length, antes);
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("la revisión del día recorre solo lo guardado desde la anterior; la primera, todo", async () => {
  const carpeta = carpetaTemporal();
  try {
    assert.equal(ultimaRevision(carpeta, "tienda"), undefined);
    assert.equal(desdeLaRevision(undefined), undefined, "sin revisión anterior se recorre todo");
    anotarRevision(carpeta, "tienda", "2026-12-15");
    assert.equal(ultimaRevision(carpeta, "tienda"), "2026-12-15");
    assert.equal(desdeLaRevision("2026-12-15"), "2026-12-14T00:00:00Z");
    assert.equal(desdeLaRevision("2027-01-01"), "2026-12-31T00:00:00Z");
    assert.equal(desdeLaRevision("no es una fecha"), undefined);
    for (const [anterior, desde] of [[undefined, undefined], ["2026-12-15", "2026-12-14T00:00:00Z"]]) {
      borrar(join(carpeta, ARCHIVO_DE_VIGENCIA));
      if (anterior) anotarRevision(carpeta, "tienda", anterior);
      const motor = motorFalso();
      await conConector(motor, carpeta, async ({ eventos }) => {
        await eventos.get("session_start")({}, contexto(`s-desde-${anterior}`, []));
        await esperar(() => motor.llamadas.some((l) => l.path === "/conflicts"));
        const escaneos = motor.llamadas.filter((l) => l.path === "/conflicts/scan");
        assert.ok(escaneos.length > 0);
        for (const e of escaneos) assert.equal(e.body.since, desde, `anterior ${anterior}`);
      });
    }
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("sin pantalla no corre la revisión del día", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorFalso();
  try {
    await conConector(motor, carpeta, async ({ eventos }) => {
      await eventos.get("session_start")({}, contexto("s-sin-pantalla", [], false));
      await new Promise((r) => setTimeout(r, 50));
      assert.equal(motor.llamadas.some((l) => l.path === "/review" || l.path === "/conflicts/scan"), false);
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("si todo está al día, la revisión del día no interrumpe a nadie", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorFalso();
  const original = motor.stub;
  motor.stub = async (url, init) => {
    const ruta = new URL(url).pathname;
    if (ruta === "/review") return new Response(JSON.stringify({ count: 0, observations: [] }));
    if (ruta === "/conflicts") return new Response(JSON.stringify({ relations: [] }));
    return original(url, init);
  };
  try {
    await conConector(motor, carpeta, async ({ eventos }) => {
      const avisos = [];
      await eventos.get("session_start")({}, contexto("s-al-dia", avisos));
      await esperar(() => !tocaRevision(carpeta, "tienda") && motor.llamadas.some((l) => l.path === "/conflicts"));
      await new Promise((r) => setTimeout(r, 30));
      assert.equal(avisos.some(([t]) => t.startsWith("🧠 Revisión")), false);
      const turno = await eventos.get("before_agent_start")({ systemPrompt: "base" }, contexto("s-al-dia", []));
      assert.equal(turno.message, undefined);
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});

function motorDeGuardado({ falla = false } = {}) {
  const llamadas = [];
  const stub = async (url, init = {}) => {
    const pedido = new URL(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    llamadas.push({ method, path: pedido.pathname, query: Object.fromEntries(pedido.searchParams), body });
    const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok" });
    if (pedido.pathname === "/project/current") return json({ project: "tienda", project_path: PLUGIN_ROOT });
    if (pedido.pathname === "/search") return json([]);
    if (pedido.pathname === "/sessions" && method === "POST") return json({ id: body.id, status: "created" }, 201);
    if (pedido.pathname === "/observations" && method === "POST") return json({ id: 7, status: "saved" }, 201);
    if (pedido.pathname === "/observations/7") return json({ id: 7, sync_id: "obs-nueva", title: "Horario de lunes a sábado" });
    if (pedido.pathname === "/conflicts/scan") return falla ? json({ error: "scan failed" }, 500) : json({ inserted: 1 });
    if (pedido.pathname === "/conflicts") return json({ relations: [
      { sync_id: "rel-9", judgment_status: "pending", source_id: "obs-nueva", target_id: "obs-vieja", source_title: "Horario de lunes a sábado", target_title: "Horario de lunes a viernes" },
      { sync_id: "rel-3", judgment_status: "pending", source_id: "obs-a", target_id: "obs-b", source_title: "A", target_title: "B" },
    ] });
    return json({});
  };
  return { llamadas, stub };
}

test("un guardado que puede contradecir a otra memoria lo dice, con el par a juzgar", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorDeGuardado();
  try {
    await conConector(motor, carpeta, async ({ herramientas }) => {
      const r = await herramientas.get("mem_save").execute("g", { title: "Horario de lunes a sábado", content: "Abre a las 8" }, undefined, undefined, contexto("s-guardar", [], false));
      assert.notEqual(r.isError, true, r.content[0].text);
      assert.match(r.content[0].text, /^\{[\s\S]*"id": 7[\s\S]*\}\n\nSaved\. The new memory may contradict an existing one[\s\S]*mem_judge/);
      assert.match(r.content[0].text, /judgment_id rel-9 · "Horario de lunes a sábado" ↔ "Horario de lunes a viernes"/);
      assert.doesNotMatch(r.content[0].text, /rel-3/, "solo los pares de la memoria recién guardada");
      const escaneo = motor.llamadas.find((l) => l.path === "/conflicts/scan");
      assert.equal(escaneo.body.project, "tienda");
      assert.equal(escaneo.body.apply, true);
      assert.match(escaneo.body.since, /^\d{4}-\d{2}-\d{2}T00:00:00Z$/);
      assert.equal(motor.llamadas.find((l) => l.path === "/conflicts").query.status, "pending");
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("si el escaneo después de guardar falla, el guardado queda igual y sin aviso", async () => {
  const carpeta = carpetaTemporal();
  const motor = motorDeGuardado({ falla: true });
  try {
    await conConector(motor, carpeta, async ({ herramientas }) => {
      const r = await herramientas.get("mem_save").execute("g", { title: "Horario de lunes a sábado", content: "Abre a las 8" }, undefined, undefined, contexto("s-guardar-falla", [], false));
      assert.notEqual(r.isError, true, r.content[0].text);
      assert.deepEqual(JSON.parse(r.content[0].text), { id: 7, status: "saved" });
    });
  } finally { borrar(carpeta, { carpeta: true }); }
});
