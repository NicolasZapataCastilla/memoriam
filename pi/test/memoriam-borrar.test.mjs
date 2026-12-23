import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { borrar } from "./support/borrar.mjs";

test("borra una carpeta con tilde en la ruta, con todo lo que tiene", () => {
  const raiz = mkdtempSync(join(tmpdir(), "memoriam-borrar-"));
  const comun = join(raiz, "Común", "wiki");
  mkdirSync(comun, { recursive: true });
  writeFileSync(join(comun, "índice.md"), "x\n");
  borrar(join(raiz, "Común"), { carpeta: true });
  assert.equal(existsSync(join(raiz, "Común")), false);
  borrar(raiz, { carpeta: true });
  assert.equal(existsSync(raiz), false);
});

test("lo que no existe no da error; una carpeta sin pedirlo, sí; un archivo se borra solo", () => {
  const raiz = mkdtempSync(join(tmpdir(), "memoriam-borrar-"));
  try {
    borrar(join(raiz, "no-existe"));
    assert.throws(() => borrar(raiz), { code: "EISDIR" });
    writeFileSync(join(raiz, "nota.md"), "x\n");
    borrar(join(raiz, "nota.md"));
    assert.equal(existsSync(join(raiz, "nota.md")), false);
  } finally {
    borrar(raiz, { carpeta: true });
  }
});

test("un enlace a una carpeta se borra él solo, sin entrar a lo que apunta", () => {
  const raiz = mkdtempSync(join(tmpdir(), "memoriam-borrar-"));
  try {
    const destino = join(raiz, "destino");
    mkdirSync(destino);
    writeFileSync(join(destino, "queda.md"), "x\n");
    symlinkSync(destino, join(raiz, "enlace"), "junction");
    borrar(join(raiz, "enlace"), { carpeta: true });
    assert.equal(existsSync(join(raiz, "enlace")), false);
    assert.equal(existsSync(join(destino, "queda.md")), true, "lo de adentro del destino queda");
  } finally {
    borrar(raiz, { carpeta: true });
  }
});
