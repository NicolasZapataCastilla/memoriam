import test from "node:test";
import { borrar } from "./support/borrar.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { archivar, dejarNota, listarBandeja, TOPE_GIT_BYTES } from "../wiki/bandeja.ts";

const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=P", "-c", "user.email=p@l", ...a], { cwd, encoding: "utf8" }).trim();
function parteComun() {
  const c = mkdtempSync(join(tmpdir(), "memoriam-bandeja-"));
  mkdirSync(join(c, "wiki"));
  writeFileSync(join(c, "wiki", "log.md"), "---\ntype: log\n---\n\n# Registro\n\n* 19/11/2026 a las 13:00 hrs: wiki creada.\n");
  writeFileSync(join(c, ".gitignore"), ".env\n");
  git(c, "init", "-q", "-b", "main"); git(c, "config", "user.name", "Ana"); git(c, "config", "user.email", "n@l");
  git(c, "add", "-A"); git(c, "commit", "-q", "-m", "Inicio del proyecto");
  return c;
}
const hora = (h, m) => new Date(2026, 10, 19, h, m, 7);

test("dejar nota: archivo con fecha y hora en el nombre y en su primera línea, guardado en Git", () => {
  const c = parteComun();
  try {
    const r = dejarNota(c, "Comentó que cabe la posibilidad de pasar a la versión 2.", hora(17, 40));
    assert.equal(r.nombre, "2026-11-19 17-40 nota.txt");
    assert.equal(readFileSync(r.ruta, "utf8"), "19/11/2026 a las 17:40 hrs · Ana\n\nComentó que cabe la posibilidad de pasar a la versión 2.\n");
    assert.equal(r.guardado, "guardado");
    assert.equal(git(c, "log", "-1", "--format=%s"), "Bandeja: nota del 19/11/2026 a las 17:40 hrs");
    assert.deepEqual(listarBandeja(c).map((a) => a.nombre), ["2026-11-19 17-40 nota.txt"]);
    const otra = dejarNota(c, "Segunda nota en el mismo minuto.", hora(17, 40));
    assert.equal(otra.nombre, "2026-11-19 17-40 nota 2.txt");
    assert.throws(() => dejarNota(c, "   "), /vacía/);
  } finally { borrar(c, { carpeta: true }); }
});

test("archivar una nota: pasa a fuentes, deja su versión en texto, anota el registro y un solo commit sin la bandeja", () => {
  const c = parteComun();
  try {
    const { nombre } = dejarNota(c, "Comentó que cabe la posibilidad de pasar a la versión 2.", hora(17, 40));
    const r = archivar(c, nombre, "Comentó que cabe la posibilidad de pasar a la versión 2.", "Guardado como nota: posible ascenso a la versión 2.", hora(18, 5));
    assert.ok(!existsSync(join(c, "bandeja", nombre)), "salió de la bandeja");
    assert.ok(existsSync(join(c, "fuentes", "2026-11-19 17-40 nota.txt")), "la fecha no se duplica");
    assert.equal(r.enGit, true);
    const t = readFileSync(r.texto, "utf8");
    assert.match(t, /^---\ntype: source\ntitle: "2026-11-19 17-40 nota\.txt"\ndescription: "Guardado como nota: posible ascenso a la versión 2\."\ntimestamp: 2026-11-19T18:05:07[+-]\d\d:\d\d\n---/);
    assert.match(t, /\* Original: \[2026-11-19 17-40 nota\.txt\]\(2026-11-19%2017-40%20nota\.txt\)/);
    assert.match(t, /\* Procesado: 19\/11\/2026 a las 18:05 hrs/);
    assert.match(t, /## Contenido\n\nComentó que cabe/);
    assert.match(readFileSync(join(c, "wiki", "log.md"), "utf8").split("\n").find((l) => l.startsWith("* ")), /18:05 hrs: procesado 2026-11-19 17-40 nota\.txt → Guardado como nota/);
    assert.equal(r.guardado, "guardado");
    assert.equal(git(c, "log", "-1", "--format=%s"), "Bandeja: procesado 2026-11-19 17-40 nota.txt");
    assert.equal(git(c, "status", "--porcelain"), "", "todo guardado, también la salida de la bandeja");
    assert.deepEqual(listarBandeja(c), []);
  } finally { borrar(c, { carpeta: true }); }
});

test("archivar un archivo arrastrado (sin guardar en Git): le pone la fecha delante y no choca con uno igual", () => {
  const c = parteComun();
  try {
    mkdirSync(join(c, "bandeja"));
    writeFileSync(join(c, "bandeja", "foto-cuaderno.jpg"), "jpg");
    archivar(c, "foto-cuaderno.jpg", "Compra de Juan: 50.", "Pasado a la página Reglas del descuento.", hora(18, 10));
    writeFileSync(join(c, "bandeja", "foto-cuaderno.jpg"), "otra");
    archivar(c, "foto-cuaderno.jpg", "Otra foto.", "Guardada.", hora(18, 11));
    assert.deepEqual(readdirSync(join(c, "fuentes")).sort(), ["2026-11-19 foto-cuaderno 2.jpg", "2026-11-19 foto-cuaderno 2.jpg.md", "2026-11-19 foto-cuaderno.jpg", "2026-11-19 foto-cuaderno.jpg.md"]);
    assert.equal(git(c, "status", "--porcelain"), "");
  } finally { borrar(c, { carpeta: true }); }
});

test("un original pesado (más de 10 MB) queda fuera de Git, en el .gitignore, y su texto dice en qué equipo quedó", () => {
  const c = parteComun();
  try {
    mkdirSync(join(c, "bandeja"));
    writeFileSync(join(c, "bandeja", "audio.mp3"), Buffer.alloc(TOPE_GIT_BYTES + 1));
    const r = archivar(c, "audio.mp3", "Transcripción del audio.", "Guardado como nota.", hora(18, 20));
    assert.equal(r.enGit, false);
    assert.ok(existsSync(r.original), "el original sigue en la laptop");
    assert.match(readFileSync(join(c, ".gitignore"), "utf8"), /# Originales pesados[^\n]*\n\/fuentes\/2026-11-19 audio\.mp3\n/);
    assert.match(readFileSync(r.texto, "utf8"), /quedó fuera de Git, en el equipo /);
    const guardados = git(c, "show", "--name-only", "--format=", "HEAD").split("\n").sort();
    assert.deepEqual(guardados, [".gitignore", "fuentes/2026-11-19 audio.mp3.md", "wiki/log.md"]);
    assert.equal(git(c, "status", "--porcelain"), "");
  } finally { borrar(c, { carpeta: true }); }
});

test("datos que no sirven: no está en la bandeja, ruta con carpetas, sin texto o sin resultado; no se mueve nada", () => {
  const c = parteComun();
  try {
    mkdirSync(join(c, "bandeja"));
    writeFileSync(join(c, "bandeja", "nota.txt"), "x");
    assert.throws(() => archivar(c, "no-existe.txt", "t", "r"), /no está en la bandeja/);
    assert.throws(() => archivar(c, "../wiki/log.md", "t", "r"), /tal como aparece/);
    assert.throws(() => archivar(c, "nota.txt", " ", "r"), /versión en texto/);
    assert.throws(() => archivar(c, "nota.txt", "t", " "), /qué se hizo/);
    assert.ok(existsSync(join(c, "bandeja", "nota.txt")));
    assert.ok(!existsSync(join(c, "fuentes")));
  } finally { borrar(c, { carpeta: true }); }
});

test("la bandeja ignora archivos ocultos y temporales", () => {
  const c = parteComun();
  try {
    mkdirSync(join(c, "bandeja"));
    writeFileSync(join(c, "bandeja", ".gitkeep"), "");
    writeFileSync(join(c, "bandeja", "x.txt.tmp"), "");
    writeFileSync(join(c, "bandeja", "nota.txt"), "x");
    assert.deepEqual(listarBandeja(c).map((a) => a.nombre), ["nota.txt"]);
  } finally { borrar(c, { carpeta: true }); }
});
