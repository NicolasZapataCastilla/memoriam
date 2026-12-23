import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

test("ninguna prueba lleva fija la carpeta de instalación de un equipo", () => {
  const fijas = readdirSync(import.meta.dirname)
    .filter((n) => n.endsWith(".mjs") && n !== "sin-rutas-del-equipo.test.mjs")
    .filter((n) => /[A-Z]:[\\/]+organizacion-agentica/i.test(readFileSync(join(import.meta.dirname, n), "utf8")));
  assert.deepEqual(fijas, []);
});
