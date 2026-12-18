import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runtimeMetadataResponse } from "./support/runtime-contract-fixture.mjs";
import { importPluginFromSandbox, withPluginSandbox } from "./plugin-sandbox.mjs";
import { carpetaDelProyecto, raizDeGit, renombresDeGit, revisarRutasDeLaWiki, revisarRutasDeMemorias, rutaExiste, rutaRenombrada, rutasEnTexto } from "../vigencia.js";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8" }).trim();

function repositorio() {
  const raiz = mkdtempSync(join(tmpdir(), "memoriam-rutas-"));
  git(raiz, "init", "-q", "-b", "main");
  mkdirSync(join(raiz, "docs"));
  mkdirSync(join(raiz, "lib"));
  writeFileSync(join(raiz, "docs", "guia.md"), "# Guía\nuna guía con texto suficiente para que Git la reconozca al moverla\n");
  writeFileSync(join(raiz, "lib", "uno.js"), "export const uno = 'un archivo con texto suficiente para detectar el renombre';\n");
  writeFileSync(join(raiz, "lib", "queda.js"), "export const queda = 1;\n");
  git(raiz, "add", "-A");
  git(raiz, "commit", "-q", "-m", "inicio");
  mkdirSync(join(raiz, "manual"));
  git(raiz, "mv", "docs/guia.md", "manual/guia.md");
  git(raiz, "mv", "lib/uno.js", "lib/dos.js");
  git(raiz, "commit", "-q", "-m", "mover");
  git(raiz, "mv", "lib/dos.js", "lib/tres.js");
  git(raiz, "commit", "-q", "-m", "mover otra vez");
  return raiz;
}

test("encuentra las rutas de un texto, también con tildes, espacios entre comillas, enlaces y Windows", () => {
  const rutas = rutasEnTexto([
    "Where: pi/index.ts, docs/x.md.",
    "Ver `carpeta de clientes/lista_de_precios.md` y [guía](docs/b.md#L3).",
    "E:\\proyecto\\notas.md y ./lib/u.js y ..\\otra\\c.ps1 y src/a.ts:42",
  ].join("\n"));
  assert.deepEqual(rutas.sort(), ["./lib/u.js", "..\\otra\\c.ps1", "E:\\proyecto\\notas.md", "docs/b.md", "docs/x.md", "carpeta de clientes/lista_de_precios.md", "pi/index.ts", "src/a.ts"].sort());
});

test("no confunde con rutas las direcciones web, los dominios, los comandos ni las palabras sueltas", () => {
  const rutas = rutasEnTexto("https://github.com/a/b.md, ejemplo.com/x.md, `node config/v.mjs <carpeta>`, y/o, versión 1.2.3, ~/x/y.md, `*.md`");
  assert.deepEqual(rutas, []);
});

test("una ruta existe si está tal cual o desde alguna carpeta base", () => {
  const raiz = repositorio();
  try {
    assert.equal(rutaExiste("lib/queda.js", [raiz]), true);
    assert.equal(rutaExiste("lib\\queda.js", [raiz]), true);
    assert.equal(rutaExiste(join(raiz, "lib", "queda.js"), []), true);
    assert.equal(rutaExiste("lib/uno.js", [raiz]), false);
    assert.equal(rutaExiste("queda.js", [join(raiz, "lib")]), true);
  } finally { borrar(raiz, { carpeta: true }); }
});

test("Git dice a dónde se movió cada archivo, siguiendo los renombres encadenados", () => {
  const raiz = repositorio();
  try {
    assert.equal(raizDeGit(join(raiz, "lib")), raizDeGit(raiz));
    const renombres = renombresDeGit(raiz);
    assert.equal(renombres.get("docs/guia.md"), "manual/guia.md");
    assert.equal(renombres.get("lib/uno.js"), "lib/tres.js");
    const bases = [raiz];
    assert.equal(rutaRenombrada("docs/guia.md", { raiz, bases, renombres }), "manual/guia.md");
    assert.equal(rutaRenombrada("./lib/uno.js", { raiz, bases, renombres }), "./lib/tres.js", "conserva el ./");
    assert.equal(rutaRenombrada("docs\\guia.md", { raiz, bases, renombres }), "manual\\guia.md", "conserva las barras de Windows");
    assert.equal(rutaRenombrada("docs/nunca.md", { raiz, bases, renombres }), undefined);
    assert.equal(rutaRenombrada(join(raiz, "docs", "guia.md"), { raiz, bases, renombres }), undefined, "una ruta absoluta solo se avisa");
  } finally { borrar(raiz, { carpeta: true }); }
});

test("un archivo que Git muestra movido a dos lugares distintos es ambiguo y no se corrige", () => {
  const raiz = repositorio();
  try {
    writeFileSync(join(raiz, "docs", "guia.md"), "# Guía\nuna guía con texto suficiente para que Git la reconozca al moverla\n");
    git(raiz, "add", "-A");
    git(raiz, "commit", "-q", "-m", "vuelve");
    mkdirSync(join(raiz, "otra"));
    git(raiz, "mv", "docs/guia.md", "otra/guia.md");
    git(raiz, "commit", "-q", "-m", "mover a otro lado");
    assert.equal(renombresDeGit(raiz).has("docs/guia.md"), false);
  } finally { borrar(raiz, { carpeta: true }); }
});

test("en las memorias corrige los renombres y avisa lo que no existe", async () => {
  const raiz = repositorio();
  try {
    const corregidas = [];
    const informe = await revisarRutasDeMemorias([
      { id: 1, title: "Guía del sistema", scope: "project", content: "**Where**: `docs/guia.md` y lib/queda.js" },
      { id: 2, title: "Utilidad", scope: "project", content: "Vive en ./lib/uno.js y en docs/borrado.md" },
      { id: 3, title: "Personal", scope: "personal", content: "docs/otra-maquina.md" },
    ], { cwd: join(raiz, "lib"), corregir: async (id, vieja, nueva) => { corregidas.push([id, vieja, nueva]); return true; } });
    assert.deepEqual(corregidas, [[1, "docs/guia.md", "manual/guia.md"], [2, "./lib/uno.js", "./lib/tres.js"]]);
    assert.deepEqual(informe.corregidas.map((c) => [c.id, c.vieja, c.nueva]), corregidas);
    assert.deepEqual(informe.rotas, [{ donde: "memory #2 (Utilidad)", ruta: "docs/borrado.md" }], "otro alcance no se revisa");
  } finally { borrar(raiz, { carpeta: true }); }
});

test("si la corrección no se pudo guardar, la ruta se avisa", async () => {
  const raiz = repositorio();
  try {
    const informe = await revisarRutasDeMemorias([{ id: 1, title: "Guía", content: "docs/guia.md" }], { cwd: raiz, corregir: async () => false });
    assert.deepEqual(informe.corregidas, []);
    assert.deepEqual(informe.rotas, [{ donde: "memory #1 (Guía)", ruta: "docs/guia.md" }]);
  } finally { borrar(raiz, { carpeta: true }); }
});

test("sin repositorio Git, las rutas que no existen solo se avisan", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "memoriam-sin-git-"));
  try {
    const informe = await revisarRutasDeMemorias([{ id: 5, title: "x", content: "docs/a.md" }], { cwd: carpeta, corregir: async () => assert.fail("no debe corregir") });
    assert.deepEqual(informe.rotas, [{ donde: "memory #5 (x)", ruta: "docs/a.md" }]);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("en la wiki solo avisa", () => {
  const raiz = repositorio();
  try {
    const rotas = revisarRutasDeLaWiki([{ relativa: "guia.md", cuerpo: "Ver `docs/guia.md` y `lib/queda.js`." }], [raiz]);
    assert.deepEqual(rotas, [{ donde: "wiki page guia.md", ruta: "docs/guia.md" }]);
  } finally { borrar(raiz, { carpeta: true }); }
});

test("una ruta suelta con espacios en sus carpetas no da un aviso falso si existe", async () => {
  const carpeta = mkdtempSync(join(tmpdir(), "memoriam-espacios-"));
  try {
    mkdirSync(join(carpeta, "Carpeta común", "wiki"), { recursive: true });
    mkdirSync(join(carpeta, "1 Principal", "mis notas"), { recursive: true });
    writeFileSync(join(carpeta, "Carpeta común", "wiki", "index.md"), "# Índice\n");
    writeFileSync(join(carpeta, "1 Principal", "mis notas", "precios.md"), "# Precios\n");
    const cuerpo = "Ver Carpeta común/wiki/index.md y la lista en 1 Principal/mis notas/precios.md. Falta Carpeta común/wiki/borrada.md.";
    assert.deepEqual(revisarRutasDeLaWiki([{ relativa: "guia.md", cuerpo }], [carpeta]), [{ donde: "wiki page guia.md", ruta: "Carpeta común/wiki/borrada.md" }]);
    const informe = await revisarRutasDeMemorias([{ id: 7, title: "Rutas", content: cuerpo }], { cwd: carpeta, corregir: async () => assert.fail("no debe corregir") });
    assert.deepEqual(informe.rotas, [{ donde: "memory #7 (Rutas)", ruta: "Carpeta común/wiki/borrada.md" }]);
  } finally { borrar(carpeta, { carpeta: true }); }
});

test("con la sesión en una parte del proyecto, las rutas desde la carpeta del proyecto existen", async () => {
  const espacio = mkdtempSync(join(tmpdir(), "memoriam-partes-"));
  const proyecto = join(espacio, "26_11_N01 Prueba");
  try {
    mkdirSync(join(proyecto, "Carpeta común", "wiki"), { recursive: true });
    mkdirSync(join(proyecto, "1 Principal"), { recursive: true });
    writeFileSync(join(proyecto, "proyecto.json"), JSON.stringify({ nombre: "26_11_N01 Prueba" }));
    writeFileSync(join(proyecto, "Carpeta común", "wiki", "index.md"), "# Índice\n");
    git(join(proyecto, "1 Principal"), "init", "-q", "-b", "main");
    const cuerpo = "Las notas están en Carpeta común/wiki/index.md y las viejas en Carpeta común/wiki/no-existe.md.";
    const informe = await revisarRutasDeMemorias([{ id: 7, title: "Notas", content: cuerpo }], { cwd: join(proyecto, "1 Principal"), corregir: async () => assert.fail("no debe corregir") });
    assert.deepEqual(informe.rotas, [{ donde: "memory #7 (Notas)", ruta: "Carpeta común/wiki/no-existe.md" }]);
    assert.equal(carpetaDelProyecto(join(proyecto, "1 Principal")), proyecto);
    assert.equal(carpetaDelProyecto(espacio), undefined);
  } finally { borrar(espacio, { carpeta: true }); }
});

test("mem_review check corrige con mem_update la ruta renombrada y avisa la que no existe", async () => {
  const raiz = repositorio();
  const llamadas = [];
  const fetchOriginal = globalThis.fetch;
  const urlOriginal = process.env.ENGRAM_URL;
  process.env.ENGRAM_URL = "http://127.0.0.1:17437";
  globalThis.fetch = async (url, init = {}) => {
    const pedido = new URL(url);
    const method = init.method ?? "GET";
    llamadas.push({ method, path: pedido.pathname, query: Object.fromEntries(pedido.searchParams), body: init.body ? JSON.parse(init.body) : undefined });
    const json = (payload) => new Response(JSON.stringify(payload), { headers: { "Content-Type": "application/json" } });
    if (pedido.pathname === "/runtime-contract") return runtimeMetadataResponse(pedido.pathname);
    if (pedido.pathname === "/health") return json({ status: "ok" });
    if (pedido.pathname === "/project/current") return json({ project: "tienda", project_path: raiz });
    if (pedido.pathname === "/observations" && method === "GET") {
      return json([{ id: 4, title: "Guía", scope: "project", content: "Ver docs/guia.md y docs/borrado.md" }]);
    }
    if (pedido.pathname === "/observations/4" && method === "PATCH") return json({ id: 4 });
    return json({ relations: [], observations: [] });
  };
  try {
    await withPluginSandbox("memoriam-rutas-", async ({ sandbox }) => {
      const herramientas = new Map();
      const registrar = await importPluginFromSandbox(sandbox);
      registrar({ registerTool(t) { herramientas.set(t.name, t); }, on() {} });
      const ctx = { cwd: raiz, sessionManager: { getSessionId: () => "s-rutas" }, ui: { setStatus() {} } };
      const r = await herramientas.get("mem_review").execute("check", { action: "check" }, undefined, undefined, ctx);
      assert.notEqual(r.isError, true, r.content[0].text);
      assert.deepEqual(llamadas.find((l) => l.path === "/observations" && l.method === "GET").query, { project: "tienda", scope: "project", limit: "1000" });
      const parche = llamadas.find((l) => l.method === "PATCH");
      assert.deepEqual([parche.path, parche.query, parche.body], ["/observations/4", { expected_project: "tienda" }, { find: "docs/guia.md", replace: "manual/guia.md" }]);
      assert.match(r.content[0].text, /Paths corrected automatically[\s\S]*#4 · Guía: docs\/guia\.md → manual\/guia\.md/);
      assert.match(r.content[0].text, /Paths that no longer exist[\s\S]*memory #4 \(Guía\): docs\/borrado\.md/);
    });
  } finally {
    globalThis.fetch = fetchOriginal;
    if (urlOriginal === undefined) delete process.env.ENGRAM_URL; else process.env.ENGRAM_URL = urlOriginal;
    borrar(raiz, { carpeta: true });
  }
});

test("la wiki avisa una vez al día sus rutas que no existen, a la persona y al agente", async () => {
  const { default: wiki, revisarRutasDelDia } = await import("../wiki/herramienta.ts");
  const { escribirPagina } = await import("../wiki/wiki.ts");
  const base = mkdtempSync(join(tmpdir(), "memoriam-wiki-rutas-"));
  const datos = mkdtempSync(join(tmpdir(), "memoriam-wiki-datos-"));
  const datosOriginal = process.env.ENGRAM_DATA_DIR;
  process.env.ENGRAM_DATA_DIR = datos;
  try {
    const c = join(base, "Proyecto de prueba");
    mkdirSync(c);
    writeFileSync(join(c, "proyecto.json"), JSON.stringify({ nombre: "Proyecto de prueba" }));
    const comun = join(c, "0_Memoria");
    mkdirSync(join(comun, "wiki"), { recursive: true });
    mkdirSync(join(comun, "fuentes"));
    writeFileSync(join(comun, "fuentes", "precios.md"), "x\n");
    writeFileSync(join(comun, "wiki", "index.md"), "# Mapa\n\n| Página | Qué contiene | Actualizada |\n| --- | --- | --- |\n");
    writeFileSync(join(comun, "wiki", "log.md"), "---\ntype: log\n---\n\n# Registro\n");
    git(comun, "init", "-q", "-b", "main"); git(comun, "add", "-A"); git(comun, "commit", "-q", "-m", "inicio");
    escribirPagina(comun, { titulo: "Precios", descripcion: "Tope.", cuerpo: "Fuente: `fuentes/precios.md`; detalle en `fuentes/borrada.md`." });

    const avisos = [];
    const ctx = { cwd: comun, hasUI: true, ui: { notify(t, n) { avisos.push([t, n]); } } };
    const aviso = revisarRutasDelDia(ctx);
    assert.deepEqual(avisos, [["🧠 Revisión de vigencia de la wiki de Proyecto de prueba: 1 ruta que no existe.", "info"]]);
    assert.match(aviso, /Paths that no longer exist[\s\S]*wiki page precios\.md: fuentes\/borrada\.md/);
    assert.equal(revisarRutasDelDia(ctx), undefined, "el mismo día no se repite");
    assert.equal(revisarRutasDelDia({ ...ctx, hasUI: false }), undefined);

    const c2 = join(base, "Segundo proyecto");
    mkdirSync(c2);
    writeFileSync(join(c2, "proyecto.json"), JSON.stringify({ nombre: "Segundo proyecto" }));
    const comun2 = join(c2, "0_Memoria");
    mkdirSync(join(comun2, "wiki"), { recursive: true });
    writeFileSync(join(comun2, "wiki", "index.md"), "# Mapa\n\n| Página | Qué contiene | Actualizada |\n| --- | --- | --- |\n");
    writeFileSync(join(comun2, "wiki", "log.md"), "---\ntype: log\n---\n\n# Registro\n");
    git(comun2, "init", "-q", "-b", "main"); git(comun2, "add", "-A"); git(comun2, "commit", "-q", "-m", "inicio");
    escribirPagina(comun2, { titulo: "Horario", descripcion: "Horario.", cuerpo: "Ver `fuentes/horario.md`." });
    const ctx2 = { cwd: comun2, hasUI: true, ui: { notify() {} } };
    const eventos = {};
    wiki({ on: (ev, fn) => { eventos[ev] = fn; }, registerTool() {}, getActiveTools: () => [], setActiveTools() {} });
    eventos.session_start({}, ctx2);
    const primero = { appendSystemPrompt: "" };
    eventos.before_agent_start({ systemPromptOptions: primero }, ctx2);
    assert.match(primero.appendSystemPrompt, /<wiki_del_proyecto[\s\S]*Paths that no longer exist[\s\S]*fuentes\/horario\.md/);
    const segundo = { appendSystemPrompt: "" };
    eventos.before_agent_start({ systemPromptOptions: segundo }, ctx2);
    assert.match(segundo.appendSystemPrompt, /<wiki_del_proyecto/);
    assert.doesNotMatch(segundo.appendSystemPrompt, /Paths that no longer exist/, "el aviso llega una sola vez");
  } finally {
    if (datosOriginal === undefined) delete process.env.ENGRAM_DATA_DIR; else process.env.ENGRAM_DATA_DIR = datosOriginal;
    borrar(base, { carpeta: true });
    borrar(datos, { carpeta: true });
  }
});
