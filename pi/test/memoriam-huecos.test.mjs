import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { anotarHueco, listarHuecos, resolverHueco } from "../wiki/huecos.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
const PLANTILLA = join(import.meta.dirname, "..", "..", "plantilla-comun", "wiki", "gaps.md");
function parteComun({ viejo = false } = {}) {
  const c = mkdtempSync(join(tmpdir(), "memoriam-huecos-"));
  mkdirSync(join(c, "wiki"));
  const gaps = viejo
    ? "---\ntype: gaps\ntitle: Huecos de la wiki de 26_11_N09 Prueba\ndescription: Lo que la wiki sabe que le falta averiguar del proyecto.\ntimestamp: 2026-11-19T13:00:00-05:00\n---\n\n# Huecos de la wiki de 26_11_N09 Prueba\n\n"
    : readFileSync(PLANTILLA, "utf8").replace(/\{\{proyecto\}\}/g, "26_11_N09 Prueba").replace(/\{\{marca\}\}/g, "2026-11-19T13:00:00-05:00");
  writeFileSync(join(c, "wiki", "gaps.md"), gaps);
  writeFileSync(join(c, "wiki", "log.md"), "---\ntype: log\n---\n\n# Registro\n\n* 19/11/2026 a las 13:00 hrs: wiki creada.\n");
  git(c, "init", "-q", "-b", "main"); git(c, "config", "user.name", "Ana"); git(c, "config", "user.email", "n@l");
  git(c, "add", "-A"); git(c, "commit", "-q", "-m", "Inicio del proyecto");
  return c;
}
const hora = (h, m) => new Date(2026, 10, 19, h, m, 9);

test("anotar: número, fecha y hora, autor, dónde apareció; registro y un commit con solo gaps y log", () => {
  const c = parteComun();
  try {
    writeFileSync(join(c, "otro.txt"), "de la persona");
    const r = anotarHueco(c, { pregunta: "¿Cómo se cuenta el mes de compras para dejar de aplicarlo?", parte: "1 Entrevista", proposito: "Descuento por volumen" }, hora(15, 1));
    assert.equal(r.nuevo, true);
    assert.equal(r.hueco.id, "H1");
    const texto = readFileSync(join(c, "wiki", "gaps.md"), "utf8");
    assert.match(texto, /## Abiertos\n\n\* \[H1\] 19\/11\/2026 a las 15:01 hrs · Ana · 1 Entrevista · desde "Descuento por volumen": ¿Cómo se cuenta el mes de compras para dejar de aplicarlo\?\n\n## Resueltos\n/);
    assert.match(texto, /timestamp: 2026-11-19T15:01:09/);
    assert.match(texto, /^---\ntype: gaps\ntitle: Preguntas abiertas de 26_11_N09 Prueba\n/, "conserva la ficha");
    assert.match(texto, /Lo que apareció trabajando y falta saber/, "conserva el encabezado");
    assert.match(readFileSync(join(c, "wiki", "log.md"), "utf8").split("\n").find((l) => l.startsWith("* ")), /15:01 hrs: hueco H1 anotado: ¿Cómo se cuenta/);
    assert.deepEqual(git(c, "show", "--name-only", "--format=", "HEAD").split("\n").sort(), ["wiki/gaps.md", "wiki/log.md"]);
    assert.match(git(c, "log", "-1", "--format=%s"), /^Hueco H1: ¿Cómo se cuenta/);
    assert.match(git(c, "status", "--porcelain"), /\?\? otro\.txt/);
  } finally { borrar(c, { carpeta: true }); }
});

test("la misma pregunta abierta no se repite; la siguiente lleva el número que sigue", () => {
  const c = parteComun();
  try {
    anotarHueco(c, { pregunta: "¿Abre los feriados?" }, hora(15, 0));
    const repetida = anotarHueco(c, { pregunta: "¿abre los feriados?" }, hora(15, 2));
    assert.equal(repetida.nuevo, false);
    const otra = anotarHueco(c, { pregunta: "¿Qué contacto tiene cada proveedor?", parte: "1 Entrevista" }, hora(15, 3));
    assert.equal(otra.hueco.id, "H2");
    assert.deepEqual(listarHuecos(c).abiertos.map((h) => h.id), ["H1", "H2"]);
  } finally { borrar(c, { carpeta: true }); }
});

test("resolver: pasa a Resueltos arriba con la respuesta y la fecha; el número no se reutiliza", () => {
  const c = parteComun();
  try {
    anotarHueco(c, { pregunta: "¿Abre los feriados?" }, hora(15, 0));
    anotarHueco(c, { pregunta: "¿Fía a menores?" }, hora(15, 1));
    resolverHueco(c, "h1", "No, cerrado los feriados.", hora(16, 0));
    resolverHueco(c, "2", "No.", hora(16, 5));
    const h = listarHuecos(c);
    assert.equal(h.abiertos.length, 0);
    assert.deepEqual(h.resueltos.map((x) => x.id), ["H2", "H1"], "lo más nuevo arriba");
    assert.equal(h.resueltos[1].respuesta, "No, cerrado los feriados.");
    assert.equal(h.resueltos[1].pregunta, "¿Abre los feriados?");
    assert.match(readFileSync(join(c, "wiki", "gaps.md"), "utf8"), /\[H1\] .*¿Abre los feriados\? → No, cerrado los feriados\. \(resuelto el 19\/11\/2026 a las 16:00 hrs\)/);
    assert.equal(anotarHueco(c, { pregunta: "Otra" }, hora(16, 10)).hueco.id, "H3");
    assert.equal(git(c, "status", "--porcelain"), "");
  } finally { borrar(c, { carpeta: true }); }
});

test("datos que no sirven: pregunta vacía, hueco que no existe o sin respuesta; no toca nada", () => {
  const c = parteComun();
  try {
    anotarHueco(c, { pregunta: "¿Abre los feriados?" }, hora(15, 0));
    const antes = git(c, "rev-list", "--count", "HEAD");
    assert.throws(() => anotarHueco(c, { pregunta: "  " }), /Falta la pregunta/);
    assert.throws(() => resolverHueco(c, "H9", "x"), /No hay un hueco abierto "H9"\. Abiertos: H1/);
    assert.throws(() => resolverHueco(c, "H1", " "), /Falta la respuesta/);
    assert.equal(git(c, "rev-list", "--count", "HEAD"), antes);
  } finally { borrar(c, { carpeta: true }); }
});

test("un gaps.md viejo (6.1, sin secciones) recibe las dos secciones y conserva su título", () => {
  const c = parteComun({ viejo: true });
  try {
    anotarHueco(c, { pregunta: "¿Abre los feriados?" }, hora(15, 0));
    const texto = readFileSync(join(c, "wiki", "gaps.md"), "utf8");
    assert.match(texto, /# Huecos de la wiki de 26_11_N09 Prueba\n\n## Abiertos\n\n\* \[H1\]/);
    assert.match(texto, /## Resueltos\n$/);
  } finally { borrar(c, { carpeta: true }); }
});
