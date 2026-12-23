import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { runtimeMetadataResponse } from "./support/runtime-contract-fixture.mjs";
import { importPluginFromSandbox, PLUGIN_ROOT, withPluginSandbox } from "./plugin-sandbox.mjs";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ARCHIVO_DEL_CANDADO, anotarInsistida, avisoDeCandado, mismoTema, palabrasDelTitulo, revisarCandado, tomarInsistidas } from "../candado.js";
import { quitarMarcas } from "../entre-marcas.js";

test("las palabras del título van sin tildes, en minúsculas y sin palabras vacías", () => {
  assert.deepEqual([...palabrasDelTitulo("Los Precios se cobran en Soles")], ["precios", "cobran", "soles"]);
  assert.deepEqual([...palabrasDelTitulo("Configuración del módulo de Facturación")], ["configuracion", "modulo", "facturacion"]);
  assert.deepEqual([...palabrasDelTitulo("Fix the login bug")], ["fix", "login", "bug"]);
  assert.equal(palabrasDelTitulo("").size, 0);
});

test("reconoce el mismo tema con otras palabras, tildes o mayúsculas", () => {
  assert.ok(mismoTema("Precios en soles", "Los precios se cobran en soles"));
  assert.ok(mismoTema("Configuración de facturación", "configuracion facturacion"));
  assert.ok(mismoTema("Boleta", "boleta"));
  assert.ok(mismoTema("Hosting en la nube", "Decidir el hosting en la nube"));
});

test("títulos de temas distintos no se confunden", () => {
  assert.equal(mismoTema("Precios en soles", "Horario de atención"), false);
  assert.equal(mismoTema("Precios en soles", "Precios del hosting en dólares"), false);
  assert.equal(mismoTema("Alerta sonora de pagos en la tableta", "Alerta de stock bajo en la tableta del almacén"), false);
  assert.equal(mismoTema("", "Precios"), false);
  assert.equal(mismoTema("de la", "en el"), false);
});

const DEL_NEGOCIO = [
  "Precio del plan básico", "Precio del plan premium", "Precio del plan medio",
  "Plan de precios para tiendas", "Plan de precios para restaurantes", "Plan de precios para farmacias",
  "Cliente prefiere pagar con tarjeta", "Cliente prefiere pagar con transferencia", "Cliente prefiere pagar en efectivo",
  "Horario de atención de la tienda", "Horario de atención del restaurante",
  "Stock mínimo de arroz", "Stock mínimo de azúcar", "Stock mínimo de aceite",
  "Proveedor de bebidas", "Proveedor de abarrotes", "Proveedor de limpieza",
  "Boleta electrónica del mes", "Factura electrónica del mes",
  "Régimen general del cliente", "Régimen simplificado del cliente", "Régimen especial del cliente",
  "Cómo se instala la impresora", "Cómo se desinstala la impresora",
  "Deuda de la señora Rosa", "Deuda del señor Juan",
  "Diseño del logo", "Diseño de la página web", "Colores del logo", "Colores de la página web",
  "Contrato del plan básico", "Contrato del plan premium",
  "Error al imprimir boletas", "Error al imprimir facturas",
  "Reunión del lunes con el cliente", "Reunión del martes con el cliente",
];
const REPETIDOS = [
  ["Precio del plan básico", "precio plan basico"],
  ["Decisión sobre el hosting", "Decisión del hosting"],
  ["Reglas de la wiki", "Reglas de la wiki del proyecto"],
  ["Cliente prefiere pagar con tarjeta", "El cliente prefiere pagar con tarjeta"],
  ["Horario de atención de la tienda", "Horario de la tienda"],
  ["Stock mínimo de arroz", "Stock mínimo del arroz"],
  ["Proveedor de bebidas", "Proveedor de las bebidas"],
  ["Diseño del logo", "Diseño del logo del negocio"],
  ["Error al imprimir boletas", "Error al imprimir las boletas"],
  ["Contrato del plan básico", "Contrato plan básico"],
];

test("ningún título del negocio frena a otro que se diferencia en una palabra", () => {
  const frenados = DEL_NEGOCIO.flatMap((a, i) => DEL_NEGOCIO.slice(i + 1).filter((b) => mismoTema(a, b)).map((b) => `${a} | ${b}`));
  assert.deepEqual(frenados, []);
});

test("los repetidos dichos con otras palabras vacías o en otro orden frenan", () => {
  for (const [a, b] of REPETIDOS) assert.ok(mismoTema(a, b), `${a} | ${b}`);
  assert.equal(mismoTema("Cómo se instala la impresora", "Instalar la impresora"), false);
});

const fila = (id, title, extra = {}) => ({ id, title, scope: "project", ...extra });

test("frena cuando hay una memoria del mismo tema y deja pasar cuando no", () => {
  const encontradas = [fila(42, "Precios en soles"), fila(7, "Horario de atención")];
  assert.deepEqual(revisarCandado({ title: "Los precios se cobran en soles", scope: "project" }, encontradas),
    { bloqueado: true, parecidas: [{ id: 42, title: "Precios en soles", topic_key: undefined }] });
  assert.deepEqual(revisarCandado({ title: "Medios de pago", scope: "project" }, encontradas), { bloqueado: false });
  assert.deepEqual(revisarCandado({ title: "Precios en soles", scope: "project" }, []), { bloqueado: false });
  assert.deepEqual(revisarCandado({ title: "Precios en soles", scope: "project" }, undefined), { bloqueado: false });
});

test("otro alcance no cuenta", () => {
  assert.deepEqual(revisarCandado({ title: "Precios en soles", scope: "personal" }, [fila(42, "Precios en soles")]), { bloqueado: false });
});

test("guardar con la clave de una memoria que ya existe es actualizarla, no un repetido", () => {
  const encontradas = [fila(42, "Precios en soles", { topic_key: "decision/precios" })];
  assert.deepEqual(revisarCandado({ title: "Precios en soles", topic_key: "Decision/Precios ", scope: "project" }, encontradas), { bloqueado: false });
  assert.equal(revisarCandado({ title: "Precios en soles", topic_key: "decision/otra", scope: "project" }, encontradas).bloqueado, true);
});

test("distinct_from deja pasar solo si nombra todas las parecidas", () => {
  const encontradas = [fila(42, "Precios del plan básico"), fila(43, "Precios del plan")];
  const guardado = { title: "Precios del plan completo", scope: "project" };
  assert.equal(revisarCandado(guardado, encontradas).bloqueado, true);
  assert.equal(revisarCandado({ ...guardado, distinct_from: [42] }, encontradas).bloqueado, true);
  assert.deepEqual(revisarCandado({ ...guardado, distinct_from: [42, 43] }, encontradas), { bloqueado: false });
  assert.deepEqual(revisarCandado({ ...guardado, distinct_from: ["42", 43] }, encontradas), { bloqueado: false });
  assert.equal(revisarCandado({ ...guardado, distinct_from: "42,43" }, encontradas).bloqueado, true);
});

test("el aviso pide actualizar, dice cómo salir y deja la lista entre marcas", () => {
  const aviso = avisoDeCandado([{ id: 42, title: "Precios en soles", topic_key: "decision/precios" }, { id: 7, title: "Precios" }]);
  assert.match(aviso, /^Not saved: memory already has this topic/);
  assert.match(aviso, /tell the person which one already covers it and ask what to do, in plain words without tool names; do not decide alone/);
  assert.match(aviso, /mem_update/);
  assert.match(aviso, /distinct_from: \[42, 7\]/);
  assert.match(aviso, /<stored-memory source="mem_save">[\s\S]*#42 · Precios en soles · topic_key: decision\/precios\n#7 · Precios\n<\/stored-memory>$/);
});

test("el agente escribe en la memoria solo cuando la persona lo pide, y dice solo lo que hizo", () => {
  const fuente = readFileSync(join(PLUGIN_ROOT, "index.ts"), "utf8");
  const seccion = fuente.split("### WRITE ONLY WHEN THE PERSON ASKS")[1]?.split("### CANONICAL TOPIC WORKFLOW")[0];
  assert.ok(seccion, "falta la sección que limita las escrituras a lo que pide la persona");
  assert.match(seccion, /only when the person explicitly asks/);
  assert.match(seccion, /guarda, registra, crea, anota, recuerda[\s\S]*mem_save/);
  assert.match(seccion, /actualiza, corrige, cambia[\s\S]*mem_update/);
  assert.match(seccion, /borra, elimina, olvida[\s\S]*mem_delete/);
  assert.match(seccion, /A fact mentioned in passing is conversation, not a request/);
  assert.match(seccion, /do not offer or ask\s+to save it either/);
  assert.match(seccion, /use plain words and no tool or field names/);
  assert.match(seccion, /Do not turn one into another on your own/);
  assert.match(seccion, /Never say something was noted, saved, updated or deleted[\s\S]*unless that memory tool call succeeded/);
  assert.match(fuente, /7\. \*\*Lock against duplicates\.\*\*[^\n]*ask the person/);
});

test("cada tipo de conocimiento va donde sirve, y una forma de trabajar se pregunta una vez", () => {
  const fuente = readFileSync(join(PLUGIN_ROOT, "index.ts"), "utf8");
  const despues = fuente.split("### WRITE ONLY WHEN THE PERSON ASKS")[1] ?? "";
  const seccion = despues.split("### WHERE EACH KIND OF KNOWLEDGE GOES")[1]?.split("### CANONICAL TOPIC WORKFLOW")[0];
  assert.ok(seccion, "falta la sección, entre la de escribir a pedido y la del flujo de temas");
  assert.match(seccion, /Decisions with their reason[\s\S]*memory, as asked/);
  assert.match(seccion, /Facts that can be looked up again[\s\S]*with where it comes from/);
  assert.match(seccion, /way of working to repeat every time[\s\S]*AGENTS\.md[\s\S]*skill[\s\S]*ask once where they want it/);
  assert.match(seccion, /current work[\s\S]*status note[\s\S]*conversation/);
});

function motorFalso({ encontradas = [], porTema = [], falla = false, proyectoNuevo = false } = {}) {
  const llamadas = [];
  const stub = async (url, init = {}) => {
    const pedido = new URL(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    llamadas.push({ method, path: pedido.pathname, query: Object.fromEntries(pedido.searchParams), body });
    const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok", capabilities: { isolated_session_registration: true } });
    if (pedido.pathname === "/project/current") return json({ project: "proyecto-a", project_path: PLUGIN_ROOT });
    if (pedido.pathname === "/search") {
      if (falla) return json({ error: "search failed" }, 500);
      if (proyectoNuevo) return json({ error: 'project "proyecto-a" not found', code: "unknown_project", available_projects: [] }, 404);
      const q = pedido.searchParams.get("q") ?? "";
      return json({ result: "", results: q.includes("/") ? porTema : encontradas });
    }
    if (pedido.pathname === "/sessions" && method === "POST") return json({ id: body.id, status: "created" }, 201);
    if (pedido.pathname === "/observations" && method === "POST") return json({ id: 99, status: "saved" }, 201);
    return json({});
  };
  return { llamadas, stub, guardados: () => llamadas.filter((l) => l.method === "POST" && l.path === "/observations") };
}

async function conConector(motor, cuerpo, carpetaDeDatos) {
  const fetchOriginal = globalThis.fetch;
  const urlOriginal = process.env.ENGRAM_URL;
  const datosOriginal = process.env.ENGRAM_DATA_DIR;
  process.env.ENGRAM_URL = "http://127.0.0.1:17437";
  if (carpetaDeDatos) process.env.ENGRAM_DATA_DIR = carpetaDeDatos;
  globalThis.fetch = motor.stub;
  try {
    await withPluginSandbox("memoriam-candado-", async ({ sandbox }) => {
      const herramientas = new Map();
      const registrar = await importPluginFromSandbox(sandbox);
      registrar({ registerTool(t) { herramientas.set(t.name, t); }, on() {} });
      const ctx = { cwd: PLUGIN_ROOT, sessionManager: { getSessionId: () => "sesion-candado" }, ui: { setStatus() {} } };
      await cuerpo((params) => herramientas.get("mem_save").execute("candado", params, undefined, undefined, ctx), herramientas.get("mem_save"));
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    if (urlOriginal === undefined) delete process.env.ENGRAM_URL; else process.env.ENGRAM_URL = urlOriginal;
    if (datosOriginal === undefined) delete process.env.ENGRAM_DATA_DIR; else process.env.ENGRAM_DATA_DIR = datosOriginal;
  }
}

test("mem_save frena un tema repetido sin mandar nada al motor", async () => {
  const motor = motorFalso({ encontradas: [fila(42, "Precios en soles", { topic_key: "decision/precios" })] });
  await conConector(motor, async (guardar) => {
    const r = await guardar({ title: "Los precios se cobran en soles", content: "En soles." });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /^Not saved: memory already has this topic/);
    assert.match(quitarMarcas(r.content[0].text), /#42 · Precios en soles · topic_key: decision\/precios$/);
    assert.equal(motor.guardados().length, 0);
    const busqueda = motor.llamadas.find((l) => l.path === "/search");
    assert.deepEqual(busqueda.query, { q: "Los precios se cobran en soles", project: "proyecto-a", scope: "project", limit: "10", match_mode: "any", response_format: "compact" });
  });
});

test("mem_save guarda un tema nuevo, y el que nombra las parecidas en distinct_from", async () => {
  const motor = motorFalso({ encontradas: [fila(42, "Precios del plan")] });
  await conConector(motor, async (guardar) => {
    const nuevo = await guardar({ title: "Horario de atención", content: "De 9 a 6." });
    assert.notEqual(nuevo.isError, true, nuevo.content[0].text);
    assert.equal((await guardar({ title: "Precios del plan completo", content: "x" })).isError, true);
    const distinto = await guardar({ title: "Precios del plan completo", content: "x", distinct_from: [42] });
    assert.notEqual(distinto.isError, true, distinto.content[0].text);
    assert.doesNotMatch(distinto.content[0].text, /marked for the next freshness review/, "con distinct_from no queda marcado");
    assert.deepEqual(motor.guardados().map((g) => g.body.title), ["Horario de atención", "Precios del plan completo"]);
    assert.equal(Object.hasOwn(motor.guardados()[1].body, "distinct_from"), false, "distinct_from no viaja al motor");
  });
});

test("si el agente repite el mismo guardado frenado, se guarda igual y queda marcado para la revisión de vigencia", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "memoriam-candado-datos-"));
  const motor = motorFalso({ encontradas: [fila(42, "Precios en soles", { topic_key: "decision/precios" })] });
  try {
    await conConector(motor, async (guardar) => {
      assert.equal((await guardar({ title: "Los precios se cobran en soles", content: "a" })).isError, true);
      assert.equal((await guardar({ title: "Precios en soles del plan", content: "a" })).isError, true);
      const repetido = await guardar({ title: "los precios se cobran en Soles", content: "b" });
      assert.notEqual(repetido.isError, true, repetido.content[0].text);
      assert.match(repetido.content[0].text, /Saved although the lock against duplicates found memories with a similar title[\s\S]*marked for the next freshness review/);
      assert.match(quitarMarcas(repetido.content[0].text), /#42 · Precios en soles/);
      assert.deepEqual(motor.guardados().map((g) => g.body.content), ["b"]);
    }, carpeta);
    assert.deepEqual(tomarInsistidas(carpeta, "proyecto-a"), [{ id: 99, title: "los precios se cobran en Soles", parecidas: [{ id: 42, title: "Precios en soles" }] }]);
    assert.deepEqual(tomarInsistidas(carpeta, "proyecto-a"), [], "se entregan una sola vez");
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("las marcas del candado se guardan por proyecto y un archivo dañado no frena nada", () => {
  const carpeta = mkdtempSync(join(tmpdir(), "memoriam-candado-datos-"));
  try {
    anotarInsistida(carpeta, "a", { id: 1, title: "Uno", parecidas: [{ id: 2, title: "Uno bis" }] });
    anotarInsistida(carpeta, "b", { id: 3, title: "Tres", parecidas: [] });
    assert.deepEqual(tomarInsistidas(carpeta, "a").map((m) => m.id), [1]);
    assert.deepEqual(tomarInsistidas(carpeta, "b").map((m) => m.id), [3]);
    writeFileSync(join(carpeta, ARCHIVO_DEL_CANDADO), "{ dañado");
    assert.deepEqual(tomarInsistidas(carpeta, "a"), []);
    anotarInsistida(carpeta, "a", { id: 5, title: "Cinco", parecidas: [] });
    assert.deepEqual(tomarInsistidas(carpeta, "a").map((m) => m.id), [5]);
    assert.deepEqual(tomarInsistidas(undefined, "a"), []);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("mem_save con la clave de una memoria existente pasa, porque el motor la actualiza", async () => {
  const motor = motorFalso({ encontradas: [fila(42, "Precios en soles", { topic_key: "decision/otra" })], porTema: [fila(50, "Moneda", { topic_key: "decision/precios" })] });
  await conConector(motor, async (guardar) => {
    const r = await guardar({ title: "Precios en soles", content: "x", topic_key: "decision/precios" });
    assert.notEqual(r.isError, true, r.content[0].text);
    assert.equal(motor.guardados().length, 1);
    assert.deepEqual(motor.llamadas.filter((l) => l.path === "/search").map((l) => l.query.q), ["Precios en soles", "decision/precios"]);
  });
});

test("si la búsqueda falla, mem_save no guarda", async () => {
  const motor = motorFalso({ falla: true });
  await conConector(motor, async (guardar) => {
    const r = await guardar({ title: "Horario de atención", content: "x" });
    assert.equal(r.isError, true);
    assert.match(r.content[0].text, /could not check the existing memories[\s\S]*not evidence that the topic is new/);
    assert.equal(motor.guardados().length, 0);
  });
});

test("mem_save muestra distinct_from en su esquema", async () => {
  await conConector(motorFalso(), async (_guardar, herramienta) => {
    const campo = herramienta.parameters.args[0].distinct_from;
    assert.ok(campo, "distinct_from debe estar en el esquema");
    assert.equal(campo.kind, "Optional");
    assert.equal(campo.args[0].kind, "Array");
  });
});

test("la primera memoria de un proyecto nuevo se guarda: el motor todavía no lo conoce y no hay repetidos", async () => {
  const motor = motorFalso({ proyectoNuevo: true });
  await conConector(motor, async (guardar) => {
    const r = await guardar({ title: "Horario de atención", content: "De 9 a 6." });
    assert.notEqual(r.isError, true, r.content[0].text);
    assert.equal(motor.guardados().length, 1);
  });
});
