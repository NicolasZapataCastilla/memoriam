import test from "node:test";
import assert from "node:assert/strict";
import { runtimeMetadataResponse } from "./support/runtime-contract-fixture.mjs";
import { importPluginFromSandbox, PLUGIN_ROOT, withPluginSandbox } from "./plugin-sandbox.mjs";
import { AVISO_SIN_COMPROBAR, archivadas, archivarBusqueda, avisoDeBusqueda, avisoDeContexto, avisoDeObservacion } from "../reemplazado.js";
import { buildRecoveryNotice, ArchiveOutcome } from "../compaction-recovery.js";
import { quitarMarcas } from "../entre-marcas.js";

const reemplaza = (nueva, vieja, extra = {}) => ({
  relation: "supersedes", judgment_status: "judged",
  source_id: nueva.sync, source_title: nueva.title, target_id: vieja.sync, target_title: vieja.title, ...extra,
});
const NUEVA = { sync: "obs-nueva", title: "Horario de atención de lunes a sábado" };
const VIEJA = { sync: "obs-vieja", title: "Horario de atención de lunes a viernes" };

test("archiva solo lo que una relación juzgada dice que fue reemplazado", () => {
  const mapa = archivadas([
    reemplaza(NUEVA, VIEJA),
    reemplaza(NUEVA, { sync: "obs-pendiente", title: "P" }, { judgment_status: "pending" }),
    reemplaza(NUEVA, { sync: "obs-otra", title: "O" }, { relation: "conflicts_with" }),
    reemplaza({ sync: "obs-borrada", title: "" }, { sync: "obs-huerfana", title: "H" }),
  ]);
  assert.deepEqual([...mapa.keys()], ["obs-vieja"]);
  assert.deepEqual(mapa.get("obs-vieja"), { por: NUEVA.title, porId: "obs-nueva" });
  assert.equal(archivadas(undefined).size, 0);
});

test("si dos memorias se reemplazan una a la otra, no se archiva ninguna", () => {
  const a = { sync: "a", title: "A" };
  const b = { sync: "b", title: "B" };
  assert.equal(archivadas([reemplaza(a, b), reemplaza(b, a)]).size, 0);
  assert.equal(archivadas([reemplaza(a, a)]).size, 0);
});

test("si las memorias se reemplazan en ciclo, no se archiva ninguna del ciclo", () => {
  const [a, b, c, d, e] = ["a", "b", "c", "d", "e"].map((s) => ({ sync: s, title: s.toUpperCase() }));
  assert.equal(archivadas([reemplaza(a, b), reemplaza(b, c), reemplaza(c, a)]).size, 0, "ciclo de tres");
  assert.equal(archivadas([reemplaza(a, b), reemplaza(b, c), reemplaza(c, d), reemplaza(d, a)]).size, 0, "ciclo de cuatro");
  const conOtra = archivadas([reemplaza(a, b), reemplaza(b, c), reemplaza(c, a), reemplaza(e, a)]);
  assert.deepEqual([...conOtra.keys()], ["a"]);
  assert.deepEqual(conOtra.get("a"), { por: "E", porId: "e" });
  assert.deepEqual([...archivadas([reemplaza(a, b), reemplaza(b, c)]).keys()].sort(), ["b", "c"]);
});

test("en la búsqueda lo reemplazado no sale, y pedido sale al final con quién lo reemplazó", () => {
  const mapa = archivadas([reemplaza(NUEVA, VIEJA)]);
  const filas = [{ id: 1, sync_id: "obs-vieja", title: VIEJA.title }, { id: 2, sync_id: "obs-nueva", title: NUEVA.title }, { id: 3, sync_id: "obs-x", title: "Otra" }];
  const oculta = archivarBusqueda(filas, mapa);
  assert.deepEqual(oculta.datos.map((f) => f.id), [2, 3]);
  assert.equal(oculta.ocultas, 1);
  assert.match(avisoDeBusqueda(oculta), /^1 superseded memory was archived[\s\S]*include_superseded: true/);
  const pedida = archivarBusqueda(filas, mapa, true);
  assert.deepEqual(pedida.datos.map((f) => f.id), [2, 3, 1]);
  assert.equal(pedida.datos[2].superseded_by, NUEVA.title);
  assert.match(avisoDeBusqueda(pedida), /^The last result is superseded/);
  const corta = archivarBusqueda({ result: "Found 3 memories.", results: filas }, mapa);
  assert.equal(corta.datos.result, "Found 3 memories.");
  assert.deepEqual(corta.datos.results.map((f) => f.id), [2, 3]);
  assert.equal(archivarBusqueda(filas, new Map()).datos, filas);
  assert.equal(avisoDeBusqueda(archivarBusqueda(filas, new Map())), "");
});

test("abrir una memoria reemplazada avisa quién la reemplazó", () => {
  const mapa = archivadas([reemplaza(NUEVA, VIEJA)]);
  assert.match(avisoDeObservacion({ id: 1, sync_id: "obs-vieja" }, mapa), /superseded: the memory titled "Horario de atención de lunes a sábado" replaced it/);
  assert.equal(avisoDeObservacion({ id: 2, sync_id: "obs-nueva" }, mapa), "");
  assert.equal(avisoDeObservacion(null, mapa), "");
});

test("el contexto señala las reemplazadas que aparecen en él, por su título", () => {
  const relaciones = [reemplaza(NUEVA, VIEJA), reemplaza(NUEVA, { sync: "obs-ausente", title: "No está en el contexto" })];
  const mapa = archivadas(relaciones);
  const contexto = `## Memory from Previous Sessions\n\n### Recent Observations\n- [decision] **${VIEJA.title}**: abre a las 9\n- [decision] **${NUEVA.title}**: abre a las 8\n`;
  const aviso = avisoDeContexto(contexto, relaciones, mapa);
  assert.match(aviso, /^Superseded memories in the context above/);
  assert.match(aviso, /- "Horario de atención de lunes a viernes", replaced by "Horario de atención de lunes a sábado"$/);
  assert.doesNotMatch(aviso, /No está en el contexto/);
  assert.equal(avisoDeContexto("sin nada", relaciones, mapa), "");
});

test("el aviso tras compactar lleva la nota de lo reemplazado entre el contexto y la instrucción", () => {
  const aviso = buildRecoveryNotice("demo", "contexto", ArchiveOutcome.Confirmed, "Superseded memories in the context above: x");
  assert.match(aviso, /<\/stored-memory>\n\nSuperseded memories in the context above: x\n\nCompaction recovery summary was already saved/);
  assert.equal(buildRecoveryNotice("demo", "contexto", ArchiveOutcome.Confirmed), buildRecoveryNotice("demo", "contexto", ArchiveOutcome.Confirmed, ""));
});

function motorFalso({ relaciones = [], falla = false, busqueda = [], observacion, contexto = "" } = {}) {
  const llamadas = [];
  const stub = async (url, _init = {}) => {
    const pedido = new URL(url);
    llamadas.push({ path: pedido.pathname, query: Object.fromEntries(pedido.searchParams) });
    const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok" });
    if (pedido.pathname === "/project/current") return json({ project: "proyecto-a", project_path: PLUGIN_ROOT });
    if (pedido.pathname === "/conflicts") return falla ? json({ error: "conflicts failed" }, 500) : json({ total: relaciones.length, relations: relaciones });
    if (pedido.pathname === "/search") return json(busqueda);
    if (pedido.pathname.startsWith("/observations/")) return json(observacion);
    if (pedido.pathname === "/context") return json({ context: contexto });
    return json({});
  };
  return { llamadas, stub };
}

async function conConector(motor, cuerpo) {
  const fetchOriginal = globalThis.fetch;
  const urlOriginal = process.env.ENGRAM_URL;
  process.env.ENGRAM_URL = "http://127.0.0.1:17437";
  globalThis.fetch = motor.stub;
  try {
    await withPluginSandbox("memoriam-reemplazado-", async ({ sandbox }) => {
      const herramientas = new Map();
      const registrar = await importPluginFromSandbox(sandbox);
      registrar({ registerTool(t) { herramientas.set(t.name, t); }, on() {} });
      const ctx = { cwd: PLUGIN_ROOT, sessionManager: { getSessionId: () => "sesion-reemplazo" }, ui: { setStatus() {} } };
      await cuerpo((nombre, params) => herramientas.get(nombre).execute("reemplazo", params, undefined, undefined, ctx), herramientas);
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    if (urlOriginal === undefined) delete process.env.ENGRAM_URL; else process.env.ENGRAM_URL = urlOriginal;
  }
}

const FILAS = [{ id: 1, sync_id: "obs-vieja", title: VIEJA.title }, { id: 2, sync_id: "obs-nueva", title: NUEVA.title }];

test("mem_search archiva lo reemplazado y lo entrega solo si se pide", async () => {
  const motor = motorFalso({ relaciones: [reemplaza(NUEVA, VIEJA)], busqueda: FILAS });
  await conConector(motor, async (ejecutar) => {
    const r = await ejecutar("mem_search", { query: "horario" });
    assert.notEqual(r.isError, true);
    assert.deepEqual(r.details.data.map((f) => f.id), [2]);
    const [cuerpo, aviso] = r.content[0].text.split("\n</stored-memory>\n\n");
    assert.deepEqual(JSON.parse(quitarMarcas(`${cuerpo}\n</stored-memory>`)).map((f) => f.id), [2]);
    assert.match(aviso, /^1 superseded memory was archived/);
    const conHistoria = await ejecutar("mem_search", { query: "horario", include_superseded: true });
    assert.deepEqual(conHistoria.details.data.map((f) => [f.id, f.superseded_by]), [[2, undefined], [1, NUEVA.title]]);
    const consulta = motor.llamadas.find((l) => l.path === "/conflicts");
    assert.deepEqual(consulta.query, { project: "proyecto-a", status: "judged", limit: "500", offset: "0" });
    assert.equal(motor.llamadas.filter((l) => l.path === "/search").every((l) => !("include_superseded" in l.query)), true, "include_superseded no viaja al motor");
  });
});

test("mem_search en todos los proyectos consulta las relaciones de todos", async () => {
  const motor = motorFalso({ busqueda: FILAS });
  await conConector(motor, async (ejecutar) => {
    await ejecutar("mem_search", { query: "horario", all_projects: true });
    assert.deepEqual(motor.llamadas.find((l) => l.path === "/conflicts").query, { all_projects: "true", status: "judged", limit: "500", offset: "0" });
  });
});

test("una búsqueda sin resultados no consulta las relaciones", async () => {
  const motor = motorFalso({ busqueda: [] });
  await conConector(motor, async (ejecutar) => {
    const r = await ejecutar("mem_search", { query: "nada" });
    assert.equal(r.content[0].text, "No memories found");
    assert.equal(motor.llamadas.some((l) => l.path === "/conflicts"), false);
  });
});

test("si la consulta de relaciones falla, la búsqueda se entrega igual con un aviso", async () => {
  const motor = motorFalso({ falla: true, busqueda: FILAS });
  await conConector(motor, async (ejecutar) => {
    const r = await ejecutar("mem_search", { query: "horario" });
    assert.notEqual(r.isError, true);
    assert.deepEqual(r.details.data, FILAS);
    assert.ok(r.content[0].text.endsWith(`\n\n${AVISO_SIN_COMPROBAR}`));
  });
});

test("mem_get_observation de una reemplazada pone el aviso arriba, fuera de las marcas", async () => {
  const motor = motorFalso({ relaciones: [reemplaza(NUEVA, VIEJA)], observacion: { id: 1, sync_id: "obs-vieja", title: VIEJA.title, project: "proyecto-b" } });
  await conConector(motor, async (ejecutar) => {
    const r = await ejecutar("mem_get_observation", { id: 1 });
    assert.match(r.content[0].text, /^This memory is superseded[^\n]*\n\n<stored-memory source="mem_get_observation">/);
    assert.equal(motor.llamadas.find((l) => l.path === "/conflicts").query.project, "proyecto-b", "consulta las relaciones del proyecto de la memoria");
  });
});

test("mem_context señala al final las reemplazadas que trae", async () => {
  const contexto = `### Recent Observations\n- [decision] **${VIEJA.title}**: abre a las 9\n`;
  const motor = motorFalso({ relaciones: [reemplaza(NUEVA, VIEJA)], contexto });
  await conConector(motor, async (ejecutar) => {
    const r = await ejecutar("mem_context", {});
    assert.match(r.content[0].text, /<\/stored-memory>\n\nSuperseded memories in the context above[\s\S]*replaced by "Horario de atención de lunes a sábado"$/);
    assert.equal(r.details.data.context, contexto);
  });
});

test("mem_search muestra include_superseded en su esquema", async () => {
  await conConector(motorFalso(), async (_ejecutar, herramientas) => {
    const campo = herramientas.get("mem_search").parameters.args[0].include_superseded;
    assert.ok(campo);
    assert.equal(campo.kind, "Optional");
    assert.equal(campo.args[0].kind, "Boolean");
  });
});
