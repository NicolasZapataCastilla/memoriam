import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fotoDeCambios, archivosTrabajados } from "../estado/vigilancia.ts";
import { crearNota, leerNota, seccion } from "../estado/nota.ts";
import { cuentaEnTope, instruccionNota, modeloRedactor, redactar, redactorDelReparto } from "../estado/estado.ts";
import estado from "../estado/estado.ts";
import { agregarLinea, horaCorta, lineaRegistro, registrarEnNota, MAX_LINEAS_REGISTRO } from "../estado/registro.ts";
import { aplicarRedaccion, INSTRUCCION_REDACTOR, leerRedaccion, textoDelTurno, TOPE_TURNO } from "../estado/redactor.ts";

const conRespaldo = (c, respuestas, llamadas) => {
  const ctx = ctxFalso(c, "", llamadas);
  ctx.modelRegistry.find = (provider, id) => ({ provider, id });
  ctx.modelRegistry.complete = async (m, _contexto, opciones) => { llamadas.push({ modelo: `${m.provider}/${m.id}`, opciones }); return respuestas.shift(); };
  return ctx;
};

function repo() {
  const c = mkdtempSync(join(tmpdir(), "memoriam-estado-"));
  execFileSync("git", ["init", "-q"], { cwd: c });
  return c;
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const RESPUESTA_BUENA = "INTENCION:\nReglas del descuento.\nALCANCE:\nSolo el tope.\nLISTA:\n- [x] Escribir la regla del tope · prueba: se leyó el archivo\n- [ ] Preguntar por el mes · no probado\nEVIDENCIA:\n- reglas-descuento.md tiene la regla\nSIGUIENTE:\nPreguntar a Ana por el mes.";
const turno = [
  { type: "message", message: { role: "user", content: [{ type: "text", text: "Agrega la regla del tope." }] } },
  { type: "message", message: { role: "assistant", content: [{ type: "toolCall", name: "edit", arguments: { path: "reglas-descuento.md" } }, { type: "text", text: "Listo, agregué la regla y leí el archivo." }] } },
];
function ctxFalso(c, respuesta = RESPUESTA_BUENA, llamadas = []) {
  const modelo = { provider: "claude-bridge", id: "claude-sonnet-5-5" };
  return {
    cwd: c, hasUI: true, ui: { notify: (t, tipo) => llamadas.push({ aviso: t, tipo }) },
    model: { provider: "otro", id: "trabajo" },
    sessionManager: { getBranch: () => turno },
    modelRegistry: {
      find: (p, id) => (p === modelo.provider && id === modelo.id ? modelo : undefined),
      hasConfiguredAuth: () => true,
      complete: async (m, contexto, opciones) => { llamadas.push({ modelo: m, contexto, opciones }); return { content: [{ type: "text", text: respuesta }], usage: { input: 900, output: 120 } }; },
    },
  };
}

test("archivos trabajados: cuenta los del producto y no los de .memoriam", async () => {
  const c = repo();
  try {
    const antes = fotoDeCambios(c);
    await esperar(20);
    writeFileSync(join(c, "descuento.js"), "x");
    mkdirSync(join(c, ".memoriam", "propositos", "a"), { recursive: true });
    writeFileSync(join(c, ".memoriam", "propositos", "a", "nota.md"), "y");
    assert.deepEqual(archivosTrabajados(antes, fotoDeCambios(c)), ["descuento.js"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("capa 1: el registro agrega líneas con hora y archivos, con tope, sin tocar la cabecera", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F", autor: "A" });
    registrarEnNota(ruta, lineaRegistro(["reglas-descuento.md"], new Date("2026-11-19T06:26:00Z")));
    const n = leerNota(ruta);
    assert.equal(n.cabecera.autor, "A");
    assert.match(seccion(n.cuerpo, "Registro"), /^- \d\d\/\d\d \d\d:\d\d · reglas-descuento\.md$/m);
    let r = "";
    for (let i = 0; i < MAX_LINEAS_REGISTRO + 5; i++) r = agregarLinea(r, `- linea ${i}`);
    assert.equal(r.split("\n").length, MAX_LINEAS_REGISTRO);
    assert.match(lineaRegistro(Array.from({ length: 10 }, (_, i) => `a${i}`)), /y 2 más$/);
  } finally { borrar(c, { carpeta: true }); }
});

test("capa 1: la hora del registro lleva siempre dos cifras en el día, el mes, la hora y los minutos", () => {
  assert.equal(horaCorta(new Date(2026, 11, 3, 9, 5)), "03/12 09:05", "día, mes, hora y minutos de una cifra");
  assert.equal(horaCorta(new Date(2026, 10, 19, 23, 41)), "19/11 23:41");
  assert.equal(horaCorta(new Date(2026, 0, 1, 0, 0)), "01/01 00:00", "medianoche");
});

test("redactor: el turno se resume corto y con tope", () => {
  const t = textoDelTurno(turno);
  assert.match(t, /Persona: Agrega la regla del tope\./);
  assert.match(t, /Herramienta edit: \{"path":"reglas-descuento\.md"\}/);
  const largo = [{ type: "message", message: { role: "user", content: "x".repeat(TOPE_TURNO * 2) } }];
  assert.ok(textoDelTurno(largo).length <= TOPE_TURNO + 10);
});

test("redactor: solo acepta respuestas con lista con casillas, evidencia y siguiente paso", () => {
  assert.ok(leerRedaccion(RESPUESTA_BUENA));
  assert.equal(leerRedaccion("Claro, aquí tienes la nota actualizada..."), undefined);
  assert.equal(leerRedaccion("LISTA:\nalgo sin casilla\nEVIDENCIA:\n- x\nSIGUIENTE:\ny"), undefined);
});

test("redactor: usa el modelo configurado y si no existe, el de la sesión", () => {
  const ctx = ctxFalso("x");
  assert.deepEqual(modeloRedactor(ctx), { provider: "claude-bridge", id: "claude-sonnet-5-5" });
  assert.deepEqual(modeloRedactor(ctx, "nadie/nada"), { provider: "otro", id: "trabajo" });
});

test("redactar: escribe lista, evidencia y siguiente; Intención y Alcance solo si estaban vacías; llamada ligera", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    const llamadas = [];
    const r = await redactar(ctxFalso(c, RESPUESTA_BUENA, llamadas), ruta, ["reglas-descuento.md"]);
    assert.equal(r.ok, true);
    assert.equal(r.tokens, 1020);
    assert.equal(r.estimado, false);
    const n = leerNota(ruta);
    assert.match(seccion(n.cuerpo, "Lista"), /\[x\] Escribir la regla del tope/);
    assert.match(seccion(n.cuerpo, "Intención"), /Reglas del descuento/);
    assert.match(seccion(n.cuerpo, "Siguiente paso"), /Preguntar a Ana por el mes\./);
    assert.equal(llamadas[0].opciones.maxTokens, 2000, "respuesta con tope");
    const pedido = llamadas[0].contexto.messages[0].content[0].text;
    assert.ok(pedido.length < 10000, "pedido corto");
  } finally { borrar(c, { carpeta: true }); }
});

test("lo que la persona pide o aprueba en el turno amplía el Alcance, y la Intención escrita no cambia", () => {
  assert.match(INSTRUCCION_REDACTOR, /ALCANCE: .*pidió algo nuevo o aprobó un plan/);
  assert.match(INSTRUCCION_REDACTOR, /nunca dejes una tarea sin marcar por estar fuera del alcance/);
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "a", nombre: "A" });
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Qué cambia y por qué vale la pena.", "Un borrador.").replace("Qué entra y qué queda fuera.", "Entra: un párrafo."), "utf8");
    const r = leerRedaccion("INTENCION:\nOtra intención.\nALCANCE:\nEntra: un párrafo y un segundo párrafo con un consejo.\nLISTA:\n- [x] 1. Primer párrafo · prueba: se leyó\n- [x] 2. Segundo párrafo · prueba: se leyó\nEVIDENCIA:\n- dos párrafos\nSIGUIENTE:\nNada.");
    assert.ok(r);
    aplicarRedaccion(ruta, r, true);
    assert.equal(seccion(leerNota(ruta).cuerpo, "Alcance").trim(), "Entra: un párrafo.");
    aplicarRedaccion(ruta, r);
    const n = leerNota(ruta);
    assert.equal(seccion(n.cuerpo, "Alcance").trim(), "Entra: un párrafo y un segundo párrafo con un consejo.");
    assert.equal(seccion(n.cuerpo, "Intención").trim(), "Un borrador.");
    assert.match(seccion(n.cuerpo, "Lista"), /\[x\] 2\. Segundo párrafo/);
  } finally { borrar(c, { carpeta: true }); }
});

test("redactar: con respuesta mal formada no toca la nota", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    const antes = readFileSync(ruta, "utf8");
    const r = await redactar(ctxFalso(c, "No sé qué hacer."), ruta, ["a"]);
    assert.equal(r.ok, false);
    assert.equal(readFileSync(ruta, "utf8"), antes);
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: si el agente no tocó la nota, la redacta aparte y anota el registro, sin mensajes de la persona", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const llamadas = [];
    const ctx = ctxFalso(c, RESPUESTA_BUENA, llamadas);
    const op = { appendSystemPrompt: "" };
    await m.before_agent_start({ systemPromptOptions: op }, ctx);
    assert.match(op.appendSystemPrompt, /<nota_de_estado>/);
    await esperar(20);
    writeFileSync(join(c, "reglas-descuento.md"), "regla");
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    const n = leerNota(ruta);
    assert.match(seccion(n.cuerpo, "Lista"), /Escribir la regla del tope/);
    assert.match(seccion(n.cuerpo, "Registro"), /reglas-descuento\.md · nota redactada aparte \(1020 tokens\)/);
    assert.equal(llamadas.filter((l) => l.aviso).length, 0, "sin avisos de error");
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: si el agente actualizó la nota, no llama al redactor y solo anota el registro", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const llamadas = [];
    const ctx = ctxFalso(c, RESPUESTA_BUENA, llamadas);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    writeFileSync(join(c, "descuento.js"), "codigo");
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Lo que se vio al probar cada tarea.", "Lo hizo el agente.").replace("Qué cambia y por qué vale la pena.", "Reglas del descuento.").replace("Qué entra y qué queda fuera.", "Solo el tope."));
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    assert.equal(llamadas.filter((l) => l.modelo).length, 0, "sin llamada al redactor");
    assert.match(seccion(leerNota(ruta).cuerpo, "Registro"), /descuento\.js$/m);
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: si el redactor falla, la nota no cambia de contenido, el registro lo dice y se avisa", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const llamadas = [];
    const ctx = ctxFalso(c, "texto sin formato", llamadas);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    writeFileSync(join(c, "descuento.js"), "codigo");
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    const n = leerNota(ruta);
    assert.match(seccion(n.cuerpo, "Lista"), /Una línea por tarea/);
    assert.match(seccion(n.cuerpo, "Registro"), /nota sin redactar: respuesta sin el formato pedido/);
    assert.equal(llamadas.filter((l) => l.aviso && l.tipo === "warning").length, 1);
  } finally { borrar(c, { carpeta: true }); }
});

test("el Alcance solo crece: una redacción más corta no borra lo que ya decía", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "a", nombre: "A" });
    const largo = "Entra: el lugar, la fecha y la lista de invitados, con sus confirmaciones. Queda fuera: el menú.";
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Qué entra y qué queda fuera.", largo), "utf8");
    const corta = leerRedaccion("ALCANCE:\nEntra: el lugar.\nLISTA:\n- [x] 1. Lugar · prueba: se leyó\nEVIDENCIA:\n- el lugar\nSIGUIENTE:\nNada.");
    assert.ok(corta);
    aplicarRedaccion(ruta, corta);
    assert.equal(seccion(leerNota(ruta).cuerpo, "Alcance").trim(), largo, "la redacción recortada no acorta el Alcance");
  } finally { borrar(c, { carpeta: true }); }
});

test("instrucción: pide Intención y Alcance solo mientras siguen con la plantilla", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    assert.match(instruccionNota(leerNota(ruta), c), /Intención y Alcance siguen con el texto de la plantilla/);
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Qué cambia y por qué vale la pena.", "X").replace("Qué entra y qué queda fuera.", "Y"), "utf8");
    assert.doesNotMatch(instruccionNota(leerNota(ruta), c), /plantilla/);
  } finally { borrar(c, { carpeta: true }); }
});

test("instrucción: con dependencias en la lista, dice qué tareas ya se pueden hacer; sin ellas, nada", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "d", nombre: "D" });
    const conLista = (lista) => writeFileSync(ruta, readFileSync(ruta, "utf8").replace(/## Lista\n[\s\S]*?\n## /, `## Lista\n${lista}\n\n## `), "utf8");
    conLista("- [ ] 1. Una tarea\n- [ ] 2. Otra");
    assert.doesNotMatch(instruccionNota(leerNota(ruta), c), /ya se pueden hacer/);
    conLista("- [x] 1. Modelo · prueba: compila\n- [ ] 2. Pantalla · depende de: 1\n- [ ] 3. Reporte · depende de: 1\n- [ ] 4. Cierre · depende de: 2 y 3");
    assert.match(instruccionNota(leerNota(ruta), c), /ya se pueden hacer \(en paralelo si no tocan los mismos archivos\): 2, 3\./);
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: sin nota en proceso no agrega nada", async () => {
  const c = repo();
  try {
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const op = { appendSystemPrompt: "" };
    await m.before_agent_start({ systemPromptOptions: op }, { cwd: c });
    assert.equal(op.appendSystemPrompt, "");
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: la nota que nace a mitad del turno (propósito nuevo) igual se redacta", async () => {
  const c = repo();
  try {
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const llamadas = [];
    const ctx = ctxFalso(c, RESPUESTA_BUENA, llamadas);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    const { ruta } = crearNota(c, { id: "horario", nombre: "Horario de atención" });
    writeFileSync(join(c, "horario.md"), "lunes a sábado");
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    const n = leerNota(ruta);
    assert.match(seccion(n.cuerpo, "Lista"), /Escribir la regla del tope/, "la redactó el redactor");
    assert.match(seccion(n.cuerpo, "Registro"), /horario\.md · nota redactada aparte/);
  } finally { borrar(c, { carpeta: true }); }
});

test("nota vigente: con varias en proceso elige la más reciente", async () => {
  const { notaVigente } = await import("../estado/estado.ts");
  const c = repo();
  try {
    crearNota(c, { id: "vieja", nombre: "Vieja" });
    await esperar(15);
    crearNota(c, { id: "nueva", nombre: "Nueva" });
    assert.equal(notaVigente(c).titulo, "Nueva");
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: propósito creado y culminado en el mismo turno: la nota se redacta y conserva su cierre", async () => {
  const { cerrarNotaSinUnion } = await import("../estado/nota.ts");
  const c = repo();
  try {
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const ctx = ctxFalso(c, RESPUESTA_BUENA, []);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    const { ruta } = crearNota(c, { id: "h", nombre: "Horario" });
    writeFileSync(join(c, "horario.md"), "lunes a sábado");
    cerrarNotaSinUnion(ruta);
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    const n = leerNota(ruta);
    assert.equal(n.cabecera.estado, "culminado");
    assert.match(seccion(n.cuerpo, "Lista"), /Escribir la regla del tope/);
    assert.match(seccion(n.cuerpo, "Siguiente paso"), /^Culminado el /, "conserva la frase de cierre");
    assert.match(seccion(n.cuerpo, "Registro"), /horario\.md · nota redactada aparte/);
  } finally { borrar(c, { carpeta: true }); }
});

test("capa 1: quita la frase de plantilla que el agente dejó encima de su lista", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "h", nombre: "H" });
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Se marca [x] solo cuando se vio la prueba.", "Se marca [x] solo cuando se vio la prueba.\n- [x] Hecho. Prueba: visto."), "utf8");
    registrarEnNota(ruta, lineaRegistro(["horario.md"]));
    const lista = seccion(leerNota(ruta).cuerpo, "Lista");
    assert.doesNotMatch(lista, /Una línea por tarea/);
    assert.match(lista, /^- \[x\] Hecho\. Prueba: visto\.$/m);
    assert.match(seccion(leerNota(ruta).cuerpo, "Evidencia"), /Lo que se vio al probar/, "sección sin contenido real queda igual");
  } finally { borrar(c, { carpeta: true }); }
});

test("archivos trabajados: también los que el agente guardó con commit durante el turno", async () => {
  const c = repo();
  try {
    const g = (...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd: c });
    writeFileSync(join(c, "inicio.txt"), "x"); g("add", "-A"); g("commit", "-q", "-m", "inicio");
    const antes = fotoDeCambios(c);
    writeFileSync(join(c, "precios.md"), "arroz"); g("add", "-A"); g("commit", "-q", "-m", "precios");
    const despues = fotoDeCambios(c);
    assert.equal(despues.size, 0, "sin cambios pendientes");
    assert.deepEqual(archivosTrabajados(antes, despues), ["precios.md"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("cupo: el redactor se salta el turno solo si su propia cuenta está en el tope", async () => {
  assert.equal(cuentaEnTope("claude-bridge", { frenado: true, cuentas: ["claude-bridge"] }), true);
  assert.equal(cuentaEnTope("deepseek", { frenado: true, cuentas: ["claude-bridge"] }), false, "otra cuenta sigue");
  assert.equal(cuentaEnTope("openai", { frenado: false, cuentas: ["openai"] }), true, "la lista manda");
  assert.equal(cuentaEnTope("claude-bridge", { frenado: true }), true, "sin lista: el tope de Claude, como antes");
  assert.equal(cuentaEnTope("claude-bridge", undefined), false);
  const c = mkdtempSync(join(tmpdir(), "memoriam-cupo-"));
  const clave = Symbol.for("organizacion-agentica.cupo");
  try {
    const ruta = crearNota(c, { id: "cupo", nombre: "Cupo", autor: "Prueba" }).ruta;
    globalThis[clave] = { frenado: true, motivo: "", cuentas: ["claude-bridge"] };
    const frenado = await redactar(ctxFalso(c), ruta, ["a"]);
    assert.deepEqual(frenado, { ok: false, motivo: "cupo de su cuenta en el tope" });
    globalThis[clave] = { frenado: true, motivo: "", cuentas: ["openai"] };
    const reparto = Symbol.for("organizacion-agentica.reparto");
    globalThis[reparto] = { modeloDe: () => null };
    assert.deepEqual(await redactar(ctxFalso(c), ruta, ["a"]), { ok: false, motivo: "cupo de su cuenta en el tope" }, "el reparto sin modelo disponible ahora: se salta el turno");
    delete globalThis[reparto];
    const llamadas = [];
    assert.equal((await redactar(ctxFalso(c, RESPUESTA_BUENA, llamadas), ruta, ["a"])).ok, true, "con otra cuenta en el tope, redacta");
  } finally {
    delete globalThis[clave];
    borrar(c, { carpeta: true });
  }
});

test("redactor: MEMORIAM_REDACTOR manda, después el reparto de nzc-shell y al final el de siempre", () => {
  const clave = Symbol.for("organizacion-agentica.reparto");
  const modelos = { "claude-bridge/claude-sonnet-5-5": { provider: "claude-bridge", id: "claude-sonnet-5-5" }, "otro/barato": { provider: "otro", id: "barato" } };
  const ctx = { cwd: "C:/x", model: { provider: "otro", id: "trabajo" }, modelRegistry: { find: (p, id) => modelos[`${p}/${id}`], hasConfiguredAuth: () => true } };
  const antes = process.env.MEMORIAM_REDACTOR;
  delete process.env.MEMORIAM_REDACTOR;
  try {
    assert.equal(redactorDelReparto("C:/x"), undefined, "sin nzc-shell no hay señal");
    assert.deepEqual(modeloRedactor(ctx), modelos["claude-bridge/claude-sonnet-5-5"]);
    globalThis[clave] = { modeloDe: (puesto) => (puesto === "redactor" ? "otro/barato" : undefined) };
    assert.deepEqual(modeloRedactor(ctx), modelos["otro/barato"], "el reparto");
    process.env.MEMORIAM_REDACTOR = "claude-bridge/claude-sonnet-5-5";
    assert.deepEqual(modeloRedactor(ctx), modelos["claude-bridge/claude-sonnet-5-5"], "la variable manda");
  } finally {
    delete globalThis[clave];
    if (antes === undefined) delete process.env.MEMORIAM_REDACTOR; else process.env.MEMORIAM_REDACTOR = antes;
  }
});

test("si el redactor no cumple el formato, lo intenta una vez con el respaldo que asigna el entorno", async () => {
  const SENAL = Symbol.for("organizacion-agentica.reparto");
  const antes = globalThis[SENAL];
  const c = repo();
  const cortada = { content: [{ type: "text", text: "INTENCION:\nx\nLISTA:\n- [x] 1" }], stopReason: "length" };
  const buena = { content: [{ type: "text", text: RESPUESTA_BUENA }], stopReason: "stop" };
  try {
    globalThis[SENAL] = { modeloDe: () => "deepseek/flash", respaldosDe: () => ["openai-codex/terra", "claude-bridge/sonnet"] };
    const { ruta } = crearNota(c, { id: "respaldo", nombre: "Respaldo" });
    const llamadas = [];
    const r = await redactar(conRespaldo(c, [cortada, buena], llamadas), ruta, ["a"]);
    assert.equal(r.ok, true);
    assert.equal(r.modelo, "openai-codex/terra");
    assert.deepEqual(llamadas.map((l) => l.modelo), ["deepseek/flash", "openai-codex/terra"]);
    assert.ok(llamadas[0].opciones.maxTokens >= 2000, "caben las cinco secciones");
    const otras = [];
    const mal = await redactar(conRespaldo(c, [cortada, cortada], otras), ruta, ["a"]);
    assert.deepEqual(mal, { ok: false, motivo: "respuesta cortada por su tope; con el respaldo, respuesta cortada por su tope" });
    assert.equal(otras.length, 2, "no sigue probando modelos");
  } finally {
    globalThis[SENAL] = antes;
    borrar(c, { carpeta: true });
  }
});
