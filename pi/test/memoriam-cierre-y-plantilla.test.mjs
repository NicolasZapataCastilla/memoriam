import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { crearNota, leerNota, seccion, cerrarNota, cerrarNotaSinUnion, reemplazarSeccion, partirNota } from "../estado/nota.ts";
import estado from "../estado/estado.ts";

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
function repo() {
  const c = mkdtempSync(join(tmpdir(), "memoriam-cierre-"));
  execFileSync("git", ["init", "-q"], { cwd: c });
  return c;
}
const RESPUESTA = "INTENCION:\nDejar los precios de Ejemplo por escrito.\nALCANCE:\nSolo precios.md.\nLISTA:\n- [x] Otra cosa del redactor · prueba: x\nEVIDENCIA:\n- algo del redactor\nSIGUIENTE:\nAlgo del redactor.";
function ctxFalso(c, llamadas) {
  const modelo = { provider: "claude-bridge", id: "claude-sonnet-5-5" };
  return {
    cwd: c, hasUI: false, model: { provider: "otro", id: "trabajo" },
    sessionManager: { getBranch: () => [{ type: "message", message: { role: "user", content: "Crea precios.md" } }, { type: "message", message: { role: "assistant", content: [{ type: "text", text: "Listo." }] } }] },
    modelRegistry: { find: (p, id) => (p === modelo.provider && id === modelo.id ? modelo : undefined), hasConfiguredAuth: () => true, complete: async (m) => { llamadas.push(m); return { content: [{ type: "text", text: RESPUESTA }], usage: { input: 700, output: 80 } }; } },
  };
}
const ponerSeccion = (ruta, nombre, texto) => {
  const t = readFileSync(ruta, "utf8");
  const { resto } = partirNota(t);
  writeFileSync(ruta, t.slice(0, t.length - resto.length) + reemplazarSeccion(resto, nombre, texto));
};

test("el agente llenó la lista pero no Intención y Alcance: el redactor completa solo esas dos", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "Precios" });
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const llamadas = [];
    const ctx = ctxFalso(c, llamadas);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    writeFileSync(join(c, "precios.md"), "arroz 4.50");
    ponerSeccion(ruta, "Lista", "- [x] precios.md creado · prueba: se releyó");
    ponerSeccion(ruta, "Evidencia", "- precios.md tiene los tres precios");
    ponerSeccion(ruta, "Siguiente paso", "Pedir la unión de la rama.");
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    const n = leerNota(ruta);
    assert.equal(llamadas.length, 1, "una llamada al redactor");
    assert.equal(seccion(n.cuerpo, "Intención").trim(), "Dejar los precios de Ejemplo por escrito.");
    assert.equal(seccion(n.cuerpo, "Alcance").trim(), "Solo precios.md.");
    assert.equal(seccion(n.cuerpo, "Lista").trim(), "- [x] precios.md creado · prueba: se releyó", "la lista del agente no se tocó");
    assert.equal(seccion(n.cuerpo, "Siguiente paso").trim(), "Pedir la unión de la rama.");
    assert.match(seccion(n.cuerpo, "Registro"), /precios\.md · intención y alcance redactados aparte \(780 tokens\)/);
  } finally { borrar(c, { carpeta: true }); }
});

test("al cerrar por la unión: el pendiente de pedir la unión no queda abierto y su casilla se marca", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "Precios" });
    ponerSeccion(ruta, "Lista", "- [x] precios.md creado · prueba: se releyó\n- [ ] Unión pedida al responsable");
    ponerSeccion(ruta, "Siguiente paso", "Pedir la unión de la rama al responsable.");
    assert.equal(cerrarNota(ruta, "main", new Date(2026, 10, 19, 15, 1)), true);
    const n = leerNota(ruta);
    const siguiente = seccion(n.cuerpo, "Siguiente paso");
    assert.match(siguiente, /Culminado: unido a main el 19\/11\/2026 a las 15:01\./);
    assert.doesNotMatch(siguiente, /Quedó abierto/);
    assert.match(seccion(n.cuerpo, "Lista"), /- \[x\] Unión pedida al responsable · prueba: unido el 19\/11\/2026 a las 15:01/);
    assert.match(seccion(n.cuerpo, "Lista"), /- \[x\] precios\.md creado · prueba: se releyó/);
  } finally { borrar(c, { carpeta: true }); }
});

test("al cerrar por la unión: también reconoce unido, unida y merge, y no una palabra que solo las contiene", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "Precios" });
    ponerSeccion(ruta, "Lista", "- [ ] Rama unida a main\n- [ ] Cambios unidos a la principal\n- [ ] Hacer el merge\n- [ ] Reunido con Ejemplo");
    ponerSeccion(ruta, "Siguiente paso", "Que quede unido a main.");
    cerrarNota(ruta, "main", new Date(2026, 10, 26, 17, 30));
    const n = leerNota(ruta);
    assert.doesNotMatch(seccion(n.cuerpo, "Siguiente paso"), /Quedó abierto/);
    const lista = seccion(n.cuerpo, "Lista");
    assert.match(lista, /- \[x\] Rama unida a main · prueba: unido el 26\/11\/2026 a las 17:30/);
    assert.match(lista, /- \[x\] Cambios unidos a la principal · prueba: unido/);
    assert.match(lista, /- \[x\] Hacer el merge · prueba: unido/);
    assert.match(lista, /- \[ \] Reunido con Ejemplo$/m, "«reunido» no habla de la unión");
  } finally { borrar(c, { carpeta: true }); }
});

test("al cerrar por la unión, un pendiente real sigue como 'Quedó abierto'", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "Precios" });
    ponerSeccion(ruta, "Siguiente paso", "Confirmar con Ejemplo la unidad del aceite.");
    cerrarNota(ruta, "main");
    assert.match(seccion(leerNota(ruta).cuerpo, "Siguiente paso"), /Quedó abierto: Confirmar con Ejemplo la unidad del aceite\./);
  } finally { borrar(c, { carpeta: true }); }
});

test("sin rama, un pendiente que menciona unir sigue abierto (no hubo unión)", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "p", nombre: "Precios" });
    ponerSeccion(ruta, "Siguiente paso", "Unir las dos listas de precios.");
    cerrarNotaSinUnion(ruta);
    assert.match(seccion(leerNota(ruta).cuerpo, "Siguiente paso"), /Quedó abierto: Unir las dos listas de precios\./);
  } finally { borrar(c, { carpeta: true }); }
});
