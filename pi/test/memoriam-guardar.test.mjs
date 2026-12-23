import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { crearNota } from "../estado/nota.ts";
import { guardarNota, guardarNotas } from "../estado/guardar.ts";
import estado from "../estado/estado.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
function repo() {
  const c = mkdtempSync(join(tmpdir(), "memoriam-guardar-"));
  git(c, "init", "-q", "-b", "main");
  writeFileSync(join(c, "inicio.txt"), "x");
  git(c, "add", "-A"); git(c, "commit", "-q", "-m", "inicio");
  return c;
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

test("guardarNota: guarda solo la nota y deja intactos los demás cambios, aunque estén preparados", () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "Descuento" });
    writeFileSync(join(c, "del-agente.md"), "a medias");
    writeFileSync(join(c, "preparado.md"), "preparado");
    git(c, "add", "preparado.md");
    assert.equal(guardarNota(ruta, "Nota de estado: Descuento"), "guardado");
    assert.equal(git(c, "log", "-1", "--format=%s"), "Nota de estado: Descuento");
    assert.deepEqual(git(c, "show", "--name-only", "--format=", "HEAD").split("\n"), [".memoriam/propositos/f/nota.md"]);
    const pendiente = git(c, "status", "--porcelain");
    assert.match(pendiente, /\?\? del-agente\.md/);
    assert.match(pendiente, /A  preparado\.md/, "lo preparado sigue preparado y sin guardar");
  } finally { borrar(c, { carpeta: true }); }
});

test("guardarNota: sin cambios no guarda nada; fuera de Git no hace nada", () => {
  const c = repo();
  const suelto = mkdtempSync(join(tmpdir(), "memoriam-suelto-"));
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "F" });
    guardarNota(ruta, "uno");
    const antes = git(c, "rev-list", "--count", "HEAD");
    assert.equal(guardarNota(ruta, "dos"), "igual");
    assert.equal(git(c, "rev-list", "--count", "HEAD"), antes);
    assert.equal(guardarNota(crearNota(suelto, { id: "x", nombre: "X" }).ruta, "tres"), "sin-git");
  } finally { borrar(c, { carpeta: true }); borrar(suelto, { carpeta: true }); }
});

test("guardarNota: se niega a guardar algo que no es una nota de estado", () => {
  const c = repo();
  try {
    mkdirSync(join(c, ".memoriam", "propositos", "f"), { recursive: true });
    writeFileSync(join(c, ".memoriam", "propositos", "f", "proposito.json"), "{}");
    writeFileSync(join(c, "codigo.js"), "x");
    assert.equal(guardarNota(join(c, ".memoriam", "propositos", "f", "proposito.json"), "x"), "error");
    assert.equal(guardarNota(join(c, "codigo.js"), "x"), "error");
    assert.equal(git(c, "rev-list", "--count", "HEAD"), "1");
  } finally { borrar(c, { carpeta: true }); }
});

test("guardarNotas: guarda todas las notas pendientes y ningún espejo", () => {
  const c = repo();
  try {
    crearNota(c, { id: "a", nombre: "A" });
    crearNota(c, { id: "b", nombre: "B" });
    writeFileSync(join(c, ".memoriam", "propositos", "a", "proposito.json"), "{\"vuelto\":\"atrás\"}");
    assert.equal(guardarNotas(c, "Notas al día"), "guardado");
    assert.deepEqual(git(c, "show", "--name-only", "--format=", "HEAD").split("\n").sort(), [".memoriam/propositos/a/nota.md", ".memoriam/propositos/b/nota.md"]);
    assert.match(git(c, "status", "--porcelain", "--untracked-files=all"), /proposito\.json/, "el espejo no se guardó");
  } finally { borrar(c, { carpeta: true }); }
});

test("extensión: al terminar el turno, la nota (con su Registro) queda guardada en Git", async () => {
  const c = repo();
  try {
    const { ruta } = crearNota(c, { id: "f", nombre: "Descuento" });
    git(c, "add", "-A"); git(c, "commit", "-q", "-m", "nota");
    const m = {};
    estado({ on: (ev, fn) => { m[ev] = fn; } });
    const ctx = { cwd: c, hasUI: false, sessionManager: { getBranch: () => [] } };
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    await esperar(20);
    writeFileSync(join(c, "descuento.js"), "codigo");
    writeFileSync(ruta, readFileSync(ruta, "utf8").replace("Lo que se vio al probar cada tarea.", "Lo hizo el agente."));
    git(c, "add", "-A"); git(c, "commit", "-q", "-m", "trabajo del agente");
    m.agent_end({}, ctx);
    await m.before_agent_start({ systemPromptOptions: {} }, ctx);
    assert.equal(git(c, "status", "--porcelain"), "", "nada sin guardar: ni la nota ni su Registro");
    assert.equal(git(c, "log", "-1", "--format=%s"), "Nota de estado: Descuento");
    assert.match(git(c, "show", "HEAD:.memoriam/propositos/f/nota.md"), /## Registro\n- \d\d\/\d\d \d\d:\d\d · descuento\.js/);
  } finally { borrar(c, { carpeta: true }); }
});
